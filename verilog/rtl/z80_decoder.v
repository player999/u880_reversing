// z80_decoder: what the instruction in IR is. Combinational; knows nothing about time.
`include "z80_defs.vh"
`default_nettype none
module z80_decoder(
  input  wire [7:0] ir,
  input  wire page_cb, page_ed,                  // prefix seen before this opcode
  input  wire use_ixy,                           // DD or FD seen
  input  wire fetched,                           // 1: execute IR; 0: an internal instruction replaces it
  input  wire force_nmi, force_int1, force_int2, // which one
  output wire [`Z80_OP_W-1:0] op
);
`include "z80_op.vh"
  wire base = fetched & ~page_cb & ~page_ed;
  wire [1:0] q = ir[7:6];                        // quadrant of the opcode table
  wire [2:0] y = ir[5:3];
  wire [2:0] z = ir[2:0];
  wire b0 = base & q==2'd0, b1 = base & q==2'd1, b2 = base & q==2'd2, b3 = base & q==2'd3;
  wire e1 = page_ed & q==2'd1;
  wire eb = page_ed & q==2'd2 & ir[5] & ~ir[2];

  // ----- no prefix
  assign op[OP_EX_AF]     = base & ir==8'h08;
  assign op[OP_DJNZ]      = base & ir==8'h10;
  assign op[OP_JR]        = base & ir==8'h18;
  assign op[OP_JR_CC]     = b0 & ir[5] & z==3'd0;
  assign op[OP_LD_A_RR]   = b0 & ~ir[5] & z==3'd2;
  assign op[OP_ROT_A]     = b0 & ~ir[5] & z==3'd7;
  assign op[OP_DAA]       = base & ir==8'h27;
  assign op[OP_CPL]       = base & ir==8'h2f;
  assign op[OP_SCF]       = base & ir==8'h37;
  assign op[OP_CCF]       = base & ir==8'h3f;
  assign op[OP_LD_NN_HL]  = b0 & ir[5:4]==2'b10 & z==3'd2;
  assign op[OP_LD_NN_A]   = b0 & ir[5:4]==2'b11 & z==3'd2;
  assign op[OP_INCDEC_M]  = b0 & y==3'd6 & ir[2:1]==2'b10;
  assign op[OP_LD_M_N]    = base & ir==8'h36;
  assign op[OP_LD_RR_NN]  = b0 & ir[3:0]==4'h1;
  assign op[OP_ADD_HL]    = b0 & ir[3:0]==4'h9;
  assign op[OP_INCDEC_RR] = b0 & z==3'd3;
  assign op[OP_INCDEC_R]  = b0 & ir[2:1]==2'b10;
  assign op[OP_LD_R_N]    = b0 & z==3'd6;
  assign op[OP_HALT]      = base & ir==8'h76;
  assign op[OP_LD_M_R]    = b1 & y==3'd6 & z!=3'd6;
  assign op[OP_LD_R_M]    = b1 & z==3'd6 & y!=3'd6;
  assign op[OP_LD_R_R]    = b1;
  assign op[OP_ALU_M]     = b2 & z==3'd6;
  assign op[OP_ALU_R]     = b2;
  assign op[OP_ALU_N]     = b3 & z==3'd6;
  assign op[OP_JP]        = base & ir==8'hc3;
  assign op[OP_JP_CC]     = b3 & z==3'd2;
  assign op[OP_JP_HL]     = base & ir==8'he9;
  assign op[OP_CALL]      = base & ir==8'hcd;
  assign op[OP_CALL_CC]   = b3 & z==3'd4;
  assign op[OP_RET]       = base & ir==8'hc9;
  assign op[OP_RET_CC]    = b3 & z==3'd0;
  assign op[OP_RST]       = b3 & z==3'd7;
  assign op[OP_PUSH]      = b3 & ir[3:0]==4'h5;
  assign op[OP_PUSHPOP]   = b3 & ~ir[3] & ir[1:0]==2'b01;
  assign op[OP_IO_N_A]    = b3 & ir[5:4]==2'b01 & z==3'd3;
  assign op[OP_OUT_N_A]   = base & ir==8'hd3;
  assign op[OP_EXX]       = base & ir==8'hd9;
  assign op[OP_EX_SP_HL]  = base & ir==8'he3;
  assign op[OP_EX_DE_HL]  = base & ir==8'heb;
  assign op[OP_LD_SP_HL]  = base & ir==8'hf9;
  assign op[OP_EI_DI]     = b3 & ir[5:4]==2'b11 & z==3'd3;
  assign op[OP_PFX_CB]    = base & ir==8'hcb;
  assign op[OP_PFX_ED]    = base & ir==8'hed;
  assign op[OP_PFX_IX]    = b3 & ir[4:0]==5'b11101;

  // ----- after CB
  assign op[OP_CB_ROT]    = page_cb & q==2'd0;
  assign op[OP_BIT]       = page_cb & q==2'd1;
  assign op[OP_RES]       = page_cb & q==2'd2;
  assign op[OP_SET]       = page_cb & q==2'd3;

  // ----- after ED
  assign op[OP_LD_A_IR]   = e1 & ir[5:4]==2'b01 & z==3'd7;
  assign op[OP_LD_IR]     = e1 & ~ir[5] & z==3'd7;
  assign op[OP_RLD_RRD]   = e1 & ir[5:4]==2'b10 & z==3'd7;
  assign op[OP_IN_R_C]    = e1 & z==3'd0;
  assign op[OP_IO_R_C]    = e1 & ir[2:1]==2'b00;
  assign op[OP_ADCSBC]    = e1 & z==3'd2;
  assign op[OP_LD_NN_RR]  = e1 & z==3'd3;
  assign op[OP_NEG]       = e1 & z==3'd4;
  assign op[OP_RETN]      = e1 & z==3'd5;
  assign op[OP_IM]        = e1 & z==3'd6;
  assign op[OP_BLK_LD]    = eb & ir[1:0]==2'd0;
  assign op[OP_BLK_CP]    = eb & ir[1:0]==2'd1;
  assign op[OP_BLK_IN]    = eb & ir[1:0]==2'd2;
  assign op[OP_BLK_OUT]   = eb & ir[1:0]==2'd3;
  assign op[OP_BLK_ONCE]  = eb & ~ir[4];

  // ----- after DD CB or FD CB
  assign op[OP_IXCB_D]    = use_ixy & ir==8'hcb;
  assign op[OP_IXCB]      = use_ixy & page_cb;

  // ----- writes
  assign op[OP_LD_M_A]    = b0 & ir[3:0]==4'h2;
  assign op[OP_OUT_C]     = e1 & z==3'd1;
  assign op[OP_LD_NN_RR_W]= e1 & ir[3:0]==4'h3;

  // ----- internal instructions
  assign op[OP_NMI]       = force_nmi;
  assign op[OP_INT1]      = force_int1;
  assign op[OP_INT2]      = force_int2;

  // ----- properties
  wire nn_access = op[OP_LD_NN_HL] | op[OP_LD_NN_RR] | op[OP_LD_NN_A];
  wire jp_call   = op[OP_JP] | op[OP_JP_CC] | op[OP_CALL] | op[OP_CALL_CC];
  wire returns   = op[OP_RET] | op[OP_RET_CC] | op[OP_RETN];
  wire alu       = op[OP_ALU_R] | op[OP_ALU_N];
  genvar i;
  generate for (i = 0; i < 8; i = i + 1) begin : alu_line
    assign op[OP_ADD + i] = alu & y==i;
  end endgenerate

  assign op[IS_CB]     = page_cb;
  assign op[IS_IXY]    = use_ixy;
  assign op[IS_PREFIX] = op[OP_PFX_CB] | op[OP_PFX_ED] | op[OP_PFX_IX];
  assign op[IS_RST]    = op[OP_RST] | force_nmi | force_int1;
  assign op[IS_BLK]    = eb;
  assign op[IS_BLK_IO] = eb & ir[1];
  assign op[IS_ADD16]  = op[OP_ADD_HL] | op[OP_ADCSBC];
  assign op[IS_ALU]    = alu;
  assign op[IS_ROT]    = op[OP_ROT_A] | op[OP_CB_ROT];
  assign op[IS_AT_HL]  = op[OP_LD_M_R] | op[OP_LD_R_M] | op[OP_ALU_M] | op[OP_INCDEC_M] | op[OP_LD_M_N]
                       | op[OP_IXCB_D] | op[OP_IXCB] | page_cb & z==3'd6;
  assign op[IS_AT_IXD] = op[IS_AT_HL] & use_ixy;
  assign op[IS_REL]    = op[OP_JR] | op[OP_JR_CC] | op[OP_DJNZ];
  assign op[IS_IMM8]   = op[OP_LD_R_N] | op[OP_ALU_N] | op[OP_IO_N_A] | op[IS_REL];
  assign op[IS_IMM16]  = op[OP_LD_RR_NN] | nn_access | jp_call | op[OP_IXCB_D] | op[OP_IXCB] | op[OP_LD_M_N] & use_ixy;
  assign op[IS_JUMP]   = op[IS_RST] | force_int2 | returns | jp_call | op[OP_JP_HL] | op[IS_REL];
  assign op[IS_STACK]  = op[IS_RST] | returns | op[OP_CALL] | op[OP_CALL_CC] | op[OP_PUSHPOP] | op[OP_EX_SP_HL];
  assign op[IS_WRITE]  = op[IS_RST] | op[OP_CALL] | op[OP_CALL_CC] | op[OP_PUSH] | op[OP_EX_SP_HL] | op[OP_LD_SP_HL] | op[OP_LD_M_R]
                       | op[OP_LD_M_N] | op[OP_LD_M_A] | op[OP_LD_NN_RR_W] | op[OP_OUT_N_A] | op[OP_OUT_C] | op[OP_INCDEC_RR] | op[OP_RLD_RRD];
  assign op[IS_TO_A]   = alu & ~op[OP_CP] | op[OP_DAA] | op[OP_CPL] | op[OP_NEG] | op[OP_ROT_A] | op[OP_LD_A_IR] | op[OP_RLD_RRD];
  assign op[IS_TO_R]   = op[OP_LD_R_N] | op[OP_LD_R_R] | op[OP_INCDEC_R] | op[OP_CB_ROT] | op[OP_RES] | op[OP_SET] | op[OP_IN_R_C];
  assign op[IS_BYTE_OP]    = page_cb | op[OP_INCDEC_R] | op[IS_REL] | op[IS_BLK_IO];
  assign op[IS_BYTE_OP_M3] = op[IS_BYTE_OP] | op[IS_AT_IXD];
endmodule
`default_nettype wire
