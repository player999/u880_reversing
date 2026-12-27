// Names of the lines of the decoded-instruction bus `op`. Include inside a module body.
//
// OP_*  one instruction or one group of encodings (on the die, a row of the decoder matrix)
// IS_*  a property shared by several instructions and used by more than one unit
//
// verilator lint_off UNUSEDPARAM
localparam
  // no prefix
  OP_EX_AF     = 0,   // 08
  OP_DJNZ      = 1,   // 10
  OP_JR        = 2,   // 18
  OP_JR_CC     = 3,   // 20 28 30 38
  OP_LD_A_RR   = 4,   // 02 0A 12 1A      LD (BC),A  LD A,(BC)  ...
  OP_ROT_A     = 5,   // 07 0F 17 1F
  OP_DAA       = 6,   // 27
  OP_CPL       = 7,   // 2F
  OP_SCF       = 8,   // 37
  OP_CCF       = 9,   // 3F
  OP_LD_NN_HL  = 10,  // 22 2A
  OP_LD_NN_A   = 11,  // 32 3A
  OP_INCDEC_M  = 12,  // 34 35
  OP_LD_M_N    = 13,  // 36
  OP_LD_RR_NN  = 14,  // 01 11 21 31
  OP_ADD_HL    = 15,  // 09 19 29 39
  OP_INCDEC_RR = 16,  // 03 0B 13 1B ...
  OP_INCDEC_R  = 17,  // 04 05 0C 0D ... 34 35
  OP_LD_R_N    = 18,  // 06 0E ... 36
  OP_HALT      = 19,  // 76
  OP_LD_M_R    = 20,  // 70..77 except 76
  OP_LD_R_M    = 21,  // 46 4E ... except 76
  OP_LD_R_R    = 22,  // 40..7F
  OP_ALU_M     = 23,  // 86 8E ...
  OP_ALU_R     = 24,  // 80..BF
  OP_ALU_N     = 25,  // C6 CE ...
  OP_JP        = 26,  // C3
  OP_JP_CC     = 27,  // C2 CA ...
  OP_JP_HL     = 28,  // E9
  OP_CALL      = 29,  // CD
  OP_CALL_CC   = 30,  // C4 CC ...
  OP_RET       = 31,  // C9
  OP_RET_CC    = 32,  // C0 C8 ...
  OP_RST       = 33,  // C7 CF ...
  OP_PUSH      = 34,  // C5 D5 E5 F5
  OP_PUSHPOP   = 35,  // C1 C5 D1 D5 ...
  OP_IO_N_A    = 36,  // D3 DB
  OP_OUT_N_A   = 37,  // D3
  OP_EXX       = 38,  // D9
  OP_EX_SP_HL  = 39,  // E3
  OP_EX_DE_HL  = 40,  // EB
  OP_LD_SP_HL  = 41,  // F9
  OP_EI_DI     = 42,  // F3 FB
  OP_PFX_CB    = 43,  // CB
  OP_PFX_ED    = 44,  // ED
  OP_PFX_IX    = 45,  // DD FD
  // after CB
  OP_CB_ROT    = 46,  // CB 00..3F
  OP_BIT       = 47,  // CB 40..7F
  OP_RES       = 48,  // CB 80..BF
  OP_SET       = 49,  // CB C0..FF
  // after ED
  OP_LD_A_IR   = 50,  // 57 5F            LD A,I  LD A,R
  OP_LD_IR     = 51,  // 47 4F 57 5F      the same and LD I,A  LD R,A
  OP_RLD_RRD   = 52,  // 67 6F
  OP_IN_R_C    = 53,  // 40 48 ...
  OP_IO_R_C    = 54,  // 40 41 48 49 ...
  OP_ADCSBC    = 55,  // 42 4A ...
  OP_LD_NN_RR  = 56,  // 43 4B ...
  OP_NEG       = 57,  // 44 ...
  OP_RETN      = 58,  // 45 4D ...
  OP_IM        = 59,  // 46 56 5E ...
  OP_BLK_LD    = 60,  // A0 A8 B0 B8
  OP_BLK_CP    = 61,  // A1 A9 B1 B9
  OP_BLK_IN    = 62,  // A2 AA B2 BA
  OP_BLK_OUT   = 63,  // A3 AB B3 BB
  OP_BLK_ONCE  = 64,  // A0..A3 A8..AB    block instruction without repetition
  // after DD CB d or FD CB d
  OP_IXCB_D    = 65,  // IR still holds CB: the offset and the opcode itself are being read
  OP_IXCB      = 66,  // the instruction itself, operand at IX+d or IY+d
  // writes that have no line of their own above
  OP_LD_M_A    = 67,  // 02 12 22 32
  OP_OUT_C     = 68,  // ED 41 49 ...
  OP_LD_NN_RR_W= 69,  // ED 43 53 63 73
  // the eight ALU operations, both with a register and with an immediate operand
  OP_ADD       = 70,
  OP_ADC       = 71,
  OP_SUB       = 72,
  OP_SBC       = 73,
  OP_AND       = 74,
  OP_XOR       = 75,
  OP_OR        = 76,
  OP_CP        = 77,
  // internal instructions that replace the fetched one
  OP_NMI       = 78,  // restart at 66h
  OP_INT1      = 79,  // interrupt mode 1: restart at 38h
  OP_INT2      = 80,  // interrupt mode 2: call through the vector table
  // properties
  IS_CB        = 81,  // the instruction follows a CB prefix
  IS_IXY       = 82,  // DD or FD: IX or IY takes the place of HL
  IS_PREFIX    = 83,  // CB, ED, DD or FD itself
  IS_RST       = 84,  // RST n, NMI, interrupt mode 1
  IS_BLK       = 85,  // any block instruction
  IS_BLK_IO    = 86,  // block input or output
  IS_ADD16     = 87,  // ADD HL,rr  ADC HL,rr  SBC HL,rr
  IS_ALU       = 88,  // one of the eight ALU operations
  IS_ROT       = 89,  // rotates and shifts
  IS_AT_HL     = 90,  // operand in memory at (HL) or (IX+d)
  IS_AT_IXD    = 91,  // operand in memory at (IX+d) or (IY+d)
  IS_IMM8      = 92,  // one operand byte follows the opcode
  IS_IMM16     = 93,  // a second operand byte is read in M3
  IS_REL       = 94,  // JR and DJNZ
  IS_JUMP      = 95,  // anything that may load PC
  IS_STACK     = 96,  // works with the stack
  IS_WRITE     = 97,  // ends with a write to memory or to a port
  IS_TO_A      = 98,  // the result goes to A
  IS_TO_R      = 99,  // the result goes to register r
  IS_BYTE_OP   = 100, // the ALU works on a byte other than A: CB group, INC and DEC, B in DJNZ and block I/O
  IS_BYTE_OP_M3= 101; // the same in M2 and M3, where the offset of IX+d is added as well
// verilator lint_on UNUSEDPARAM
