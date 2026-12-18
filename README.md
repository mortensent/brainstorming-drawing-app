<img src="assets/icon.svg" width="64" height="64" alt="">

# Linkboard (brainstorming drawing app)

An interactive diagram mockup for brainstorming how the parts of a system connect: PCB components, mechanical assemblies, or project plans.

The whole app is one self-contained file: [`app/index.html`](app/index.html). It has no build step and no dependencies.

## What it does

- **Boxes**: 15 shapes (rectangle, rounded, pill, ellipse, diamond, hexagon, parallelogram, triangle, cylinder, document, note, IC/chip, connector, gear, person) in 12 colours. You can name them, add notes and key/value properties, and resize them.
- **Nesting**: drag a box fully inside another to nest it, or use the inspector's *Inside* field. Containers can be collapsed. Connections to hidden children re-route to the collapsed box, and several of them merge into one "N links" line.
- **Connections**: solid, dashed or dotted lines, with no arrow, a one-way arrow or a two-way arrow.
- **Bus lines**: a straight backbone with boxes hanging off it on either side, like a CAN bus, power rail or timeline.
  - Draw one with the Bus line tool (`L`), then click ＋ beside it to drop a new box right next to the line.
  - Drag the line to move it, and its end grips to lengthen it. Each end can be plain, terminated, an arrow, a dot, or a **device**: a box at the end that the line runs into, such as a master controller or gateway, optionally with the terminator built in.
  - In signal view each drop's conductors tee into the matching backbone conductors.
  - Trees (T-branches) and Ys remain available by choosing Elbow or Curved for a multi-end connection.
- **Routing** ([docs/ROUTING.md](docs/ROUTING.md)):
  - Elbow routes avoid boxes and settle one lane apart. Crossings get line jumps.
  - Exit sides are chosen by trying them, and a repair pass reduces crossings.
  - Routes stay put until something they touch moves, and they are saved with the diagram.
- **Steering the routes by hand**:
  - Drag any run of a selected elbow route; dragging an end run pulls a bend into it. A hand-edited route is kept exactly, and its ends follow when boxes move.
  - Draw **routing channels**, which attract connections, and **keep-outs**, which nothing may cross.
  - Pin the side a connection leaves from or arrives at, and add pin labels at each end.
  - Curved and straight routes take bend points.
- **Tags (signal bundles)**: a connection carries a tag such as `I2C` (SCL, SDA) or `Sensor Connection` (5V, GND, RX, TX). The canvas shows the tag name, a signal count and a line weight. Hovering lists the signals. Clicking the tag fans the line out into one labelled line per signal, and the **Signals** toolbar button does this for every connection.
- **Palettes**: built-in tags for Power, Communications, Signals, Mechanical (gear mesh, couplings, bolted joints, bearings and so on), Fluid & Thermal, and Project (then, depends on, verifies, delivers, assigned to and so on). You can also add custom tags. Every tag a diagram uses is copied into the diagram, so exported files are self-contained.
- **Logic tracking** ([docs/CHECKS.md](docs/CHECKS.md)):
  - Boxes carry hidden *ports* (type, direction, voltage, address, capacity).
  - Connections attach to ports and are checked: families, voltage, two supplies, nothing driving a line, address clashes, capacity and CAN termination. Problems are flagged with ! and listed under **Checks**.
  - Boxes that can take a connection light up green while you drag it.
- **Parts library**: about 25 built-in parts with their ports already tagged, plus your own: **＋ New part** in the Parts tab makes one from scratch (shape, colour, size, ports, properties), ✎ edits it, ⧉ starts one from a built-in part, and **Save as new part** turns any box into one. Export and import the library as JSON.
- **Alignment**:
  - Dragged boxes snap level with connected boxes (green guide) and to other boxes' edges and middles (blue guide). Dragged runs snap to take out a kink or to sit one lane from their neighbour. Hold Alt to drag freely.
  - Align, distribute, row and column for a selection.
- **Routing settings**: corner radius, lane spacing, lead-out length and how strongly corners are avoided.
- **Plan**: start dates, a schedule worked out from Then, Depends on and Verifies links, a timeline with the critical path, weekly workload per person, and percent-done roll-ups on containers.
- **Export**: PNG (1–4×), PDF (A4, A3, Letter or fit), print to vector PDF, SVG, and interactive HTML. Each can include a title block and legend, in light or dark colours.
- **Project fields**: each box can have an owner, hours, a status and a due date. Containers show the hours of everything inside them, and **Summary** breaks the hours down by person and by status.
- **Legend**: click a tag to highlight its connections and dim the rest.
- **Sharing**:
  - *Share → Export view-only HTML* makes a single file anyone can open to pan, zoom, hover and expand. It cannot be edited.
  - *Share → Export editable HTML* makes a single file that opens straight into the editor with the diagram loaded.
  - The menu can also download JSON or an SVG image. *New → Open file…* re-imports JSON or either kind of exported HTML.
