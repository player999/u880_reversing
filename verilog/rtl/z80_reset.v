// z80_reset: RESET input and the internal reset signals.
`default_nettype none
module z80_reset(
  input  wire clk, phi,
  input  wire reset_n,
  input  wire m1t2,                              // T2 of the opcode fetch
  input  wire prefix,                            // IR holds a prefix
  output reg  reset,
  output wire reset_next,                        // value of `reset` after the falling edge of PHI
  // A RESET that is active only around M1.T2 does not reset the processor: it restarts the program at 0
  // and leaves everything else alone.
  output reg  restart,
  output wire restart_next,                      // `restart` begins at the coming falling edge
  output wire restart_pc                         // PC must be cleared; waits until the prefixes are over
);
  wire fall = phi, rise = ~phi;
  reg  sampled;
  always @(posedge clk) if (rise) sampled <= ~reset_n;

  assign reset_next   = m1t2 ? reset : sampled;
  assign restart_next = m1t2 & sampled & ~reset;
  assign restart_pc   = restart & ~prefix;
  always @(posedge clk) if (fall) begin
    reset <= reset_next;
    if (reset_next)            restart <= 1'b0;
    else if (m1t2 & sampled)   restart <= 1'b1;
    else if (m1t2 & ~prefix)   restart <= 1'b0;
  end

  initial begin sampled = 1'b1; reset = 1'b1; restart = 1'b0; end
endmodule
`default_nettype wire
