// z80_constant: the correction that DAA adds to A; the same gates give 66h, the address of the NMI routine.
`include "z80_defs.vh"
`default_nettype none
module z80_constant(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [7:0] a,                           // accumulator
  input  wire flag_h, flag_c,
  output wire [7:0] value,
  output reg  oe,                                // it drives the internal bus
  output wire set_c                              // DAA corrects the high digit: C becomes 1
);
`include "z80_op.vh"
  wire fall = phi;
  always @(posedge clk) if (fall) oe <= m[1] & (t[4] | t[5]) & (op[OP_DAA] | op[OP_NMI]);

  wire fix_low  = op[OP_NMI] | flag_h | a[3:0] > 4'h9;
  wire fix_high = op[OP_NMI] | flag_c | a > 8'h99;
  assign value  = {fix_high ? 4'h6 : 4'h0, fix_low ? 4'h6 : 4'h0};
  assign set_c  = oe & fix_high;

  initial oe = 1'b0;
endmodule
`default_nettype wire
