// tb.v: a simple testbench. 64 KB of memory; prints every write to memory and to ports.
//   +prog=FILE   program, a $readmemh file
//   +n=N         how many half-cycles of PHI to run (2000 by default)
`timescale 1ns/1ps
module tb;
  reg  clk = 0, reset_n = 0;
  wire phi, m1_n, mreq_n, iorq_n, rd_n, wr_n;
  wire [7:0]  d;
  wire [15:0] a;

  // memory; an input port reads as FF, and so does the interrupt vector
  reg  [7:0] mem [0:65535];
  wire       reading = ~rd_n & ~(mreq_n & iorq_n) | ~iorq_n & ~m1_n;
  wire [7:0] d_in    = ~mreq_n ? mem[a] : 8'hff;

  z80_rtl dut(.clk(clk), .phi(phi), .INT(1'b1), .NMI(1'b1), .WAIT(1'b1), .BUSRQ(1'b1), .RESET(reset_n),
    .d_in(d_in), .d_en(reading), .D(d), .A(a), .M1n(m1_n), .MREQ(mreq_n), .IORQ(iorq_n), .RD(rd_n), .WR(wr_n),
    .RFSH(), .HALT(), .BUSAK());

  // the previous half-cycle: a write is complete when WR goes back to 1
  reg        wr_was_n = 1, mreq_was_n = 1;
  reg [15:0] a_was;
  reg [7:0]  d_was;

  reg [8*200:1] file;
  integer i, n, limit;
  initial begin
    for (i = 0; i < 65536; i = i + 1) mem[i] = 8'h00;
    if ($value$plusargs("prog=%s", file)) $readmemh(file, mem);
    if (!$value$plusargs("n=%d", limit)) limit = 2000;
    for (n = 0; n < limit; n = n + 1) begin
      #5 clk = 1;
      #5 clk = 0;
      if (n == 40) reset_n = 1;
      if (wr_n & ~wr_was_n) begin
        $display("%0d %s %h=%h", n, mreq_was_n ? "OUT" : "W", a_was, d_was);
        if (~mreq_was_n) mem[a_was] = d_was;
      end
      wr_was_n   = wr_n;
      mreq_was_n = mreq_n;
      a_was      = a;
      d_was      = d;
    end
    $finish;
  end
endmodule
