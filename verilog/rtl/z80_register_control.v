// z80_register_control: which registers move where in every T state.
//
// All outputs marked "low half" are decided while PHI is high and act during the following low half of PHI.
// So "m[1] & t[3]" below means: the transfer that comes right after M1.T3.
// The result of an instruction is written while the next opcode is being fetched: IR keeps the old opcode until M1.T3.
`include "z80_defs.vh"
`default_nettype none
module z80_register_control(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [5:0] ir,
  input  wire reset, restart_pc, hold_pc,
  input  wire cycle_end, last_cycle, go_on,
  input  wire af_slot,                           // A goes to the ALU, F to or from the flag latches
  input  wire f_pending,                         // 1: the flag latches are newer than F
  // low half: general registers
  output reg  [2:0] row,
  output reg  read_lo, read_hi,                  // register -> internal bus
  output reg  write_lo, write_hi,                // internal bus -> register
  output reg  ex_af, exx, ex_de, set_ixy,
  // low half: address registers
  output reg  sel_pc, sel_ir,
  output reg  joined,                            // the general and the address registers share the columns
  output reg  from_counter,                      // counter -> registers
  output reg  latch_load,                        // address latch is loaded
  // high half: counter
  output reg  count_down,
  output wire count_hold, count_clear, count_r
);
`include "z80_op.vh"
`include "z80_rows.vh"
  wire fall = phi;

  // ----- groups of instructions that matter only here
  wire a_mem    = op[OP_IO_N_A] | op[OP_LD_A_RR] | op[OP_LD_NN_A];               // A <-> memory or port
  wire rr_mem   = op[OP_LD_NN_HL] | op[OP_LD_NN_RR];                             // rr <-> (nn)
  wire rr_store = rr_mem & ~ir[3];
  wire call     = op[OP_CALL] | op[OP_CALL_CC];
  wire word_in  = a_mem | op[IS_STACK] | op[OP_LD_RR_NN] | rr_mem & ir[3] | op[IS_JUMP] & ~op[IS_REL];   // 16 bits from memory
  wire word_wb  = ~a_mem & (op[IS_RST] | op[IS_ADD16] | word_in & ~op[IS_WRITE]);                        // 16 bits written back
  wire pops     = op[IS_STACK] & ~op[IS_WRITE];
  wire b_or_c   = op[IS_BLK_IO] | op[OP_IO_R_C] | op[OP_DJNZ];                   // port address or counter in BC

  // ----- 8-bit register r, coded in bits 2..0 or 5..3 of the opcode
  wire r_ops     = op[IS_CB] | op[IS_ALU] | op[OP_INCDEC_R] | op[OP_LD_R_R];
  wire r_source  = op[IS_CB] | op[OP_ALU_R] | op[OP_LD_R_R] & ~t[2];
  wire [2:0] r   = r_source ? ir[2:0] : ir[5:3];
  wire r_read    = m[1] & t[4] & r_ops & ~op[IS_AT_HL]
                 | m[4] & t[1] & (r_ops | op[OP_IO_R_C]);
  wire r_write   = m[1] & t[2] & op[IS_TO_R];
  wire r_is_low  = r[0] & r != 3'd7;                                             // C, E, L are low bytes; B, D, H, A are high
  // LD A,I  LD A,R  LD I,A  LD R,A use the same code: bit 0 selects R, bit 1 the direction
  wire i_r_move  = m[1] & t[4] & op[OP_LD_IR];
  wire byte_read  = r_read  | i_r_move &  r[1];
  wire byte_write = r_write | i_r_move & ~r[1];

  // ----- pair coded in bits 5..4 of the opcode
  wire af_pair   = op[OP_PUSHPOP] & (m[4] | m[5]) & (t[1] | t[3]);               // code 3 means AF
  wire sp_pair   = m[1] & (t[4] | t[5]) & (op[OP_INCDEC_RR] | op[OP_LD_A_RR])    // code 3 means SP
                 | (m[2] | m[3]) & t[3] & op[OP_LD_RR_NN]
                 | (m[4] | m[5]) & t[1] & (op[OP_EX_SP_HL] | op[IS_ADD16] | rr_store)
                 | (m[4] | m[5]) & t[3] & rr_mem & ~op[IS_WRITE]
                 | m[5] & (t[4] | t[5]);
  wire coded     = r_read | r_write | af_pair | sp_pair;

  // ----- registers fixed by the instruction
  wire use_a     = m[1] & t[2] & op[IS_TO_A]
                 | m[1] & t[4] & op[OP_ROT_A]
                 | m[4] & t[1] & a_mem
                 | m[4] & t[3] & a_mem & ~op[IS_WRITE];
  wire use_bc    = m[1] & t[4] & b_or_c
                 | m[1] & t[5] & op[OP_BLK_IN]
                 | m[2] & t[1] & b_or_c
                 | m[2] & t[3] & op[OP_BLK_OUT]
                 | m[3] & (t[3] | t[4]) & op[IS_BLK];
  wire use_de    = (m[2] & t[3] | m[3] & t[2]) & op[OP_BLK_LD];
  wire use_hl    = m[1] & t[4] & (op[IS_AT_HL] | op[IS_ADD16] | op[OP_LD_SP_HL] | op[OP_JP_HL] | op[OP_RLD_RRD] | op[OP_BLK_LD] | op[OP_BLK_CP])
                 | m[1] & t[5] & op[OP_BLK_OUT]
                 | m[2] & t[2] & op[IS_BLK] & ~op[OP_BLK_IN]
                 | m[2] & t[3] & (op[OP_BLK_IN] | op[OP_LD_R_N])
                 | m[3] & t[2] & op[OP_BLK_IN]
                 | m[3] & t[4] & op[OP_RLD_RRD]
                 | m[4] & (t[3] | t[4]) & op[IS_ADD16]
                 | m[5] & t[3] & op[IS_ADD16];
  wire use_sp    = m[1] & t[4] & (op[OP_INT2] | op[IS_STACK])
                 | m[1] & t[5] & (op[OP_INT2] | op[IS_STACK] | op[OP_LD_SP_HL])
                 | m[2] & t[2] & op[OP_INT2]
                 | m[3] & (t[4] | t[5]) & (op[OP_INT2] | op[IS_STACK])
                 | (m[3] | m[4]) & t[2] & op[IS_STACK]
                 | m[5] & t[2] & pops;
  wire use_ixy   = (m[2] & t[2] | m[3] & t[3]) & op[IS_AT_IXD];                  // base of IX+d
  wire [2:0] row_hl = op[IS_IXY] & ~op[IS_AT_HL] ? ROW_IXY : ROW_HL;             // DD and FD replace HL unless it is an address

  // ----- PC and I:R
  wire more_bytes = op[IS_IMM8] | op[IS_IMM16] | op[IS_AT_IXD];                  // the instruction has bytes after the opcode
  wire pc_advance = reset | t[1] & (m[1] | m[2] & more_bytes | m[3] & op[IS_IMM16]);          // PC <- PC + 1
  wire pc_address = cycle_end & (m[1] & more_bytes | m[2] & op[IS_IMM16] | m[3] & op[IS_BLK]
                               | last_cycle & ~(op[IS_JUMP] & go_on));                        // the next cycle reads at PC
  wire pc_move    = (m[2] & t[2] | m[3] & t[3]) & op[IS_REL]                                  // PC <-> internal bus
                  | (m[2] | m[3]) & t[1] & op[OP_INT2]
                  | (m[4] | m[5]) & t[1] & (op[IS_RST] | call)
                  | m[4] & t[4] & op[IS_BLK];
  wire ir_slot    = reset | m[1] & (t[2] | t[3]) | m[2] & t[3] & op[OP_INT2] | i_r_move;      // refresh, vector, LD with I or R

  // ----- counter result -> register
  wire count_back = m[1] & t[3]
                  | m[1] & t[5] & (op[OP_INT2] | op[IS_WRITE])
                  | m[2] & t[2] & (op[OP_INT2] | op[OP_EX_SP_HL] | op[IS_BLK])
                  | m[3] & t[2] & op[IS_BLK]
                  | m[4] & t[2] & (op[IS_BLK] | ~op[IS_AT_HL] & ~op[IS_BYTE_OP])
                  | (m[3] | m[4]) & t[4] & (op[IS_BLK] | op[IS_STACK])
                  | m[5] & t[2] & pops
                  | m[5] & t[4];

  // ----- decisions for the coming low half
  always @(posedge clk) if (fall) begin
    if (use_a | af_slot)            row <= ROW_AF;
    else if (use_bc)                row <= ROW_BC;
    else if (use_de)                row <= ROW_DE;
    else if (use_hl)                row <= row_hl;
    else if (use_ixy)               row <= ROW_IXY;
    else if (use_sp)                row <= ROW_SP;
    else if (coded) case (r[2:1])
      2'd0:                         row <= ROW_BC;
      2'd1:                         row <= ROW_DE;
      2'd2:                         row <= row_hl;
      default:                      row <= sp_pair ? ROW_SP : af_pair | r[0] ? ROW_AF : ROW_NONE;
    endcase
    else if (pc_move | ir_slot)     row <= ROW_NONE;
    else                            row <= ROW_WZ;

    read_lo  <= af_slot & ~f_pending
              | byte_read & r_is_low
              | m[1] & t[4] & (op[IS_ADD16] | rr_store)
              | m[2] & t[2]
              | m[3] & t[1] & op[OP_INT2]
              | m[4] & t[1] & (op[IS_ADD16] | rr_store)
              | m[5] & t[1] & word_in;
    read_hi  <= af_slot
              | byte_read & ~r_is_low
              | m[1] & t[4] & (op[OP_ROT_A] | op[OP_DJNZ] | op[IS_BLK_IO])
              | m[2] & (t[1] | t[3]) & op[OP_INT2]
              | m[3] & t[3] & op[IS_BYTE_OP_M3]
              | m[4] & t[1] & word_in
              | m[4] & t[4]
              | m[5] & t[1] & (op[IS_ADD16] | rr_store);
    write_lo <= af_slot & f_pending
              | byte_write & r_is_low
              | m[2] & t[3] & (word_in | rr_store) & ~op[OP_INT2]
              | m[3] & t[2] & (op[OP_INT2] | op[IS_BYTE_OP_M3] & ~op[IS_BLK])
              | m[4] & t[3] & word_wb;
    write_hi <= byte_write & ~r_is_low
              | m[1] & t[2] & op[IS_TO_A]
              | m[2] & t[1] & (a_mem | op[OP_DJNZ] | op[IS_BLK_IO])
              | m[3] & t[3] & (word_in | rr_store)
              | m[3] & t[5] & op[IS_BYTE_OP_M3]
              | m[4] & t[3] & a_mem
              | m[5] & t[3] & word_wb;

    ex_af    <= m[1] & t[1] & op[OP_EX_AF];
    exx      <= m[1] & t[2] & op[OP_EXX];
    ex_de    <= m[1] & t[2] & op[OP_EX_DE_HL];
    set_ixy  <= m[1] & t[2] & op[OP_PFX_IX];

    sel_pc       <= pc_advance | pc_address | pc_move;
    sel_ir       <= ir_slot;
    joined       <= ~(pc_advance | pc_address | m[1] & (t[2] | t[3]));           // PC and R work in parallel with the data
    from_counter <= pc_advance | count_back;
    latch_load   <= pc_advance | count_back
                  | m[1] & (t[2] | t[4])
                  | m[3] & t[2] & op[IS_STACK]
                  | m[3] & t[3] & op[IS_BLK]
                  | m[5] & t[3]
                  | cycle_end & (last_cycle | m[1] | m[3] | m[2] & ~op[OP_INT2] & ~op[OP_EX_SP_HL]);
  end

  // ----- counter
  reg  hold, new_cycle;                          // new_cycle: from the end of a cycle to the end of the next T1
  always @(posedge clk) if (fall) begin
    count_down <= m[1] & t[4] & (op[IS_RST] | op[OP_INT2] | op[OP_PUSH] | op[OP_INCDEC_RR] & ir[3])
                | (m[2] | m[3]) & t[1] & op[IS_BLK] & ir[3]
                | m[2] & t[1] & op[OP_INT2]
                | m[3] & t[3] & (op[OP_BLK_LD] | op[OP_BLK_CP] | op[IS_STACK] & go_on & ~op[OP_EX_SP_HL])
                | m[4] & t[1] & (op[IS_BLK] | op[IS_STACK] & op[IS_WRITE])
                | m[4] & t[3] & op[IS_BLK];
    hold       <= t[4] & op[OP_LD_SP_HL] | m[5] & t[3] & op[OP_EX_SP_HL];
    new_cycle  <= cycle_end | new_cycle & ~(t[1] | reset);
  end
  assign count_hold  = hold | new_cycle & hold_pc;
  assign count_clear = reset | m[1] & t[1] & restart_pc;
  assign count_r     = m[1] & t[3];

  initial begin
    row = ROW_NONE; {read_lo, read_hi, write_lo, write_hi, ex_af, exx, ex_de, set_ixy} = 8'd0;
    {sel_pc, sel_ir, joined, from_counter, latch_load, count_down, hold} = 7'd0; new_cycle = 1'b1;
  end
endmodule
`default_nettype wire
