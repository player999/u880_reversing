// z80_registers: all programmer-visible registers with the address counter.
//
// Two register arrays share 16 columns. When the columns are joined, any pair can become an address or take the
// result of the counter. When they are separated, PC or R advances while the general registers talk to the data bus.
`include "z80_defs.vh"
`default_nettype none
module z80_registers(
  input  wire clk, phi,
  input  wire [5:1] m,
  input  wire [6:1] t,
  input  wire [`Z80_OP_W-1:0] op,
  input  wire [5:0] ir,
  input  wire reset, restart_pc, hold_pc,
  input  wire cycle_end, last_cycle, go_on,
  input  wire af_slot, f_pending,
  input  wire [7:0] bus_lo, bus_hi,
  output wire [15:0] pair,                       // selected pair, for the internal bus
  output wire read_lo, read_hi,                  // which bytes of it drive the bus
  output wire [15:0] address,
  output wire bc_zero
);
`include "z80_rows.vh"
  wire [2:0] row;
  wire write_lo, write_hi, ex_af, exx, ex_de, set_ixy;
  wire sel_pc, sel_ir, joined, from_counter, latch_load, count_down, count_hold, count_clear, count_r;
  wire [15:0] general, system, count;

  z80_register_control control(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .ir(ir),
    .reset(reset), .restart_pc(restart_pc), .hold_pc(hold_pc), .cycle_end(cycle_end), .last_cycle(last_cycle), .go_on(go_on),
    .af_slot(af_slot), .f_pending(f_pending),
    .row(row), .read_lo(read_lo), .read_hi(read_hi), .write_lo(write_lo), .write_hi(write_hi),
    .ex_af(ex_af), .exx(exx), .ex_de(ex_de), .set_ixy(set_ixy),
    .sel_pc(sel_pc), .sel_ir(sel_ir), .joined(joined), .from_counter(from_counter), .latch_load(latch_load),
    .count_down(count_down), .count_hold(count_hold), .count_clear(count_clear), .count_r(count_r));

  // columns of the general half and of the address half; columns that nobody drives read as 0, hence OUT (C),0 for code 6
  assign pair = joined & from_counter ? count : row != ROW_NONE ? general : sel_pc | sel_ir ? system : 16'd0;
  wire [15:0] general_in = {write_hi ? bus_hi : pair[15:8], write_lo ? bus_lo : pair[7:0]};
  wire [15:0] system_in  = from_counter ? count : joined ? general_in : system;

  z80_register_file file(.clk(clk), .phi(phi), .row(row), .we(write_lo | write_hi | joined & from_counter),
    .din(general_in), .dout(general), .ex_af(ex_af), .exx(exx), .ex_de(ex_de), .set_ixy(set_ixy), .ixy_is_iy(ir[5]));

  z80_address_unit address_unit(.clk(clk), .phi(phi), .sel_pc(sel_pc), .sel_ir(sel_ir), .din(system_in), .dout(system),
    .latch_load(latch_load), .address(address), .count_down(count_down), .count_hold(count_hold), .count_clear(count_clear),
    .count_r(count_r), .count(count), .bc_zero(bc_zero));
endmodule
`default_nettype wire
