# Linkboard: feature brainstorm

This is a working list to decide scope before the full build. ✅ marks features the mockup (`app/index.html`) already prototypes.

---

## Design direction after the reliability review

Signal tracing and interactive reveals are now in the mock-up. Recovery copies are local backups and do not establish revision history.

- **Signal tracing.** ✅ Choose a conductor, follow its drops and connector pins through nested boxes, and preview unresolved routes. Linkboard uses node-local pin IDs and stable signal IDs.
- **Revision comparisons.** ✅ Named local revisions, comparison by stable IDs, separate layout changes, signal and check deltas, and editable Side quest change reviews. See the Revisions section in the README.
- **Evidence.** Keep source files and test records with the engineering work. A summary slide should communicate the conclusion and the relevant figure.
- **Progressive explanation.** ✅ Try the interactive CAN diagram on slide 3 of How a CAN bus works. The speaker can select any transmitter, illuminate the active bus and reveal the receivers in response to a question, then reset in place. Use existing linked slides for a planned sequence. Consider adding in-slide steps only when live, out-of-order exploration adds value.
- **Engineering budgets.** Try one optional property such as current. Enter a value with units directly on a selected part, inherit saved part defaults and paste a column of values to update a group. Show a subtotal and the count of missing values. Keep unknowns distinct from zero. Leave the drawing unchanged until a budget overlay is enabled.
- **Time machine.** Defer until the revision system can export a sequence of changes. Avoid manual event entry.

## 1. Connection routing and pathing (the core problem)

> **Update.** The router now follows the module drawing generator's rules: costs instead of walls, exit sides chosen by trial, stable routes, hand edits kept exactly, and a crossing repair pass. Buses with T- and Y-junctions, routing channels and keep-outs are built. See [ROUTING.md](ROUTING.md).


Routing makes or breaks this kind of tool. A diagram with 15 boxes is easy. One with 80 boxes, nested three deep, with bundles that fan out into individual signals, is where most tools turn to spaghetti.

### What the mockup does now

| | Feature | Notes |
|---|---|---|
| ✅ | **Three route styles**: elbow (orthogonal), curved, straight | Set for the whole diagram, with an override per connection |
| ✅ | **Obstacle-avoiding elbow routes** | A* search over a sparse grid built from box edges plus a margin. Turns cost extra, so routes stay simple. Containers that hold either end don't count as obstacles. |
| ✅ | **Ports spread along each side** | Several connections leaving one side fan out instead of stacking. They're sorted by where the far end is, which cuts crossings. A bundle that is fanned out into signals reserves width for all its lines. |
| ✅ | **Ports follow the outline** | On ellipses, diamonds, gears and cylinders the attach point sits on the shape's edge, not its bounding box. |
| ✅ | **Pinned sides** | "Leaves from" and "Arrives at" can be Auto, Top, Right, Bottom or Left. |
| ✅ | **Bend points** | Select a line and drag its ＋ handle. Each bend point is a fixed point the route passes through. Double-click a bend point to remove it. Bend points move with their boxes. |
| ✅ | **Nudging** | Collinear overlapping segments from different connections are spread into parallel lanes. |
| ✅ | **Line jumps** | A small arc where a horizontal run crosses an earlier vertical one, as in classic schematics. |
| ✅ | **Rounded corners** on elbow routes | |
| ✅ | **Signal fan-out works on any route** | The bundle path is offset into one parallel line per signal, including around corners. |
| ✅ | **Labels at each end** | Pin or port names, such as `J1 · PA9` and `U3 · pin 4`. |
| ✅ | **Focus** | Selecting a box fades every connection it isn't part of. |

### What to add for the real thing

**Routing quality**
- ✅ **Stable re-routing.** Moving one box should only re-route its own connections. The mockup recomputes every route on every frame, so distant lines can jump around. That's the most noticeable gap.
- **A production router.** `libavoid` (from the Adaptagrams project, used by Inkscape and Dunnart) is the standard answer: orthogonal routing with ports, nudging, crossing minimisation and incremental updates. It has a WebAssembly port (`libavoid-js`). The other option is to keep the custom A* router and harden it. It's about 300 lines today and fast enough (about 5 ms for the PCB example).
- **Run routing in a Web Worker** for big diagrams, so dragging stays smooth.
- ✅ **Label collision avoidance.** Tags and signal labels can still land on boxes or on each other. Score a few candidate positions along each route and pick the clearest one.
- ✅ **Better ordering inside lanes.** Order parallel lanes so bundles don't cross each other inside a shared corridor.

