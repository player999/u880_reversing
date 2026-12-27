// z80_address_unit: PC, the pair I:R, the address latch and the 16-bit counter that adds or subtracts one.
// The latch is loaded while PHI is low; the counter works while PHI is high.
`default_nettype none
module z80_address_unit(
  input  wire clk, phi,
  input  wire sel_pc, sel_ir,                    // row to read and rewrite; reset selects both
  input  wire [15:0] din,
  output wire [15:0] dout,
  input  wire latch_load,                        // address latch <- din
  output wire [15:0] address,
  input  wire count_down, count_hold, count_clear,
  input  wire count_r,                           // refresh counter: only seven bits change
  output reg  [15:0] count,
  output wire bc_zero                            // the last decrement gave zero
);
  wire fall = phi, rise = ~phi;
  reg  [15:0] pc, i_r, latch;

  assign dout    = sel_pc ? pc : i_r;
  assign address = latch_load ? din : latch;
  always @(posedge clk) if (rise) begin
    if (sel_pc) pc  <= din;
    if (sel_ir) i_r <= din;
    latch <= address;
  end

  wire [15:0] next = latch + (count_down ? 16'hffff : 16'h0001);
  always @(posedge clk) if (fall)
    count <= count_clear ? 16'd0
           : count_hold  ? latch
           : count_r     ? {latch[15:7], next[6:0]}
           : next;

  reg  was_one;
  assign bc_zero = phi & count_down ? latch == 16'd1 : was_one;
  always @(posedge clk) was_one <= bc_zero;

  initial begin pc = 16'd0; i_r = 16'd0; latch = 16'd0; count = 16'd0; was_one = 1'b0; end
endmodule
`default_nettype wire
