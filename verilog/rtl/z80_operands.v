// z80_operands: the two operand registers of the ALU and the shifter in front of them.
// y usually holds A, x the other operand. A shift is done on the way into x; the ALU then adds zero.
`include "z80_defs.vh"
`default_nettype none
module z80_operands(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [5:3] ir,                          // kind of shift or number of the bit
  input  wire af_slot, start,
  input  wire flag_c,
  input  wire [7:0] bus,
  output reg  [7:0] x, y,
  output wire shift_out,                         // the bit that leaves the shifter
  output reg  x_oe, y_oe                         // the register drives the internal bus
);
`include "z80_op.vh"
  wire fall = phi, rise = ~phi;

  // ----- shifter
  localparam [1:0] ROTATE = 2'd0, THROUGH_C = 2'd1, ARITHMETIC = 2'd2, LOGICAL = 2'd3;
  wire right = ir[3];
  reg  shift_in;
  always @* case (ir[5:4])
    ROTATE:     shift_in = right ? bus[0] : bus[7];
    THROUGH_C:  shift_in = flag_c;
    ARITHMETIC: shift_in = right & bus[7];
    LOGICAL:    shift_in = ~right;               // the undocumented left shift brings in 1
  endcase
  wire [7:0] shifted = right ? {shift_in, bus[7:1]} : {bus[6:0], shift_in};
  assign shift_out   = right ? bus[0] : bus[7];

  // ----- what happens to the registers in the coming low half of PHI
  wire second = (m[1] & t[4] | m[4] & t[3])
              & (op[IS_ALU] | op[IS_ROT] | op[OP_DAA] | op[OP_LD_R_N] | op[OP_LD_R_R] | op[OP_IN_R_C] | op[OP_LD_A_IR]);
  reg  x_load, x_shift, x_bit, x_ones, x_clear, x_rst;
  reg  y_load, y_clear;
  reg  digits;                                   // RLD, RRD: rotate three digits
  always @(posedge clk) if (fall) begin
    x_load  <= second
             | (m[1] | m[2]) & t[3]
             | m[1] & t[5] & op[IS_RST]
             | m[4] & t[1] & (op[IS_ADD16] | op[IS_AT_IXD])
             | m[5] & t[1] & op[IS_ADD16];
    x_shift <= second & op[IS_ROT];
    x_bit   <= op[IS_CB] & (m[1] & t[3] | m[4] & t[1] & op[IS_AT_IXD]);          // BIT, SET, RES: a mask with one bit set
    x_ones  <= m[1] & t[5] & op[OP_INT1];                                        // FF is the opcode of RST 38h
    x_clear <= m[3] & t[3] & op[IS_BYTE_OP_M3]
             | m[4] & t[2] & op[OP_RLD_RRD]
             | start & op[IS_BYTE_OP] & ~op[IS_CB];
    x_rst   <= m[4] & t[2] & op[IS_RST] & ~op[OP_NMI];                           // address of RST n from its opcode
    y_load  <= af_slot
             | m[1] & t[4] & (op[IS_ADD16] | op[IS_BYTE_OP])
             | m[1] & t[5] & op[OP_INT2]
             | m[2] & t[2] & op[IS_BYTE_OP_M3]
             | m[3] & t[3] & op[IS_BYTE_OP_M3]
             | m[4] & t[3] & op[IS_BYTE_OP]
             | m[4] & t[4] & op[IS_ADD16];
    y_clear <= start & (op[OP_CPL] | op[OP_NEG] | op[IS_RST] | op[OP_LD_R_N] | op[OP_LD_R_R] | op[OP_IN_R_C] | op[OP_LD_A_IR] | op[IS_ROT]);
    digits  <= m[3] & op[OP_RLD_RRD] & (t[2] | t[4] & ~ir[3]);                   // once for RLD, twice for RRD
    x_oe    <= m[1] & t[4] & op[OP_LD_IR] & ~ir[4]
             | m[3] & t[1] & ~op[OP_INT2]
             | m[3] & t[3] & (op[OP_INT2] | op[OP_RLD_RRD])
             | m[4] & t[1] & op[OP_RLD_RRD]
             | m[4] & t[3] & op[IS_RST];
    y_oe    <= m[2] & t[1] & op[OP_IO_N_A]
             | m[3] & t[2] & op[OP_INT2]
             | m[5] & t[3] & op[IS_RST];
  end

  always @(posedge clk) if (rise) begin
    if (x_clear)      x <= 8'h00;
    else if (x_load)  x <= x_bit ? 8'd1 << ir : x_ones ? 8'hff : x_shift ? shifted : bus;
    else if (digits)  x <= {x[3:0], y[3:0]};
    else if (x_rst)   x <= x & 8'h38;

    if (y_clear)      y <= 8'h00;
    else if (y_load)  y <= bus;
    else if (digits)  y[3:0] <= x[7:4];
  end

  initial begin
    x = 8'd0; y = 8'd0;
    {x_load, x_shift, x_bit, x_ones, x_clear, x_rst, y_load, y_clear, digits, x_oe, y_oe} = 11'd0;
  end
endmodule
`default_nettype wire