**Bundles that split and merge** (the biggest functional gap for electronics)
- ✅ **Bus or trunk lines.** One I2C trunk from the MCU with taps to the IMU, the SHT40 and an EEPROM. That's one tag with several endpoints, drawn as a trunk with branches and junction dots. Today it takes several separate connections.
- ✅ **Breakouts.** A bundle such as Sensor Connection (5V, GND, RX, TX) arrives at a connector and splits: 5V and GND go to the power rail, RX and TX go to the UART. You'd draw it as one fat line into a breakout point, then thin lines out.
- ✅ **Signal-level edits inside a bundle.** For example, "this sensor only uses SDA and SCL, not INT".

**Manual control**
- ✅ Drag a whole elbow segment sideways, rather than adding a point.
- ✅ A hand-tuned path is kept exactly (no separate lock needed). It can be reset to automatic.
- "Straighten" or "tidy" for one connection or for a selection.
- Snap bend points to other routes' lanes to build neat parallel runs.

**Route styling**
- Arrow styles: open, filled, diamond (composition), circle (sensor) and bar (stop or limit).
- Line weight set per tag, or scaled automatically with signal count (the mockup does the latter).
- Curved ends on elbow routes (a hybrid style).
- Route colour by voltage domain or by signal class.

---

## 2. Richer connections (the data model)

- ✅ **Pin mapping per end.** Each signal in a bundle records the pin at each end, e.g. `SCL: PB6 → pin 3`. Shown when the bundle is fanned out, and exportable.
- ✅ **Nets.** A signal keeps its identity across several bundles. `3V3` is one net even when it appears in five connections, so you can highlight everything on it.
- ✅ **Direction per signal.** In, out or bidirectional. TX and RX swap automatically between the two ends.
- ✅ **Physical properties of a connection**: cable type, length, gauge, connector part numbers, shielding.
- ✅ **Protocol parameters**: I2C address and speed, UART baud rate, CAN bitrate, gear ratio, bolt torque. These are typed fields on the tag.
- **Validation rules**:
  - ✅ voltage domain mismatches (3V3 logic into a 5V input)
  - ✅ I2C address clashes on one bus
  - ✅ unconnected required signals
  - a gear ratio chain that doesn't multiply out
- ✅ **Tag inheritance.** "Sensor Connection" can extend UART with power. Changing UART updates both.

---

## 3. Layout

- ✅ **Auto-layout**: layered hierarchical layout (left to right or top to bottom), nested containers laid out recursively. Run it on the whole diagram or on one container.
- ✅ **Smart guides and snapping** to the edges and centres of nearby boxes, plus equal-spacing hints.
- ✅ **Align and distribute** for a selection.
- ✅ **Containers that resize automatically** to fit their contents, with a toggle option.
- ✅ **Drill-down.** Open a container as its own canvas with boundary external boxes and a breadcrumb bar.
- ✅ **Views of one model.** Electrical, mechanical and project perspective filters on the same boxes.
- ✅ **Layers and filters**: hide all power, show only Communications/Mechanical/Project, or isolate one subsystem.
- ✅ **Minimap, search and jump-to** (`M` for minimap, `Ctrl+K` to search boxes, nets, signals, tags and review items).
- ✅ **Swimlanes** for project plans, with one lane per person.
- ✅ **Traceability**: requirement → design block → test → result (in Summary → Traceability).
- ✅ **Roll-ups**: container progress from its children's status and hours.

---

## 4. Boxes and components

- **Component library**: reusable parts with a pinout, an image, a datasheet link and default properties. Dropping an "ESP32-S3" brings its pins with it.
- ✅ **Visible ports.** Interactive pins drawn on the box edge (when *Show port names on boxes* is enabled), so connections attach to a specific pin.
- ✅ **Icons and health/risk badges** on boxes (`n.icon`, `n.risk`).
- ✅ **Rich notes** in Markdown, with links and bullet lists.

---

## 5. Project management on the same data

- **Timeline or Gantt view** generated from the boxes that have dates and dependencies (the "Then" and "Depends on" tags).
- **Critical path** highlighting.
- **Resource loading**: hours per person per week, with over-allocation warnings.
- **Traceability**: requirement → design block → test → result. This is already possible with tags; it needs a dedicated view.
- **Roll-ups**: container progress from its children's status and hours. The mockup sums hours (✅); it should also sum progress.

---

## 6. Collaboration and sharing

| | Feature |
|---|---|
| ✅ | Standalone view-only HTML |
| ✅ | Standalone editable HTML |
| ✅ | JSON and SVG export |

