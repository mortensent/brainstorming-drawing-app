# Ports, checks and the parts library

The rules follow the module drawing generator's wiring rules (`apps/module/src/wiring.js`, `mayJoin`). They are generalised from pins to any tagged connection.

## Ports: the hidden tags on a box

A box can carry **ports**. They don't show on the canvas unless you turn on *Show port names on boxes*; they appear in the box's details, its tooltip and the checks. A port has:

| Field | Meaning |
|---|---|
| name | e.g. `I2C0`, `3V3`, `Shaft` |
| type | any tag: a built-in one (`com-i2c`, `pwr-5v`, `mec-coupling`…) or a custom one (`custom:<name>`) |
| direction | in, out, both, or passive |
| voltage | power ports only: one value (`5`) or a range (`4.5-5.5`). If blank, the type's default is used. |
| address | for addressed buses (I2C, CAN, RS-485, 1-Wire) |
| max | how many connections it takes. Point-to-point types default to 1 (UART, USB, Ethernet, SWD, JTAG, RF, Sensor Connection, encoder, shaft couplings). |
| required | it must be connected |

A connection records which port it uses at each end (`fromPort`, `toPort`, `taps[].port`).

## Connecting

- **With a tag chosen**, each end uses the best port of that type: the exact type first, then the same family, free ports before full ones.
- **With no tag chosen**, the ports decide:
  - one type in common: it's used straight away
  - several: you get a *Connect as…* choice
  - none: the connection is still drawn, and Checks says why
- **While dragging a connection**, boxes that could take it are outlined green and boxes that can't are outlined red. Boxes without ports are not marked.
- **Bus lines**: a new box added with ＋ gets a port of the bus's type automatically.

## The checks

These run on every change. A ! flag appears on the problem box or connection, and the **Checks** button in the toolbar shows the count.

| Rule | Severity |
|---|---|
| Two types from different families on one connection (I2C onto SPI, power onto data) | error |
| Two kinds within one family (USB 2.0 onto USB-C, UART onto Sensor Connection) | warning |
| A box has ports, but none fits the connection's type | error |
| A box has a fitting port but the connection isn't attached to it | warning |
| A supply outside the voltage a load accepts (12 V into a 4.5–5.5 V input) | error |
| A power tag whose voltage is outside what a load accepts (a 3V3 Rail into a 5 V-only input) | error |
| A **DC Supply · any voltage** tag (24 V, 36 V, 48 V…) feeding a load outside that voltage | error |
| Two supplies at different voltages joined | error (a short) |
| Two supplies at the same voltage joined | warning |
| Loads on a rail with no supply | warning |
| Two or more outputs driving one signal | warning |
| Only inputs on a signal | warning |
| A port with more connections than it takes | error |
| The same address twice on one bus | error |
| A CAN bus line that isn't terminated at both ends (an end counts if it is Terminated, or is a Device with the terminator built in) | warning |
| A required port left unconnected | warning |
| A task planned to finish after its due date | warning |
| Two boxes with ports joined, with no type they share | error |
| Two outputs on one net, from separate connections (TX wired to TX) | warning |
| A net where every end only listens | warning |
| Two rails joined: 5V to 3V3, or a rail to GND | error (a short) |
| One net given two different names | warning |
| A signal that reaches a breakout and goes no further | warning |

**Accepting a warning.** A warning can be accepted on the connection or box it belongs to, much like the `accepts` override on a net in the module tool. It then stops counting but stays listed, under Accepted. Errors cannot be accepted.

**Boxes without ports are never at fault**, like a pin with no function in the module tool. So a diagram can start as a loose sketch and gain checks box by box.

**Families.** These built-in types share a family:
- `dc`: 5V Power, 3V3 Rail, 12V Supply, System Rail, Battery, PoE
- `usb`: USB 2.0, USB-C
- `serial`: UART, Sensor Connection

Every other type is its own family. Project links (Then, Depends on…) are never checked.

## Nets, directions and breakouts

These checks work signal by signal, not port by port. They apply to electrical tags: Power, Communications, Signals and custom tags. Mechanical, fluid and project tags are never checked.

**A net** is every conductor joined to every other:
- at a connector, by the same pin ID (Trace signal)
- at a box port, by the same port and the same signal name
- at a breakout, by the same signal name

