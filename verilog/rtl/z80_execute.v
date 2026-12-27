// z80_execute: operand registers, ALU, DAA constant and flags.
`include "z80_defs.vh"
`default_nettype none
module z80_execute(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [5:0] ir,
  input  wire iff2, bc_zero,
  input  wire [7:0] bus_lo, bus_hi,
  output wire [7:0] lo_out, lo_en,               // F or the constant -> low half of the internal bus
  output wire [7:0] hi_out,                      // operand or result -> high half
  output wire hi_en,
  output wire af_slot,                           // A goes to the ALU, F to or from the flag latches
  output wire f_pending,                         // 1: the flag latches are newer than F
  output wire cond_true, flag_z
);
`include "z80_op.vh"
  // An operation begins in M1; if its operand is in memory and must be shifted or is addressed by IX+d, again in M4.
  wire again_m4 = op[IS_ROT] | op[IS_AT_IXD];
  assign af_slot = m[1] & t[3] | m[4] & t[2] & again_m4;
  wire start     = m[1] & t[4] | m[4] & t[3] & again_m4;         // right after af_slot: second operand, carry, N

  wire [7:0] x, y, result, constant, f;
  wire x_oe, y_oe, result_oe, constant_oe, f_oe;
  wire shift_out, daa_carry, carry, overflow, half_carry, low_digit, low_done;
  wire flag_h, flag_n, flag_c;

  z80_operands operands(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .ir(ir[5:3]), .af_slot(af_slot), .start(start),
    .flag_c(flag_c), .bus(bus_hi), .x(x), .y(y), .shift_out(shift_out), .x_oe(x_oe), .y_oe(y_oe));

  z80_alu alu(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .x(x), .y(y), .flag_h(flag_h), .flag_n(flag_n),
    .result(result), .result_oe(result_oe), .carry(carry), .overflow(overflow), .half_carry(half_carry),
    .low_digit(low_digit), .low_done(low_done));

  z80_constant correction(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .a(y), .flag_h(flag_h), .flag_c(flag_c),
    .value(constant), .oe(constant_oe), .set_c(daa_carry));

  z80_flags flags(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .ir(ir), .af_slot(af_slot), .start(start),
    .result(result), .carry(carry), .overflow(overflow), .half_carry(half_carry), .low_digit(low_digit), .low_done(low_done),
    .shift_out(shift_out), .daa_carry(daa_carry), .iff2(iff2), .bc_zero(bc_zero), .bus(bus_lo), .f(f), .f_oe(f_oe),
    .pending(f_pending), .flag_z(flag_z), .flag_h(flag_h), .flag_n(flag_n), .flag_c(flag_c), .cond_true(cond_true));

  assign lo_out = constant_oe ? constant : f;
  assign lo_en  = constant_oe ? 8'hff : f_oe ? 8'b1101_0111 : 8'h00;             // F has no bits 5 and 3
  assign hi_out = x_oe ? x : y_oe ? y : result;
  assign hi_en  = x_oe | y_oe | result_oe;
endmodule
`default_nettype wire
