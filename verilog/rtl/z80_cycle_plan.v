// z80_cycle_plan: how many machine cycles the instruction has, how long each one is and what it does on the bus.
// Combinational: a function of the instruction, the current cycle and the branch conditions.
`include "z80_defs.vh"
`default_nettype none
module z80_cycle_plan(
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire reset,
  input  wire cond_true,                         // the condition cc of the instruction holds
  input  wire flag_z,
  input  wire bc_zero,                           // the counter of a block instruction has reached zero
  // sequence
  output wire cycle_end,                         // this T state is the last one of the cycle
  output wire last_cycle,                        // this cycle is the last one of the instruction
  output wire insn_end,                          // both, and the instruction is not a prefix
  output wire skip_to_m4,                        // M4 follows M1 or M2 directly
  output wire go_on,                             // the branch is taken, the block instruction repeats
  // kind of the current cycle
  output wire no_access,                         // internal, the bus is idle
  output wire is_write,
  output wire is_io
);
`include "z80_op.vh"
  // ----- groups of instructions that matter only here
  wire nn_access = op[OP_LD_NN_HL] | op[OP_LD_NN_RR] | op[OP_LD_NN_A];
  wire call      = op[OP_CALL] | op[OP_CALL_CC];
  wire jp        = op[OP_JP] | op[OP_JP_CC];
  wire long_m1   = op[IS_RST] | op[OP_INT2] | op[OP_PUSH] | op[OP_RET_CC] | op[OP_DJNZ] | op[OP_LD_IR] | op[IS_BLK_IO];
  wire longer_m1 = op[OP_LD_SP_HL] | op[OP_INCDEC_RR];
  wire short_m3  = op[OP_INT2] | op[IS_BLK_IO] | jp | nn_access | op[OP_LD_RR_NN];
  // M1 is followed by M2
  wire uses_m2   = op[OP_INT2] | op[OP_EX_SP_HL] | op[OP_RLD_RRD] | op[IS_BLK] | op[IS_REL] | jp | call | nn_access | op[OP_LD_RR_NN];
  // data transfer starts in M4 right after the opcode or its immediate byte
  wire direct_m4 = op[IS_RST] | op[OP_RETN] | op[OP_RET] | op[OP_RET_CC] | op[OP_PUSHPOP] | op[IS_ADD16]
                 | op[OP_IO_N_A] | op[OP_IO_R_C] | op[OP_LD_A_RR] | op[OP_LD_M_N];
  // M3 is followed by M4
  wire m3_to_m4  = op[OP_INT2] | op[OP_EX_SP_HL] | op[OP_RLD_RRD] | op[IS_BLK_IO] | call | nn_access
                 | op[OP_IXCB_D] | op[OP_IXCB] | op[OP_INCDEC_M];
  // there is no M5
  wire ends_m4   = op[OP_LD_M_R] | op[OP_LD_R_M] | op[OP_LD_M_N] | op[OP_ALU_M] | op[OP_BIT] | op[OP_IO_N_A] | op[OP_IO_R_C]
                 | op[OP_LD_A_RR] | op[OP_LD_NN_A] | op[OP_RLD_RRD] | op[IS_BLK];

  // ----- which cycle is next
  wire cond_stop  = ~cond_true & (m[1] & op[OP_RET_CC] | m[2] & op[OP_JR_CC] | m[3] & (op[OP_JP_CC] | op[OP_CALL_CC]));
  wire count_stop = bc_zero & m[3] & (op[OP_BLK_LD] | op[OP_BLK_CP])
                  | flag_z  & (m[2] & op[OP_DJNZ] | m[3] & (op[IS_BLK_IO] | op[OP_BLK_CP]));
  assign go_on = ~cond_stop & ~count_stop;

  reg  has_next;
  always @* case (1'b1)
    m[1]:    has_next = op[IS_AT_HL] | op[IS_IMM8] | uses_m2 | direct_m4;
    m[2]:    has_next = ~op[IS_IMM8] | op[IS_BYTE_OP_M3] | direct_m4;
    m[3]:    has_next = ~op[OP_BLK_ONCE] & (m3_to_m4 | ends_m4 & ~short_m3);
    m[4]:    has_next = ~ends_m4;
    default: has_next = 1'b0;
  endcase
  assign last_cycle = ~(has_next & go_on) | reset;
  assign skip_to_m4 = (op[IS_AT_HL] | direct_m4) & ~op[IS_AT_IXD] & (m[1] & ~op[IS_IMM8] | m[2]);

  // ----- how long the current cycle is, without wait states
  reg  [2:0] length;
  always @* case (1'b1)
    m[1]:    length = longer_m1 ? 3'd6 : long_m1 ? 3'd5 : 3'd4;
    m[3]:    length = short_m3 ? 3'd3
                    : ~m3_to_m4 | op[IS_BYTE_OP_M3] ? 3'd5
                    : go_on ? 3'd4 : 3'd3;                       // CALL cc: one more T state if it is taken
    m[4]:    length = op[IS_BLK] ? 3'd5 : op[IS_ADD16] | op[IS_BYTE_OP] ? 3'd4 : 3'd3;
    m[5]:    length = op[OP_EX_SP_HL] ? 3'd5 : 3'd3;
    default: length = 3'd3;
  endcase
  assign cycle_end = t[length] | reset;
  assign insn_end  = cycle_end & last_cycle & ~reset & ~op[IS_PREFIX];

  // ----- what the current cycle does
  assign no_access = (m[4] | m[5]) & (op[IS_BLK] | op[IS_ADD16])
                   | m[3] & ~op[IS_IMM16] & (op[OP_RLD_RRD] | op[OP_BLK_CP] | op[IS_BYTE_OP_M3] & ~op[IS_BLK]);
  assign is_write  = ~no_access & (m[2] & op[OP_INT2] | m[3] & (op[OP_INT2] | op[IS_BLK])
                                 | m[4] & op[IS_WRITE] | m[5] & (op[IS_WRITE] | op[IS_BYTE_OP]));
  assign is_io     = m[2] & op[OP_BLK_IN] | m[3] & op[OP_BLK_OUT] | m[4] & (op[OP_IO_N_A] | op[OP_IO_R_C]);
endmodule
`default_nettype wire
