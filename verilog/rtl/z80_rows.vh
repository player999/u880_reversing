// Rows of the general register file. Include inside a module body.
// verilator lint_off UNUSEDPARAM
localparam [2:0]
  ROW_NONE = 3'd0,
  ROW_BC   = 3'd1,
  ROW_DE   = 3'd2,
  ROW_HL   = 3'd3,
  ROW_IXY  = 3'd4,   // IX or IY, whichever the last prefix named
  ROW_SP   = 3'd5,
  ROW_AF   = 3'd6,
  ROW_WZ   = 3'd7;   // internal: operands, addresses, jump targets
// verilator lint_on UNUSEDPARAM
