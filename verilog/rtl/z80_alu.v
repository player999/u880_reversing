// z80_alu: four-bit ALU. A byte takes two steps, the low digit first.
`include "z80_defs.vh"
`default_nettype none
module z80_alu(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [7:0] x, y,
  input  wire flag_h,                            // carry into the current digit
  input  wire flag_n,                            // subtract
  output wire [7:0] result,                      // valid during the high digit
  output reg  result_oe,                         // it drives the internal bus
  output wire carry, overflow,                   // out of the current digit; a borrow when subtracting
  output reg  half_carry,                        // out of the low digit
  output reg  low_digit,                         // the low digit is being processed
  output wire low_done                           // and this is its last T state
);
`include "z80_op.vh"
  wire fall = phi, rise = ~phi;

  // ----- digits
  wire to_low  = m[1] & t[4] | m[2] & t[2] | m[3] & t[3] | m[4] & t[1] | m[4] & t[4] & op[IS_ADD16];
  wire to_high = m[1] & t[1] & ~(op[OP_CCF] | op[OP_SCF] | op[IS_BLK])
               | m[1] & t[5]
               | m[3] & t[1] & (op[OP_BLK_CP] | op[IS_BYTE_OP_M3])
               | m[3] & t[4] & op[IS_BYTE_OP_M3]
               | (m[4] | m[5]) & t[2] & op[IS_ADD16]
               | m[4] & t[4] & op[IS_BYTE_OP];
  assign low_done = low_digit & to_high;
  always @(posedge clk) if (fall) low_digit <= low_digit ? ~to_high : to_low;

  // ----- IX+d, PC+e: a signed byte is added to a pair. The low bytes are always added; then N holds the sign,
  // and the high byte gets 00 or, inverted, FF
  reg  offset, offset_high;
  always @(posedge clk) begin
    if (rise) offset      <= m[2] & t[2] & op[IS_BYTE_OP_M3] | offset & ~m[1] & ~m[4];
    if (fall) offset_high <= m[3] & (t[3] | t[4] | t[5]);
  end
  wire invert_x     = flag_n & (~offset | offset_high);
  wire invert_carry = flag_n & ~offset;

  // ----- function. The result is written while PHI is low, when the next opcode may already be decoded, so it is held
  localparam [1:0] ADD = 2'd0, AND = 2'd1, XOR = 2'd2, OR = 2'd3;
  wire [1:0] func_now = op[OP_AND] | op[OP_BIT] | op[OP_RES] ? AND
                      : op[OP_XOR]                           ? XOR
                      : op[OP_OR] | op[OP_SET]               ? OR : ADD;
  reg  [1:0] func_held;
  always @(posedge clk) if (fall) func_held <= func_now;
  wire [1:0] func = offset ? ADD : phi ? func_now : func_held;

  // ----- one digit
  wire [3:0] a  = low_digit ? y[3:0] : y[7:4];
  wire [3:0] b  = (low_digit ? x[3:0] : x[7:4]) ^ {4{invert_x}};
  wire       ci = flag_h ^ invert_carry;
  wire [3:0] low_bits = {1'b0, a[2:0]} + {1'b0, b[2:0]} + {3'd0, ci};            // bits 2..0 and the carry into bit 3
  wire [1:0] high_bit = {1'b0, a[3]} + {1'b0, b[3]} + {1'b0, low_bits[3]};       // bit 3 and the carry out
  reg  [3:0] digit;
  reg  co;
  always @* case (func)
    ADD: {co, digit} = {high_bit, low_bits[2:0]};
    AND: {co, digit} = {1'b1, a & b};                                            // AND sets H
    XOR: {co, digit} = {1'b0, a ^ b};
    OR:  {co, digit} = {1'b0, a | b};
  endcase
  assign carry    = co ^ invert_carry;
  assign overflow = high_bit[1] ^ low_bits[3];

  reg  [3:0] low;
  always @(posedge clk) if (fall & low_digit) begin
    low        <= digit;
    half_carry <= carry;
  end
  assign result = {digit, low_digit ? digit : low};

  always @(posedge clk) if (fall)
    result_oe <= m[1] & t[2] & (op[IS_TO_A] | op[IS_TO_R])
               | (m[2] | m[5]) & t[1] & op[IS_BYTE_OP]
               | m[3] & t[2] & op[IS_BYTE_OP_M3]
               | m[3] & t[5]
               | (m[4] | m[5]) & t[3] & op[IS_ADD16];

  initial begin
    low_digit = 1'b0; offset = 1'b0; offset_high = 1'b0; func_held = ADD; low = 4'd0; half_carry = 1'b0; result_oe = 1'b0;
  end
endmodule
`default_nettype wire
