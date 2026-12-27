// z80_core: the processor. Only connects the units.
//
// Clocking: clk runs at twice the frequency of PHI, and phi tells which half is in progress (1: PHI is high now).
// All registers use the rising edge of clk. "fall" (phi = 1) enables the registers that change when PHI falls,
// "rise" (phi = 0) those that change when PHI rises. There are no latches and no internal tri-state buses.
//
// Every unit gets the decoded instruction (op) and the time (m, t) and works out its own control signals.
// Between the units go only data, the plan of the bus cycle and a few states.
`include "z80_defs.vh"
`default_nettype none
module z80_core(
  input  wire clk,
  input  wire phi,
  input  wire int_n, nmi_n, wait_n, busrq_n, reset_n,
  input  wire [7:0] d_in,
  output wire [7:0] d_out,
  output wire d_oe,
  output wire [15:0] a_out,
  output wire a_oe,
  output wire ctl_oe,                            // MREQ, IORQ, RD, WR are driven
  output wire m1_n, mreq_n, iorq_n, rd_n, wr_n, rfsh_n, halt_n, busak_n
);
  // instruction and time
  wire [`Z80_OP_W-1:0] op;
  wire [7:0] ir;
  wire [5:1] m;
  wire [6:1] t;
  // plan of the current cycle
  wire cycle_end, last_cycle, insn_end, skip_to_m4, go_on, no_access, is_write, is_io;
  // state of the processor
  wire reset, reset_next, restart, restart_next, restart_pc;
  wire run, bus_granted, int_ack, int_ack_wait, halted, hold_pc, iff2;
  wire prefix, opcode_next, fetched, force_nmi, force_int1, force_int2;
  // conditions and flags
  wire cond_true, flag_z, bc_zero, af_slot, f_pending;
  // data
  wire [15:0] pair, address;
  wire [7:0] bus_lo, bus_hi, data, exec_lo, exec_lo_en, exec_hi;
  wire read_lo, read_hi, data_oe, exec_hi_en;

  z80_reset reset_unit(.clk(clk), .phi(phi), .reset_n(reset_n), .m1t2(m[1] & t[2]), .prefix(prefix),
    .reset(reset), .reset_next(reset_next), .restart(restart), .restart_next(restart_next), .restart_pc(restart_pc));

  z80_sequencer sequencer(.clk(clk), .phi(phi), .wait_n(wait_n), .busrq_n(busrq_n), .reset(reset),
    .cycle_end(cycle_end), .last_cycle(last_cycle), .skip_to_m4(skip_to_m4), .no_access(no_access), .is_io(is_io), .int_ack(int_ack),
    .m(m), .t(t), .run(run), .bus_granted(bus_granted), .int_ack_wait(int_ack_wait));

  z80_interrupt interrupt(.clk(clk), .phi(phi), .int_n(int_n), .nmi_n(nmi_n),
    .reset(reset), .reset_next(reset_next), .restart(restart), .restart_next(restart_next), .restart_pc(restart_pc),
    .m(m), .t(t), .insn_end(insn_end), .opcode_next(opcode_next), .op(op), .ir(ir[4:3]),
    .int_ack(int_ack), .halted(halted), .hold_pc(hold_pc), .iff2(iff2),
    .fetched(fetched), .force_nmi(force_nmi), .force_int1(force_int1), .force_int2(force_int2));

  z80_instruction instruction(.clk(clk), .phi(phi), .m(m), .t(t), .reset_next(reset_next), .d_in(d_in),
    .fetched(fetched), .force_nmi(force_nmi), .force_int1(force_int1), .force_int2(force_int2),
    .ir(ir), .op(op), .prefix(prefix), .opcode_next(opcode_next));

  z80_cycle_plan plan(.op(op), .m(m), .t(t), .reset(reset), .cond_true(cond_true), .flag_z(flag_z), .bc_zero(bc_zero),
    .cycle_end(cycle_end), .last_cycle(last_cycle), .insn_end(insn_end), .skip_to_m4(skip_to_m4), .go_on(go_on),
    .no_access(no_access), .is_write(is_write), .is_io(is_io));

  z80_registers registers(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .ir(ir[5:0]),
    .reset(reset), .restart_pc(restart_pc), .hold_pc(hold_pc), .cycle_end(cycle_end), .last_cycle(last_cycle), .go_on(go_on),
    .af_slot(af_slot), .f_pending(f_pending), .bus_lo(bus_lo), .bus_hi(bus_hi),
    .pair(pair), .read_lo(read_lo), .read_hi(read_hi), .address(address), .bc_zero(bc_zero));

  z80_execute execute(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .ir(ir[5:0]), .iff2(iff2), .bc_zero(bc_zero),
    .bus_lo(bus_lo), .bus_hi(bus_hi), .lo_out(exec_lo), .lo_en(exec_lo_en), .hi_out(exec_hi), .hi_en(exec_hi_en),
    .af_slot(af_slot), .f_pending(f_pending), .cond_true(cond_true), .flag_z(flag_z));

  z80_internal_bus internal_bus(.clk(clk), .phi(phi), .split_next(af_slot),
    .lo_in(read_lo ? pair[7:0] : data_oe ? data : exec_lo), .lo_en({8{read_lo | data_oe}} | exec_lo_en),
    .hi_in(read_hi ? pair[15:8] : exec_hi), .hi_en(read_hi | exec_hi_en), .lo(bus_lo), .hi(bus_hi));

  wire m1, mreq, iorq, rd, wr, rfsh, busak;
  z80_bus_interface bus_interface(.clk(clk), .phi(phi), .m(m), .t(t), .op(op), .reset(reset), .run(run), .bus_granted(bus_granted),
    .no_access(no_access), .is_write(is_write), .is_io(is_io), .int_ack(int_ack), .int_ack_wait(int_ack_wait),
    .address(address), .bus_lo(bus_lo), .data(data), .data_oe(data_oe),
    .d_in(d_in), .d_out(d_out), .d_oe(d_oe), .a_out(a_out), .a_oe(a_oe), .ctl_oe(ctl_oe),
    .m1(m1), .mreq(mreq), .iorq(iorq), .rd(rd), .wr(wr), .rfsh(rfsh), .busak(busak));
  assign {m1_n, mreq_n, iorq_n, rd_n, wr_n, rfsh_n, halt_n, busak_n} = ~{m1, mreq, iorq, rd, wr, rfsh, halted, busak};
endmodule
`default_nettype wire
