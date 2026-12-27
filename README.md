# U880: from a die photo to Verilog

Claude Opus 5.6 was given microscope photographs of a U880, a Z80-compatible processor made in Erfurt in 1984, and asked to reverse-engineer it. A project by Taras Zakharchenko, made with Claude Opus 5.6. This repository holds the result and an interactive report about how it was done.

**Report: https://player999.github.io/u880_reversing/** (English, German, Polish, Ukrainian)

No existing Z80 design was used: no published schematics, netlists, layer maps or cores. Third-party test programs were used only for checking. One web search made before this rule was set had shown rough locations of a few suspected trap transistors and four of their numbers from someone else's netlist; they were not used.

## Design files

| File | Contents |
|---|---|
| [`files/u880_masks_v5.gds`](files/u880_masks_v5.gds), [`.lyp`](files/u880_masks_v5.lyp) | Photomasks, seven layers, micrometres; layer colours for KLayout |
| [`files/u880_floorplan.pdf`](files/u880_floorplan.pdf) | Floorplan: 26 functional blocks and 32 output drivers |
| [`files/u880.cdl`](files/u880.cdl) | Transistor netlist: 8861 transistors, 3534 nodes, with W, L and position |
| [`files/u880_with_capacitances.sp`](files/u880_with_capacitances.sp) | SPICE netlist with node capacitances and typical models |
| [`files/u880_transistors.csv`](files/u880_transistors.csv) | Table of all transistors |
| [`files/u880_gates.v`](files/u880_gates.v) | Gate-level Verilog derived from the transistors |
| [`files/u880_rtl_die_layout.zip`](files/u880_rtl_die_layout.zip) | First RTL, organised like the die |
| [`verilog/`](verilog/) | **Final Verilog**: 18 modules, testbench, block diagram |
| [`files/nmos_rules.drc`](files/nmos_rules.drc) | KLayout design rules: textbook set and limits measured on the die |
| [`files/u880_layer_network.zip`](files/u880_layer_network.zip) | Segmentation network: weights, recognition code, a sample |

Run the core with `cd verilog && make lint sim`; it needs Icarus Verilog and Verilator and prints `HELLO, 1984!`.

## Limits

Transistor sizes come from the masks. Threshold voltages, transconductance and capacitance per area are textbook values, not measurements. Shapes hidden under metal and the load implant are inferred. The masks are not ready for manufacturing. The report has the full list.

## The site

Plain HTML, CSS and JavaScript modules without a build step. To view it locally, serve this directory with any static web server.

## Credits and licence

Die photographs by [ZeptoBars](https://zeptobars.com/en/), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), cropped, aligned, recoloured and annotated here: [T34VM1](https://zeptobars.com/en/read/t34vm1-z80-angstrem-mme), [KR1858VM1](https://zeptobars.com/en/read/KR1858VM1-Z80-MME-Angstrem), [Zilog Z80A](https://zeptobars.com/en/read/Zilog-Z80-Z80A). Fonts: Noto, SIL Open Font License.

No licence has been chosen yet for the other files. Z80 and Zilog are names of their owners; this project is not affiliated with them.
