// z80_internal_bus: the two halves of the internal data bus.
//
// The low half serves the data latch, F and the low bytes of the register pairs; the high half serves the high bytes
// and the ALU. They are normally joined into one 8-bit bus and split only while A and F move at the same time.
// An undriven bus keeps its value. On the die this is charge, and it is visible to programs: flags 5 and 3 come from it.
`default_nettype none
module z80_internal_bus(
  input  wire clk, phi,
  input  wire split_next,                        // split the bus in the next T state
  input  wire [7:0] lo_in, lo_en,                // per-bit enable: F does not drive bits 5 and 3
  input  wire [7:0] hi_in,
  input  wire hi_en,
  output wire [7:0] lo, hi
);
  wire fall = phi, rise = ~phi;
  reg  split;
  reg  [7:0] lo_held, hi_held;
  always @(posedge clk) if (fall) split <= split_next;
  always @(posedge clk) if (rise) begin
    lo_held <= lo;
    hi_held <= hi;
  end
  wire [7:0] hi_alone = hi_en ? hi_in : hi_held;
  assign lo = lo_in & lo_en | (split ? lo_held : hi_alone) & ~lo_en;
  assign hi = split ? hi_alone : lo;

  initial begin split = 1'b0; lo_held = 8'd0; hi_held = 8'd0; end
endmodule
`default_nettype wire
