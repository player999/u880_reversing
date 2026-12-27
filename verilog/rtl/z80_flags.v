// z80_flags: the flag latches next to the ALU, the rules that change them and the branch condition.
//
// The flags live in two places: in F, a row of the register file, and in these latches. In every af_slot they meet:
// either the new flags are stored to F, or F is loaded here for the instruction that begins.
`include "z80_defs.vh"
`default_nettype none
module z80_flags(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [5:0] ir,
  input  wire af_slot, start,
  // from the ALU
  input  wire [7:0] result,
  input  wire carry, overflow, half_carry, low_digit, low_done,
  input  wire shift_out,                         // from the shifter
  input  wire daa_carry,                         // from the DAA constant
  input  wire iff2, bc_zero,                     // P/V of LD A,I and of the block instructions
  input  wire [7:0] bus,                         // F <-> internal bus
  output wire [7:0] f,
  output reg  f_oe,
  output reg  pending,                           // F in the register file is out of date
  output reg  flag_z, flag_h, flag_n, flag_c,
  output wire cond_true                          // the condition cc of the instruction holds
);
`include "z80_op.vh"
  wire fall = phi, rise = ~phi;
  reg  flag_s, flag_p;

  // ----- groups of instructions
  wire arithmetic = op[OP_ADD] | op[OP_ADC] | op[OP_SUB] | op[OP_SBC] | op[OP_CP] | op[OP_NEG];
  wire logic_op   = op[OP_AND] | op[OP_XOR] | op[OP_OR];
  wire changes_f  = op[IS_TO_A] | op[IS_ALU] | op[IS_ADD16] | op[OP_INCDEC_R] | op[OP_SCF] | op[OP_CCF]
                  | op[OP_CB_ROT] | op[OP_BIT] | op[OP_IN_R_C] | op[IS_BLK];
  wire sets_szp   = arithmetic | logic_op | op[OP_ADCSBC] | op[OP_INCDEC_R] | op[OP_DAA] | op[OP_CB_ROT] | op[OP_BIT]
                  | op[OP_LD_A_IR] | op[OP_IN_R_C] | op[OP_RLD_RRD] | op[OP_DJNZ] | op[IS_BLK_IO] | op[OP_BLK_CP];
  wire p_overflow = arithmetic | op[OP_ADCSBC] | op[OP_INCDEC_R] | op[OP_LD_A_IR];       // otherwise parity
  // H is the carry into the ALU, so every operation starts with setting it
  wire h_is_one   = op[OP_AND] | op[OP_BIT] | op[OP_CPL] | op[OP_INCDEC_R] | op[OP_DJNZ] | op[IS_BLK_IO];
  wire h_is_c     = op[OP_ADC] | op[OP_SBC] | op[OP_ADCSBC] | op[OP_CCF];
  wire subtracts  = op[OP_SUB] | op[OP_SBC] | op[OP_CP] | op[OP_NEG] | op[OP_CPL] | op[OP_RES] | op[OP_ADCSBC] & ~ir[3]
                  | op[OP_INCDEC_R] & ir[0] | op[OP_DJNZ] | op[OP_BLK_CP] | op[IS_BLK_IO];

  // ----- storing and loading F
  always @(posedge clk) if (fall) begin
    if (m[1] & t[1] & changes_f) pending <= 1'b1;
    else if (af_slot)            pending <= 1'b0;
  end
  reg  load;
  always @(posedge clk) if (fall) begin
    load <= af_slot & ~pending;
    f_oe <= af_slot & pending;
  end
  assign f = {flag_s, flag_z, 1'b0, flag_h, 1'b0, flag_p, flag_n, flag_c};

  // ----- what happens to the flags in the coming low half of PHI
  reg  preset_zp, take_szp, take_low_parity, use_overflow, use_iff2, take_bc;
  reg  h_set, h_clear, h_from_c, h_from_low;
  reg  c_from_alu, c_from_not_h, c_from_shift;
  reg  n_load, n_value, n_from_sign;
  always @(posedge clk) if (fall) begin
    preset_zp       <= start & sets_szp;
    take_low_parity <= low_done & sets_szp;
    take_szp        <= m[1] & t[2] & sets_szp & ~(op[OP_DJNZ] | op[IS_BLK_IO] | op[OP_BLK_CP])
                     | m[2] & t[1] & (op[OP_DJNZ] | op[IS_BLK_IO])
                     | m[3] & t[2] & op[OP_BLK_CP]
                     | m[4] & t[3] & op[OP_ADCSBC];
    use_overflow    <= p_overflow;
    use_iff2        <= op[OP_LD_A_IR];
    take_bc         <= m[3] & t[4] & (op[OP_BLK_LD] | op[OP_BLK_CP]);

    h_set           <= start & h_is_one;
    h_from_c        <= start & h_is_c | m[3] & t[3] & op[IS_BYTE_OP_M3] | m[4] & t[4] & op[IS_ADD16];   // carry to the high byte
    h_clear         <= start & ~h_is_one & ~h_is_c | m[2] & t[3] & op[IS_BYTE_OP_M3];
    h_from_low      <= low_done;

    c_from_alu      <= m[1] & t[2] & (arithmetic | op[OP_XOR] | op[OP_OR] | op[IS_ADD16])
                     | m[3] & t[2] & op[IS_BYTE_OP_M3] & ~op[IS_BLK_IO]
                     | m[4] & t[3] & op[IS_ADD16];
    c_from_not_h    <= m[1] & t[2] & (op[OP_AND] | op[OP_SCF] | op[OP_CCF]);
    c_from_shift    <= start & op[IS_ROT];

    n_load          <= start & ~op[OP_DAA];
    n_value         <= subtracts;
    n_from_sign     <= m[2] & t[3] & op[IS_BYTE_OP_M3] & ~op[IS_BLK_IO];                                // sign of the offset
  end

  // ----- parity takes two steps: bits 2..0 with the low digit, bits 7..3 with the high one.
  // INI, IND, OUTI and OUTD never make the second step for the sum, so their P/V depends on three bits only
  reg  low_parity;
  always @(posedge clk) if (fall & low_digit) low_parity <= flag_p ^ (^result[2:0]);

  always @(posedge clk) if (rise) begin
    if (load)                 flag_s <= bus[7];
    else if (take_szp)        flag_s <= result[7];

    if (load)                 flag_z <= bus[6];
    else if (preset_zp)       flag_z <= 1'b1;
    else if (take_szp)        flag_z <= flag_z & result == 8'd0;                 // 16 bits: both bytes must be zero

    if (load)                 flag_h <= bus[4];
    else if (h_set)           flag_h <= 1'b1;
    else if (h_from_c)        flag_h <= flag_c;
    else if (h_clear)         flag_h <= 1'b0;
    else if (h_from_low)      flag_h <= half_carry;

    if (load)                 flag_p <= bus[2];
    else if (preset_zp)       flag_p <= 1'b1;
    else if (take_bc)         flag_p <= ~bc_zero;
    else if (take_low_parity) flag_p <= low_parity;
    else if (take_szp)        flag_p <= use_overflow ? overflow | use_iff2 & iff2 : flag_p ^ (^result[7:3]);

    if (load)                 flag_n <= bus[1];
    else if (n_load)          flag_n <= n_value;
    else if (n_from_sign)     flag_n <= bus[7];

    if (load)                 flag_c <= bus[0];
    else if (c_from_shift)    flag_c <= shift_out;
    else if (c_from_alu)      flag_c <= carry;
    else if (c_from_not_h)    flag_c <= ~flag_h;
    else if (daa_carry)       flag_c <= 1'b1;
  end

  // ----- condition: NZ Z NC C PO PE P M; JR has only the first four
  reg  selected;
  always @* case ({ir[5] & ~op[OP_JR_CC], ir[4]})
    2'd0: selected = flag_z;
    2'd1: selected = flag_c;
    2'd2: selected = flag_p;
    2'd3: selected = flag_s;
  endcase
  assign cond_true = selected == ir[3];

  initial begin
    {flag_s, flag_z, flag_h, flag_p, flag_n, flag_c, pending, load, f_oe, low_parity} = 10'd0;
    {preset_zp, take_szp, take_low_parity, use_overflow, use_iff2, take_bc, h_set, h_clear, h_from_c, h_from_low} = 10'd0;
    {c_from_alu, c_from_not_h, c_from_shift, n_load, n_value, n_from_sign} = 6'd0;
  end
endmodule
`default_nettype wire
