// z80_register_file: AF, BC, DE, HL with their shadow copies, IX, IY, SP and the internal pair WZ.
// The exchange instructions move no data: they only change which row a name stands for.
`default_nettype none
module z80_register_file(
  input  wire clk, phi,
  input  wire [2:0] row,
  input  wire we,
  input  wire [15:0] din,
  output wire [15:0] dout,
  input  wire ex_af, exx, ex_de,
  input  wire set_ixy, ixy_is_iy                 // a DD or FD prefix
);
`include "z80_rows.vh"
  wire rise = ~phi;

  reg  shadow_af, shadow, iy;
  reg  [1:0] de_hl_swapped;                      // separately for the main and the shadow set
  always @(posedge clk) if (rise) begin
    if (ex_af)   shadow_af <= ~shadow_af;
    if (exx)     shadow <= ~shadow;
    if (ex_de)   de_hl_swapped[shadow] <= ~de_hl_swapped[shadow];
    if (set_ixy) iy <= ixy_is_iy;
  end

  localparam [3:0] AF = 4'd0, BC = 4'd2, DE = 4'd4, HL = 4'd6, IX = 4'd8, SP = 4'd10, WZ = 4'd11;   // +1: shadow copy, IY
  wire swapped = de_hl_swapped[shadow];
  reg  [3:0] index;
  always @* case (row)
    ROW_AF:  index = AF + {3'd0, shadow_af};
    ROW_BC:  index = BC + {3'd0, shadow};
    ROW_DE:  index = (swapped ? HL : DE) + {3'd0, shadow};
    ROW_HL:  index = (swapped ? DE : HL) + {3'd0, shadow};
    ROW_IXY: index = IX + {3'd0, iy};
    ROW_SP:  index = SP;
    default: index = WZ;
  endcase

  reg  [15:0] pairs [0:11];
  assign dout = pairs[index];
  always @(posedge clk) if (rise & we & row != ROW_NONE) pairs[index] <= din;

  integer i;
  initial begin
    shadow_af = 1'b0; shadow = 1'b0; iy = 1'b0; de_hl_swapped = 2'b00;
    for (i = 0; i < 12; i = i + 1) pairs[i] = 16'hffff;
  end
endmodule
`default_nettype wire
