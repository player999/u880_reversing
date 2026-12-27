// z80_instruction: instruction register, prefixes and the decoder.
`include "z80_defs.vh"
`default_nettype none
module z80_instruction(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire reset_next,
  input  wire [7:0] d_in,                        // data pins
  input  wire fetched, force_nmi, force_int1, force_int2,
  output reg  [7:0] ir,
  output wire [`Z80_OP_W-1:0] op,
  output wire prefix,                            // IR holds a prefix
  output wire opcode_next                        // a new opcode reaches IR in the next T state
);
`include "z80_op.vh"
  wire fall = phi, rise = ~phi;
  reg  page_cb, page_ed, use_ixy;

  z80_decoder decoder(.ir(ir), .page_cb(page_cb), .page_ed(page_ed), .use_ixy(use_ixy), .fetched(fetched),
    .force_nmi(force_nmi), .force_int1(force_int1), .force_int2(force_int2), .op(op));

  assign prefix = op[IS_PREFIX];

  // DD CB d op: the opcode is the fourth byte and is read in M3 instead of M1
  assign opcode_next = m[1] & t[2] | m[3] & t[1] & op[OP_IXCB_D];
  always @(posedge clk)
    if (rise & m[1] & t[3] | fall & m[3] & t[3] & op[OP_IXCB_D]) ir <= d_in;

  always @(posedge clk) if (fall) begin
    if (reset_next) begin
      page_cb <= 1'b0;
      page_ed <= 1'b0;
      use_ixy <= 1'b0;
    end else if (opcode_next) begin
      page_cb <= op[OP_PFX_CB];
      page_ed <= op[OP_PFX_ED];
      if (~op[OP_PFX_CB]) use_ixy <= op[OP_PFX_IX];     // CB keeps an earlier DD or FD in force
    end
  end

  initial begin ir = 8'h00; page_cb = 1'b0; page_ed = 1'b0; use_ixy = 1'b0; end
endmodule
`default_nettype wire