- **Drafts**: changes autosave to the browser's local storage. Open earlier drafts from **Drafts**.
- Undo and redo, keyboard shortcuts, dark mode, and touch support (pinch to zoom, tap-tap to connect).

### Shortcuts

| Key | Action |
| --- | --- |
| `V` / `B` / `C` / `L` | Select / place box / connect / bus line tool |
| double-click canvas | Add a box |
| double-click box, `Enter` | Rename |
| `Del` | Delete the selection (a container is deleted with its contents) |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Ctrl+D` | Duplicate |
| arrow keys | Nudge (hold `Shift` for larger steps) |
| `E` | Expand or collapse the selected connection's signals |
| `F` | Fit to screen |
| `Esc` | Clear the selection and return to the select tool |

## Running it

```bash
./serve.sh          # serves app/ on your tailnet at http://<machine>.<tailnet>.ts.net:4200
./serve.sh off      # stops serving
./serve.sh status   # shows whether it is running
```

You can also open `app/index.html` directly in a browser.

## Embedding and storage

The feature brainstorm and roadmap is in [docs/BRAINSTORM.md](docs/BRAINSTORM.md).

See [docs/INTEGRATION.md](docs/INTEGRATION.md) for the storage adapter (local storage now, REST or Postgres later), the suggested database schema, and the `postMessage` embedding API.

## Side quest (presentations mock-up)

`app/sidequest/` is a non-linear presentation app built around Linkboard-style diagrams. It is served at `/sidequest/`, and Linkboard links to it from **New → Side quest**. See [docs/SIDEQUEST.md](docs/SIDEQUEST.md).

**Switching apps.** Click the logo at the top left of either app to switch between them. The list lives in `app/apps.json`, so a new app in the series needs one entry there.

**Presentations.** A gallery of seven example talks (design review, teaching, business review, data story, onboarding, pitch, update) and your own presentations. Examples never change: the first edit makes your own copy, and any presentation can be duplicated to experiment safely.

**Building a talk.** Side quests are stubs (extra slides, back to the next one) or detail paths (the in-depth version of the next slides, taken instead of them). Click, double-click or right-click anything to edit it; choosing a transition previews it. Slides take pictures (with background removal), interactive charts (hover to read values, drag to zoom; the audience window follows) and diagrams drawn in Linkboard, which stay linked so every save in Linkboard updates the slide.

**Data viewers.** Slides that hold more than the screen and are browsed while presenting: **Signals** (bytes or a logic-analyser capture decoded as I2C, UART or SPI, with pan, zoom, search and waypoints), **Messages** (saved protobuf data decoded against its `.proto`, searchable), and **Document** (PDFs on the slide, or the Releases viewer page for a STEP model or Altium release). Stubs from a questions hub return to the hub.

**Timing.** Every slide has a time (typed, rehearsed, or guessed), so the main path and each side quest show what they cost. Rehearse to time each slide; set a time for the talk and the presenter view says when you will finish and which side quests still fit. Export a handout of the talk as given: the route on the map, the slides in order, and the side quests not taken as an appendix.

**Wire it yourself.** A diagram slide can be presented without its connections: drag from box to box to wire it, then Check marks each wire and counts what is missing.

**Fast travel.** While presenting, G (or a pinch) shrinks the slide into its card on the map; choose any scene and the camera dives into it. Stepping onto or off a side quest rises briefly to the map, lights up the quest's region and names it (deck setting: off, side quests, or every step). The map has a backdrop drawn from the deck (islands, old map, nebula, circuit board, watercolour, silk, or quieter contours, blueprint and plain, or your own image) with named side-quest regions and soft edges.

**Both apps:**

- **Copy and paste.** Ctrl+C, Ctrl+X and Ctrl+V go through the system clipboard, so boxes copied in Linkboard paste into a Side quest scene and the reverse. Right-click or long-press for the same commands.
- **Tablets.** Pinch to zoom. Long-press opens the right-click menu.
- **Pens.** The barrel button is a right-click, and the eraser end deletes what it touches. A resting palm is ignored while the pen is in use.