Rails and ground are global, like net labels on a schematic: every conductor called 5V, `+5V`, 3V3, GND, VBUS, VSYS, VBAT, VCC, VDD or VIN is one net. Signal names are compared loosely, so `+5V` is 5V, `+3.3V` is 3V3, and `0V` is GND. A net can be given a name (click a signal's name to highlight its net, then double-click to name it). Conductors with the same name are one net wherever they are. A typed name wins over the automatic rail name, so a 5V branch named `5V_SENSOR` is its own net.

**Direction.** Each signal of a tag is *out*, *in*, *both*, *power* or *ground*, seen from the connection's first end:
- *out*: the first end drives it and the other ends listen
- *in*: the other ends drive it

Built-in tags have their directions set: UART TX out, RX in; SPI SCK, MOSI and CS out, MISO in; I2C SCL out, SDA both. Change one with right-click on a lane → **Direction**, or in the tag's signal list. An end where the signal passes through (a breakout, or a connector pin joined to another conductor) neither drives nor listens.

**Swapped names.** TX and RX, TXD and RXD, TX± and RX±, SDO and SDI, DOUT and DIN, and RTS and CTS swap between the ends of a connection. A UART lane called TX is the first box's TX and the other box's RX. A breakout is passive, so names do not swap there: conductors pass through it under the bundle's own names.

**Two outputs on one net** is reported only when the drivers are on separate connections. Several boxes driving one lane of a single bus connection (MISO on an SPI bus with two chips) is how a shared bus works.

**Signals carried.** A connection can leave signals of its tag out: all of it, or one box on a bus. Right-click it → **Signals carried**, or **Signals at one box**. Signals left out are not drawn, traced or checked, and they are struck through in the tooltip.

## Signals and rails on boxes (flags)

A signal from the **Signals** tab is one wire shared by every box that has it, shown as a flag on each box. A rail is the same thing for a supply: filled where the box makes it, outlined where the box runs from it.

| Check | Severity | Meaning |
|---|---|---|
| Only on one box | warning | A signal (or rail) with nobody at the other end. |
| Driven by two boxes | warning | Two outputs on one wire. For a rail: two boxes make it. Check they are meant to share it. |
| Nothing drives it | warning | Every box listens (for a rail: every box runs from it, and nothing makes it). |
| GPIO port over its limit | error | The signal took a port that is already full. Rails don't use ports. |

## The parts library

A part is a box saved for reuse: its name, shape, colour, size, properties, notes and ports.

- **Built-in parts** (about 25) cover electronics, power, networks, mechanical and project templates.
- **Your own parts**:
  - **＋ New part** in the Parts tab makes one from scratch, right there in the left pane. Give it a name and category, pick a shape, colour and size, and add ports (name, type, direction, voltage or bus address, required) and properties (part number, rating…) and notes. A live preview shows the box with its ports. **Save to library**, or **Save and place** to drop it straight onto the canvas. Ctrl+Enter saves, Esc cancels.
  - **✎** beside one of your parts edits it the same way. If boxes in the open drawing came from it, they can be updated too: ports keep their identities, so connections stay attached.
  - **⧉** beside a built-in part starts a new part of your own from it; the built-in part is unchanged.
  - Or choose **Save as new part** on any box on the canvas, or **Update part from this box** for one you made.
- **Placing a part**: open the **Parts** tab in the left panel, click a part, then click the canvas. Bus-line ＋ also uses the selected part.
- **Where it's stored**: in this browser (`linkboard.parts`). Use **Export library** and **Import…** to move it between machines. A placed box keeps its own copy of the ports, so a diagram stays self-contained.
- **Later**: the library is meant to move to the platform's database, and could be shared with the design suite. See [INTEGRATION.md](INTEGRATION.md).

## DC supply at any voltage

Power has a **DC Supply · any voltage** tag for rails without a fixed tag of their own. Picking it asks for the voltage: 5, 12, 24, 36, 48, 60 or 72 V, or any other value or range (`400`, `20-28`). Each voltage becomes its own tag in the diagram, named for it ("48V DC"), with signals `+48V` and `GND`.

- **The voltage is the rail's.** Every load on a connection with that tag is checked against it.
- **Changing it.** The tag's *Voltage* field changes it; a tag still carrying its automatic name is renamed to match.
- **Other power tags.** The same field overrides their default voltage.
- **Ports.** A port can have the type *DC Supply · any voltage* and its own voltage or range. Connecting two such ports without a tag picks the supply's voltage.
- **Library parts that use it:** 48V battery pack, 48V → 12V DC-DC and 24V DIN-rail supply.

## I²C addresses

Enter decimal or hexadecimal with a `0x` prefix. The addresses `72`, `0x48` and `0x048` identify the same device on a bus. Values up to 127 default to seven bits. Higher values through 1023 default to ten bits. Use `10:72` to specify a ten-bit address with a low numeric value, or `7:72` to require seven bits. Invalid addresses are errors.
