# U880 core in Verilog, split into modules

A Z80-compatible processor recovered from die photographs of the MME U880/5 by Claude Opus 5.6. The code follows the equations derived from the die; no existing Z80 design was used.

## Modules

```
z80_core                     connections only
├── z80_reset                RESET input, full and "short" reset
├── z80_sequencer            T states T1..T6, machine cycles M1..M5, WAIT, BUSRQ
├── z80_instruction          instruction register and prefixes
│   └── z80_decoder          what the instruction is
├── z80_cycle_plan           how many cycles, how long they are, what they do on the bus
├── z80_interrupt            NMI, INT, HALT, IFF1, IFF2, IM modes
├── z80_registers            all registers
│   ├── z80_register_control what moves where in every T state
│   ├── z80_register_file    AF, BC, DE, HL with shadow copies, IX, IY, SP, WZ
│   └── z80_address_unit     PC, I, R, address latch, +1/-1 counter
├── z80_execute              computation
│   ├── z80_operands         operands x and y, shifter
│   ├── z80_alu              four-bit ALU
│   ├── z80_constant         DAA correction and the NMI address 66h
│   └── z80_flags            flags and branch conditions
├── z80_internal_bus         internal bus made of two halves
└── z80_bus_interface        strobes, address and data on the pins
```

![Block diagram](doc/blocks.svg)

`z80_op.vh` names the instructions and instruction groups, `z80_rows.vh` the rows of the register file, `z80_defs.vh` the width of the `op` bus.

## How the boundaries were chosen

- **Control sits next to what it controls.** Every unit gets the decoded instruction `op` and the time `m`, `t`, and derives its own signals. Before, a single module, `z80_control` with 103 ports, did all of this.
- **Only data, the plan of the bus cycle and a few states travel between units.** The top level has 46 connections between modules instead of 104. A bus counts as one connection, so the 102 lines of `op` count as one too.
- **Instructions are decoded in one place.** A group of instructions used by several units is a decoder line `IS_*`. A group used by one unit is defined in that unit.
- **Time and instruction are separate.** `z80_decoder` knows nothing about T states, `z80_sequencer` nothing about instructions.

| | first RTL | this version |
|---|---|---|
| modules | 8 | 18 |
| connections between top-level modules | 104 | 46 |
| most ports on one module | 103 | 32 |
| longest module, lines | 309 | 200 |
| LUT4 after synthesis for iCE40 | 1117 | 1161 |
| flip-flops | 461 | 442 |

## What is simpler than on the die

- The ALU is written as addition, AND, XOR and OR. On the die it is one shared circuit whose carries are switched off.
- RLD and RRD rotate the digits directly between `x` and `y`, without intermediate latches.
- DAA takes H and C from the flag latches, not from separate copies.
- Operand `y` is loaded straight from the bus, past the shifter.

The peculiarities of this die are kept: flag bits 5 and 3 come from the charge left on the bus, block I/O instructions leave C alone and always set N, and a short RESET in M1.T2 clears only PC.

## Clocking

`clk` runs at twice the frequency of PHI, and `phi` tells which half is in progress (1: PHI is high). All registers use the rising edge of `clk`. The condition `fall` (`phi` = 1) enables the registers that change when PHI falls, `rise` those that change when PHI rises. There are no latches and no internal tri-state buses.

Time in the control equations reads like this: `m[1] & t[3]` means "the transfer right after M1.T3", that is, in the low half of PHI that comes next.

## Running

Icarus Verilog and Verilator are enough.

```bash
make lint sim
```

The testbench prints every write to memory and to ports. `tb/hello.hex` sends the text `HELLO, 1984!` to a port.

## Verification

| Check | Volume | Result |
|---|---|---|
| Equivalence with the first RTL (Yosys, Bitwuzla, induction) | all pins, any inputs, unlimited time; the register array was cut out | proven |
| Does the proof notice errors | 11 errors planted in 9 modules | all 11 noticed |
| Comparison with the gate-level model of the die | 7200 random programs with INT, NMI, WAIT, BUSRQ, 2400 of them also with RESET | 0 mismatches |
