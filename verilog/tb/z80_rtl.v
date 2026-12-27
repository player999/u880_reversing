// z80_rtl: the core with the pin set of the gate-level model rtl/z80_gates.v, so that both run in the same testbench.
// Released pins keep their last value, like the charge on a pin without a pull-up.
`timescale 1ns/1ps
module z80_rtl(
  input  wire clk,
  output reg  phi,
  input  wire INT, NMI, WAIT, BUSRQ, RESET,      // active level 0
  input  wire [7:0] d_in,
  input  wire d_en,
  output wire [7:0] D,
  output wire [15:0] A,
  output wire M1n, MREQ, IORQ, RD, WR, RFSH, HALT, BUSAK);
  wire [7:0] d_out; wire [15:0] a_out; wire d_oe, a_oe, ctl_oe, mreq_n, iorq_n, rd_n, wr_n;
  reg  [7:0] d_held; reg [15:0] a_held; reg [3:0] ctl_held;
  initial begin phi = 0; d_held = 0; a_held = 0; ctl_held = 4'hf; end
  always @(posedge clk) begin phi <= ~phi; d_held <= D; a_held <= A; ctl_held <= {MREQ, IORQ, RD, WR}; end
  assign D = d_oe ? d_out : d_en ? d_in : d_held;
  assign A = a_oe ? a_out : a_held;
  assign {MREQ, IORQ, RD, WR} = ctl_oe ? {mreq_n, iorq_n, rd_n, wr_n} : ctl_held;
  z80_core u(.clk(clk), .phi(phi), .int_n(INT), .nmi_n(NMI), .wait_n(WAIT), .busrq_n(BUSRQ), .reset_n(RESET), .d_in(D), .d_out(d_out), .d_oe(d_oe),
    .a_out(a_out), .a_oe(a_oe), .ctl_oe(ctl_oe), .m1_n(M1n), .mreq_n(mreq_n), .iorq_n(iorq_n), .rd_n(rd_n), .wr_n(wr_n), .rfsh_n(RFSH),
    .halt_n(HALT), .busak_n(BUSAK));
endmodule
