// z80_interrupt: NMI, INT, HALT, the interrupt enable flip-flops and the interrupt mode.
// Decides whether the fetched opcode is executed or replaced by an internal instruction.
`include "z80_defs.vh"
`default_nettype none
module z80_interrupt(
  input  wire clk, phi,
  input  wire int_n, nmi_n,
  input  wire reset, reset_next, restart, restart_next, restart_pc,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire insn_end,                          // the instruction ends with this T state
  input  wire opcode_next,                       // a new opcode reaches IR in the next T state
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [4:3] ir,
  output wire int_ack,                           // acknowledging INT
  output wire halted,
  output wire hold_pc,                           // do not advance PC
  output reg  iff2,
  output wire fetched,                           // 1: execute the opcode from memory
  output wire force_nmi, force_int1, force_int2  // 0: execute one of these instead, or nothing
);
`include "z80_op.vh"
  wire fall = phi, rise = ~phi;

  // ----- NMI: a falling edge is remembered; after it is accepted a new edge is needed
  reg  nmi_ack_r, nmi_arm_r, nmi_high_r, nmi_seen_r, nmi_req;
  wire nmi_ack  = nmi_ack_r & ~reset;
  wire nmi_arm  = phi ? ~reset & ~nmi_ack : nmi_arm_r;
  wire nmi_high = nmi_arm & (nmi_high_r | nmi_n);
  wire nmi_seen = nmi_arm & (nmi_seen_r | nmi_high & ~nmi_n);
  always @(posedge clk) begin
    nmi_high_r <= nmi_high;
    nmi_seen_r <= nmi_seen;
    if (fall) nmi_arm_r <= nmi_arm;
    if (rise) nmi_req   <= nmi_seen;
  end

  // ----- INT: a level, ignored right after EI or DI
  reg  int_ack_r, int_req, iff1;
  assign int_ack = int_ack_r & ~reset;
  always @(posedge clk) if (rise) int_req <= ~int_n;
  wire take_int = int_req & ~nmi_req & iff1 & ~op[OP_EI_DI];
  wire take_any = insn_end & (take_int | nmi_req);

  // ----- what to do next is decided at the end of an instruction
  reg  halted_r;
  always @(posedge clk) if (fall) begin
    if (reset_next) begin
      int_ack_r <= 1'b0;
      nmi_ack_r <= 1'b0;
    end else if (insn_end) begin
      int_ack_r <= take_int;
      nmi_ack_r <= nmi_req;
    end
    if (reset_next | restart | take_any) halted_r <= 1'b0;
    else if (insn_end & op[OP_HALT])     halted_r <= 1'b1;
    else if (int_ack | nmi_ack)          halted_r <= 1'b0;
  end
  assign halted  = halted_r & ~reset & ~restart & ~int_ack & ~nmi_ack;
  assign hold_pc = halted | nmi_ack | int_ack;

  // ----- interrupt enable and mode
  reg  [1:0] im;                                 // bits 4 and 3 of the IM opcode: 0x mode 0, 10 mode 1, 11 mode 2
  wire set_iff = m[1] & t[1] & op[OP_EI_DI];
  always @(posedge clk) if (fall) begin
    if (reset_next | int_ack | nmi_ack | take_any)       iff1 <= 1'b0;
    else if (m[1] & t[2] & op[OP_RETN])                  iff1 <= iff2;
    else if (set_iff)                                    iff1 <= ir[3];
    if (reset_next | int_ack | insn_end & take_int)      iff2 <= 1'b0;      // NMI leaves IFF2 alone
    else if (set_iff)                                    iff2 <= ir[3];
    if (reset_next)                                      im <= 2'b00;
    else if (m[1] & t[1] & op[OP_IM])                    im <= ir;
  end

  // ----- replacing the instruction: in HALT, NMI, INT in modes 1 and 2 and after a restart the opcode is not executed
  reg  fetched_r;
  assign fetched = fetched_r & ~reset;
  always @(posedge clk) if (fall) begin
    if (reset_next)       fetched_r <= 1'b0;
    // a restart ends HALT at once, so the opcode read in this very M1 is already executed
    else if (opcode_next) fetched_r <= (~halted | restart_next) & ~nmi_ack & ~restart_pc & ~(int_ack & im[1]);
  end
  assign force_nmi  = ~fetched & nmi_ack;
  assign force_int1 = ~fetched & int_ack & ~nmi_ack & im == 2'b10;
  assign force_int2 = ~fetched & int_ack & im == 2'b11;

  initial begin
    {nmi_ack_r, nmi_arm_r, nmi_high_r, nmi_seen_r, nmi_req} = 5'd0;
    {int_ack_r, int_req, iff1, iff2, halted_r, fetched_r} = 6'd0;
    im = 2'b00;
  end
endmodule
`default_nettype wire
