// z80_bus_interface: everything between the internal buses and the pins: strobes, address and data latches.
// Inside, the active level of every signal is 1.
`include "z80_defs.vh"
`default_nettype none
module z80_bus_interface(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire reset,
  input  wire run, bus_granted,
  input  wire no_access, is_write, is_io,        // kind of the current cycle
  input  wire int_ack, int_ack_wait,
  // inside
  input  wire [15:0] address,
  input  wire [7:0] bus_lo,
  output reg  [7:0] data,                        // data latch
  output reg  data_oe,                           // it drives the internal bus
  // pins
  input  wire [7:0] d_in,
  output wire [7:0] d_out,
  output reg  d_oe,
  output reg  [15:0] a_out,
  output reg  a_oe,
  output reg  ctl_oe,                            // MREQ, IORQ, RD, WR
  output reg  m1, mreq, iorq, rd, wr, rfsh,
  output wire busak
);
`include "z80_op.vh"
  wire fall = phi, rise = ~phi;
  wire access  = ~no_access;
  wire opcode_in = m[1] & t[3];                    // the opcode has been read; the refresh begins
  wire reads   = access & ~is_write & ~(m[1] & (t[3] | int_ack));

  // ----- strobes. Ports: IORQ, RD and WR start half a T state later than MREQ and RD of the memory
  wire mem_start = access & (m[1] ? t[1] & ~int_ack | t[3] : t[1] & ~is_io);
  wire finish    = t[3] & ~m[1] | t[4] | reset;
  always @(posedge clk)
    if (rise) begin
      m1   <= (m1 | m[1] & t[1]) & ~t[3] & run;
      rfsh <= m[1] & (t[3] | t[4]);
      mreq <= mreq & ~opcode_in;
      iorq <= (iorq | t[2] & is_io) & ~opcode_in;
      rd   <= (rd | t[2] & is_io & reads) & ~opcode_in;
      wr   <= wr | t[2] & is_io & is_write;
    end else begin
      mreq <= (mreq | mem_start) & ~finish;
      iorq <= (iorq | m[1] & int_ack_wait) & ~finish;
      rd   <= (rd | mem_start & reads) & ~finish;
      wr   <= (wr | t[2] & is_write) & ~(t[3] | reset);
    end

  // ----- address
  always @(posedge clk) if (rise & access & (t[1] | opcode_in)) a_out <= address;

  // ----- data. An opcode is sampled when PHI rises in T3, any other byte when PHI falls in T3
  reg  store;                                    // internal bus -> data latch
  always @(posedge clk) if (fall) begin
    store   <= t[1] & is_write & ~op[OP_LD_R_N];                 // LD (HL),n: the latch already holds n
    data_oe <= t[3] & ~m[1] & access & ~is_write & ~(m[3] & (op[OP_LD_R_N] | op[OP_IXCB_D]))
             | t[5] & m[1] & ~op[OP_DAA] & ~op[OP_NMI];
  end
  always @(posedge clk)
    if (rise & opcode_in | fall & t[3] & ~m[1] & access & ~is_write) data <= d_in;
    else if (rise & store)                                         data <= bus_lo;
  assign d_out = store & ~phi ? bus_lo : data;
  always @(posedge clk)
    if (fall) d_oe <= (d_oe | t[1] & is_write) & run;
    else      d_oe <= d_oe & (~t[1] | store) & run;

  // ----- releasing the bus
  reg  busak_r;
  always @(posedge clk) if (rise) begin
    a_oe    <= run;
    ctl_oe  <= ~bus_granted;
    busak_r <= bus_granted;
  end
  assign busak = busak_r & bus_granted;

  initial begin
    {m1, mreq, iorq, rd, wr, rfsh, busak_r, d_oe, store, data_oe} = 10'd0;
    a_oe = 1'b1; ctl_oe = 1'b1; a_out = 16'd0; data = 8'd0;
  end
endmodule
`default_nettype wire
