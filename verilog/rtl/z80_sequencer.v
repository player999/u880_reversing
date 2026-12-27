// z80_sequencer: T states, machine cycles, WAIT and BUSRQ.
`default_nettype none
module z80_sequencer(
  input  wire clk, phi,
  input  wire wait_n, busrq_n,
  input  wire reset,
  // plan of the current cycle
  input  wire cycle_end,                         // this T state is the last one of the cycle
  input  wire last_cycle,                        // this cycle is the last one of the instruction
  input  wire skip_to_m4,                        // M4 follows M1 or M2 directly
  input  wire no_access,                         // internal cycle, WAIT is ignored
  input  wire is_io,
  input  wire int_ack,
  output reg  [5:1] m,                           // machine cycle, one-hot
  output wire [6:1] t,                           // T state, one-hot; all zero in a wait state or while the bus is released
  output wire run,                               // the bus is ours
  output reg  bus_granted,                       // the bus is given away
  output reg  int_ack_wait                       // first automatic wait state of an interrupt acknowledge
);
  wire fall = phi, rise = ~phi;

  // ----- bus request: granted at the end of a cycle, withdrawn as soon as the request ends
  reg busrq, reset_d;
  always @(posedge clk) if (rise) busrq <= ~busrq_n;
  always @(posedge clk) if (fall) begin
    reset_d     <= reset;
    bus_granted <= busrq & ~reset & (bus_granted | cycle_end & ~reset_d);
  end
  assign run = ~(bus_granted | reset_d);

  // ----- T states: a ring of flip-flops; T3 is held back while the memory or the port is not ready
  reg  started, not_ready;
  reg  [6:2] ring;
  wire step      = run & ~cycle_end;
  wire auto_wait = (ring[2] | int_ack_wait) & (is_io | m[1] & int_ack);
  assign t = {ring[6:4], ring[3] & (no_access | ~not_ready), ring[2], run & ~started};
  always @(posedge clk) if (fall) begin
    started      <= step;
    ring[2]      <= step & t[1];
    ring[3]      <= step & (ring[2] | ring[3]) & ~t[3];
    ring[4]      <= step & t[3];
    ring[5]      <= step & ring[4];
    ring[6]      <= step & ring[5];
    not_ready    <= ~wait_n | auto_wait;
    int_ack_wait <= m[1] & int_ack & ring[2];
  end

  // ----- machine cycles
  always @(posedge clk) if (fall & cycle_end) begin
    m[1] <= last_cycle;
    m[2] <= ~last_cycle & m[1] & ~skip_to_m4;
    m[3] <= ~last_cycle & m[2] & ~skip_to_m4;
    m[4] <= ~last_cycle & (m[3] | skip_to_m4);
    m[5] <= ~last_cycle & m[4];
  end

  initial begin
    busrq = 1'b0; reset_d = 1'b1; bus_granted = 1'b0;
    started = 1'b0; ring = 5'd0; not_ready = 1'b0; int_ack_wait = 1'b0; m = 5'b00001;
  end
endmodule
`default_nettype wire