- ✅ **Real-time multi-tab collaborative sync** with LWW merge and live presence cursors (over `BroadcastChannel`, ready for WebSocket bridge).
- ✅ **Comments** pinned to boxes and connections, with threaded replies and resolve.
- ✅ **Version history** with named snapshots and a **visual diff** that highlights what changed between two versions.
- ✅ **Share links** with roles (viewer, commenter, editor), backed by the shared server API (SQLite today; Postgres migration on the roadmap).
- ✅ **Presentation mode**: Side quest with in-slide progressive builds, video slides, and radial key-point menu.

---

## 7. Import and export

- PNG, PDF and print layouts with a title block.
- ✅ A **BOM** as CSV, built from component properties.
- ✅ **Netlist or pin-map export** (CSV and JSON), built from nets and pin mappings.
- ✅ **KiCad netlist import** (`.net` S-expression format), to bootstrap a block diagram from an existing schematic.
- ✅ **Import from Mermaid** flowcharts (`graph LR/TD`, `flowchart`, `subgraph`).
- **Roadmap — Database & Infrastructure:**
  - Switch [server/storage_server.py](../server/storage_server.py) from the default SQLite backend to a real **PostgreSQL** database (`psycopg` + [server/schema.sql](../server/schema.sql)) and add automated Postgres integration tests once a Postgres instance is provisioned.

---

## 7b. From an Altium release ✅

- ✅ **Board overview from a release.** Read the IPC-2581 output and BOM from the release ZIP, or a netlist. Fold support parts into their chips, show values such as an eFuse's operating range on the box, use rail flags instead of lines back to the regulator, and keep the layout when a newer release is imported. See [ALTIUM.md](ALTIUM.md).
- Next: pin names from IPC-2581 packages that lack them (from the schematic library); current-limit and soft-start values from a small table of part formulas; a change view between two releases on the overview itself.

## 8. Suggested architecture for the full build

| Concern | Suggestion | Why |
|---|---|---|
| App shell | TypeScript + React (or Svelte) | Panels, menus and inspectors are ordinary UI |
| Canvas | Keep a **custom SVG renderer** (as in the mockup), or use React Flow (`@xyflow/react`) | React Flow gives nodes, handles, a minimap and subflows. Routing and bundle fan-out stay custom either way. The custom renderer gives full control over the bundle visuals. |
| Routing | Harden the A* router now, and evaluate `libavoid-js` | Incremental, stable routing is the key requirement |
| Auto-layout | `elkjs` | Best open layered layout, and it handles nesting |
| State | One document model with operations and undo, synced through Yjs | Gives collaboration and offline support |
| Storage | Postgres: `drafts` (jsonb), `snapshots`, `comments`, `tags_library` | See `docs/INTEGRATION.md` |
| Export | Server-side rendering for PDF and PNG; the client keeps the standalone HTML export | |

---

## 9. A possible phasing

1. **MVP**:
   - everything in the mockup
   - stable incremental routing
   - smart guides
   - drill-down into containers
   - bus and trunk lines with taps
   - Postgres drafts
   - comments
2. **v1**:
   - pin mapping
   - nets
   - validation rules
   - component library with visible ports
   - ELK auto-layout
   - Yjs real-time collaboration
   - version history
3. **Later**:
   - Gantt and resource views
   - KiCad import
   - BOM and netlist export
   - presentation mode
   - visual diff

---

## 10. Open questions

1. **Bus and trunk modelling.** Is a bus a special kind of connection with several endpoints, or a small "bus" node that connections attach to? The node approach is simpler to build; the connection approach looks cleaner.
2. **Pin-level detail.** Do connections attach to box sides (as now), or to specific pins on a component? Pins enable netlists and validation, but add friction when brainstorming.
3. **Diagram size.** What's the largest diagram you'd expect: 50 boxes or 500? That decides between the custom router and libavoid, and whether a Web Worker is needed from day one.
4. **One model or several views?** Should the electrical, mechanical and project perspectives live in one diagram, or in linked diagrams?
5. **Host platform constraints.** What framework is it built in? What does authentication look like? Does it need multi-tenant access rules in Postgres?
6. **Offline use.** Should the standalone editable HTML be able to sync back to the database later, or stay a one-way export?

## Backlog for interactive architecture reviews

- ✅ **Exploded architecture view.** Expand a nested box into a temporary spread of its contents while keeping external connections attached. Collapse back to the original layout after the explanation.
- ✅ **Follow the event.** Step through or play a sequence of events across hardware and firmware. For example, follow a button press through an interrupt, CAN transmission, remote output and motor start. Highlight the active component and connection at each step.
- ✅ **Automatic presentation generation.** Select a subsystem container (or whole diagram / event walkthrough) to generate a progressive, morphing Side quest deck.


