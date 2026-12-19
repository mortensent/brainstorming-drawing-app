# Board overview from an Altium release

Linkboard turns an Altium release into a high-level block diagram of the board. Chips, connectors and regulators become boxes. Parts that only support a chip are folded into it. Rails become flags instead of lines back to the regulator.

Open it with **New → From an Altium release…**, or try **New → Board overview example**.

## What it reads

| Input | Used for |
|---|---|
| Release ZIP with IPC-2581 (`.cvg`, `.xml`, `.ipc`) | Parts, part data and nets. When there are several assemblies, choose the board in the dialog. Only the BOM in that board's assembly folder is used. |
| BOM spreadsheet (`.xlsx`) or BOM CSV | Description, comment, manufacturer part number. Parts marked *Not Fitted* are left out. |
| Protel netlist (`.NET`) | Parts and nets, without pin names. |
| WireList netlist (`.NET`) | Parts and nets, with pin names and pin types. Pin types decide who drives a signal. |
| Pin list CSV (Designator, Pin, Pin Name, Net) | Parts and nets. |

Everything is read in the browser. Nothing is uploaded.

## Folding rules

The rules run in this order. The import dialog shows how many parts each one folded.

1. **Test points, fiducials and mounting holes** are hidden.
2. **Dividers.** A net with one chip pin has a resistor path to a rail and another to ground. The divider is folded into the chip, and its threshold is worked out:
   - **UVLO / OVLO / EN pins**: the threshold is `Vref × (Rup + Rdown) / Rdown`. When a box has both, it shows *Runs at UVLO–OVLO*. `Vref` comes from the part number for known parts (TPS2660, TPS1663, LTC4365, LM5069). Otherwise 1.2 V is assumed and the box says so. Right-click the box → **Threshold reference…** to change it.
   - **FB / ADJ pins**: the box shows the output voltage of the rail the divider comes from.
   - **Any other pin**: the box shows *Measures 24V_P ÷ 11*.
   - **eFuse with unnamed dividers**: the lower threshold is taken as UVLO and the higher as OVLO.
3. **LEDs** and their series resistor go to the chip that drives them. A power LED goes to the box that makes its rail.
4. **Crystals and oscillators**, with their load caps, go to their chip, which shows the frequency.
5. **Terminations.** A resistor across a pair that reaches the same boxes, or two resistors to a middle net (split termination), goes to the connector, which shows *Terminated*.
6. **Pull-ups, pull-downs and straps.** A resistor from a rail or ground to a chip pin. ILIM, ISET and RT straps show as *Current limit* or *Frequency*.
7. **Series parts.**
   - **Joining nets.** Ferrite beads, inductors, fuses, diodes, 0 Ω links and series resistors join the nets on either side.
   - **Rails.** Rails join rails, so 3V3A after its bead is part of 3V3.
   - **Signals.** A signal joins a signal only when the two sides reach different boxes, so a resistor across a pair never shorts it.
   - **Power inductors.** A buck's inductor joins its switch node to the output rail, which is how the importer knows which rail the buck makes.
8. **Caps.**
   - On a rail: decoupling.
   - With a series resistor: an RC filter, whose corner frequency is shown.
   - On a dVdt or SS pin: soft start.
   - Anything else: a filter cap.
9. **ESD and TVS diodes** go to the connector on the net they protect, which shows *Protected*.
10. **Anything left** goes to the box it shares the most nets with.

## Rails, flags and lines

- **Rails.** A rail is a net named like a supply (`3V3`, `+5V`, `24V_P`, `VDD_IO`, `VBAT`…) or one that two chips' power pins share. Ground nets are not drawn.
- **Who makes a rail**, checked in this order:
  1. A chip pin named OUT, VOUT, SW or LX, or an output pin type.
  2. A regulator or eFuse that also sits on a higher-voltage rail. For two rails at the same voltage, the one with a suffix such as `_P`, `_PROT` or `_SW` is the output.
  3. A connector or battery.
- **Lines** run from a rail's maker to the regulators and eFuses that convert it: the power chain along the top. Every other box on the rail gets an outlined flag, and the maker gets a filled one.
- **Signals** that reach four or more boxes are flags (change the number in the dialog). So are reset, enable, sync, power-good and fault lines that reach three. The rest are lines, one per group of boxes. A bus that reaches three boxes is one line that branches. Each line is named from its nets (`I2C1`, `CAN`, `SWD`) and carries the interface's tag when the net names match one.
- **Changing your mind.** Right-click a line → **Show as flags**, or a flag → **Draw as lines instead**. The choice is saved with the drawing.

## Updating to a newer release

Right-click empty canvas → **Release → Import a newer release…**, then **Update this drawing**.

- **Boxes** keep their position, size, colour and any name you gave them.
- **New boxes** are laid out.
- **Removed boxes.** Boxes whose part is no longer on the board are removed and listed.
- **Your additions.** Lines and flags you added by hand are kept.

## Layout

- **Top row:** the power chain, in order from the input connector.
- **Middle:** the busiest chip (the MCU) sits in the middle of the band below. The chips it talks to are in columns on either side, and connectors are on the outside. Boxes on a shared bus are kept on the same side.
- **Bottom row:** boxes that no line reaches.
