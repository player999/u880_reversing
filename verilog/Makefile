# make lint | sim | synth
RTL := $(wildcard rtl/*.v)
INC := $(wildcard rtl/*.vh)

all: lint sim

lint:
	verilator --lint-only -Wall -Wno-UNUSEDSIGNAL -Irtl --top-module z80_core $(RTL)

build/tb.vvp: $(RTL) $(INC) tb/tb.v tb/z80_rtl.v
	mkdir -p build
	iverilog -g2005 -Wall -Wno-timescale -Irtl -o $@ tb/tb.v tb/z80_rtl.v $(RTL)

sim: build/tb.vvp
	vvp build/tb.vvp +prog=tb/hello.hex +n=1500

synth:
	yosys -p "read_verilog -Irtl $(RTL); synth_ice40 -top z80_core; stat" | tail -20

.PHONY: all lint sim synth