## 11. Hardware & firmware review extensions (M6+)

- ✅ **Before / After image wipe slider** (Side quest `wipe` template with audience window mirroring & offline export).
- ✅ **MCU firmware resource consumption** (Flash partition map: Bootloader, Slot 0, Slot 1, NVS, Free + RAM + GNU `.map` / Zephyr `rom_report.json` / `bloaty` CSV parser + build-to-build module growth diff, in both Linkboard & Side quest).
- ✅ **Live CAN telemetry: CANable USB (`WebSerial` slcan) + MQTT-over-WebSocket → Protobuf** decoder in Side quest.
- ✅ **Connector pinout & cable harness sheet** in Linkboard (`Summary → Harness & Pinouts`, printable HTML export, and `importCableHarnessJSON()`).
- **Next on the roadmap:**
  - Direct **Design Suite Cable Builder** connector/preset/harness live integration (once its JSON/API schema is connected).
  - Switch [server/storage_server.py](../server/storage_server.py) to a live **PostgreSQL** instance (`psycopg` + [server/schema.sql](../server/schema.sql)) and add Postgres integration tests.

## 12. Floorplans for houses and workshops

**[Floorplan editor](../app/floorplan/index.html).** Draw a layout to scale and check whether furniture, workbenches and equipment fit while keeping walkways clear and essential connections accessible.

- **Room dimensions.** Draw walls, doors and windows. Enter exact lengths and measure distances between objects and walls.
- **Furniture and workbenches.** Set each item's footprint, position and rotation. Lock fixed items while trying different layouts.
- **Walkways and working space.** Mark routes and set the clear width each needs. Highlight where an item blocks a walkway, a door swing or the space needed to use a bench.
- **Connection points.** Mark 240 V and 110 V outlets, network ports, compressed air, water and custom services. Record each point's distance from a reference corner and height above the floor. Keep these points fixed when furniture moves.
- **Service access.** Show or hide each service type. Select a bench or machine to see the distance to matching connection points and whether furniture obstructs access.

**Example to test.** Move a workbench to the opposite wall. Check the narrowest remaining walkway, whether the door still opens and how far the bench is from 240 V power, networking and compressed air.


### Whole-floor editing

Choose **Whole floor** for a five-room example or **Blank floor** to start from one rectangle. Click a room, then choose **Split ↔** or **Split ↕** and click where the partition should go. Select a shared wall to drag it, set its position in millimetres, add and size doorways, or merge adjoining rooms. Select a door or doorway and choose **Flip swing** to open it on the opposite side of the wall, or **Swap hinges** to change the hinged end. Both keep the opening in place. Drag the doorway gap or swing to move it along the wall. To move it to another shared wall, select the doorway, choose **Move to wall** and click the destination. Merging can create an L-shaped room. Each example saves separately in this browser.

Room areas use wall centrelines. Aligned wall sections move together. Items are assigned by their centre point and nearest connections are filtered to that room. The exterior is rectangular. A freestanding Wall item is an obstacle, while Split creates a room boundary.

### Double doors

Choose **Infrastructure → Double doors** in the catalogue or select a shared wall and choose **Add double doors**. The default opening is 1,800 mm wide. Both leaves swing to the same side and each uses half the opening width. **Flip swing** reverses both together. **Make double** and **Make single** preserve the opening width and position. Set the total width in the inspector to change both leaves. Clearance checks follow each arc separately.

### Sliding and garage doors

Choose **Infrastructure → Sliding door** or **Garage door**, select a shared wall to add one, or use **Door type** to convert an existing opening. Drag the threshold to reposition it.

- **Sliding door** starts at 1,000 mm wide. The dashed panel shows where the door slides. Use **Reverse slide** to change direction and **Flip wall side** to mount it on the other side. The plan checks for furniture along the travel path and space beside a shared-wall opening.
- **Garage door** starts at 2,500 mm wide with 2,100 mm of overhead travel. Change travel independently of the opening width and use **Flip tracks** to reverse the overhead projection. Floor obstruction checks cover the 150 mm threshold strip. Check ceiling height, overhead services and track clearance separately.

### Rotating parts

Press **Space** with an unlocked part selected, while dragging it, or while placing a catalogue part to turn it 90° clockwise. Drag the circular handle to rotate a selected part. The handle snaps within 2° of each 45° increment. Enter a value in **Angle (°)** for precise placement without snapping. One Undo reverses a complete drag. Point services and shared room boundaries have no rotation handle.
