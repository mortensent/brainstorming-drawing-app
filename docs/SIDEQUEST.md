# Side quest: non-linear presentations (mock-up)

Codename **Side quest**. These are presentations made of scenes on a map. There is a main path, the **trunk**, and optional **side quests** that branch off for detail and rejoin the trunk further on. You can answer a question in depth and then carry on without backtracking.

- **Where it is:** [`app/sidequest/index.html`](../app/sidequest/index.html), a single self-contained file.
- **Served at:** `http://<machine>.<tailnet>.ts.net:4200/sidequest/`
- **Switching apps:** click the logo at the top left of either app and choose from the list. The list comes from [`app/apps.json`](../app/apps.json): adding an app to this series means adding one entry there (name, line of description, path, icon, colour), and it appears in every app's switcher. Work is saved before switching; Ctrl-click opens an app in a new tab. Exported files have no switcher, since they stand alone.

## Presentations and examples

**Presentations** in the top bar opens the gallery.

- **Examples.** Ready-made talks, each showing different features:
  - *Motor drive unit: design review*: a test replayed up to its trip, a command against its deadline, a formula with sliders, a trade study, a parts list in 3D, and requirements that check themselves.
  - *Sensor Node — Design Review*: morphing diagrams, a detail path, stubs, a live plot.
  - *How a CAN bus works*: a teaching talk with a beginner route and an expert detail path.
  - *Q3 business review*: plots on the main path, breakdowns as stubs, the full plan as a detail path.
  - *Field trial results*: a data story, with a scatter plot and the method in brief or in depth.
  - *Welcome to the team*: onboarding led by the room through a questions hub.
  - *Product pitch* and *Project update*: short talks with the detail in stubs.
- **Examples never change.** They are built from code each time they open, not saved. Open one to look around or present it. The first edit (or **Make a copy to edit**, in the gallery or the gold **Example** chip by the title) turns it into your own copy, "… (copy)", and the example stays as it was. Undo after that first edit stays in your copy.
- **Your presentations.** Each is saved on its own in this browser and listed with a thumbnail and when it was last edited: **Open**, **Duplicate** (for trying something without risking the original; copies are numbered "(copy 2)", "(copy 3)"…) and **Delete** (click twice). **＋ Blank presentation** starts an empty one; **Open a file…** brings in an exported presentation (HTML) or deck data (JSON). The presentation you had open comes back when you reload.
- **Older saves.** A presentation saved before the gallery existed becomes the first entry in **Your presentations**.
- Browser storage holds about 5 MB in total, pictures included. The app says when a save fails; deleting presentations you no longer need frees room.

## Model

- **Scenes.** A scene has a template, content, a position on the map, and a *key point* flag.
- **Links.** Each scene has one **Continue** (`next`) and any number of **detours** (side quests). A detour has a label and can name an *anchor box* on the current slide.
- **Trunk.** The chain from the start scene along Continue.
- **Side quest.** A chain reached through a detour. Its last scene continues to a trunk scene. There are two kinds:
  - **Stub**: extra slides (graphs, data, the detail behind a point) that come back to the very next slide. If time is short you never take it and nobody misses it. Its last scene's Continue follows the main path by itself, so adding, moving or deleting scenes after the branch point keeps it attached. A stub off the last scene simply ends the talk.
  - **Detail path**: the in-depth version of the next few slides. Taking it skips them and rejoins further on, so you pick the brief way or the detailed way, never both. You choose where it rejoins; the slides it replaces are listed ("instead of 4, 5").
  - Either kind can start from **the whole slide** (a numbered tab at the edge) or from **one box** (that box glows and the transition zooms out of it).
  - Older decks are sorted automatically: a side quest that came back to the next slide is a stub, one that came back further on is a detail path.
- **Checks.** The map and inspector warn when a side quest:
  - never rejoins the trunk
  - rejoins *before* its branch point (backtracking)
  - returns to the scene it left from (that scene is shown twice)

## Map view (authoring)

- **Layout.** Scene cards are live thumbnails. The trunk is a solid line. A stub is a coloured dashed lane starting under its branch point; a detail path is a solid coloured lane laid under the slides it replaces. Each region's label says which it is ("Stub · back at 5", "Detail path · instead of 4").
- **Long talks.** The main path runs along one row and back along the next, so slides stay readable. With more than 12 slides, side quests fold behind a badge on the slide they leave. **Overview** shows everything. Maps you arranged by hand are kept.
- **Building it.** Select a card, then **＋ Slide** (continues on the same path) or **Side quest** (a stub that comes back to the next scene). **Sketching with +.** Point at any card (or select it, on a touch screen) and two **+** buttons appear. The blue one on its right adds the next scene on that card's path: on the main path it is a main-path scene (inserted between scenes if there is one after it, with everything further on moving along), inside a side quest it extends the side quest. The amber one below a main-path card adds a side quest from it, starting from the whole slide; link it to a box later with **Starts from** in the inspector. Right-click the amber **+** to choose a detail path instead. The new card is ready to name: type, then **Enter** to finish, **Tab** to add the next scene after it, **Shift+Tab** to add a side quest from it, **Esc** to take it back. A new side quest finds free space under or over its scene rather than rearranging the map. The inspector's **Paths from here** has **＋ Next scene on the main path** (or, inside a side quest, **＋ Next scene in this side quest** and **＋ Main-path scene after** its branch point), **＋ Stub**, **＋ Detail path** and **＋ Jump to a scene**. **Key point** adds the scene to the agenda, and **Tab** jumps between key points on the map while presenting. **Tidy map** lays the trunk out in a line and the quests in lanes.
- **Slides strip.** Beside the slide editor, a strip of slides lists the trunk in order (☰ hides it), with each quest nested under the scene it leaves from and "↩ n" showing where it rejoins. Right-click (or long-press) a slide in it for **Open**, **Rename**, **Present from here**, **Duplicate** and **Delete**.
- **Deleting keeps the paths whole.** Whatever led to the slide now leads to what came after it. Delete a side quest's only slide and its choice goes too: its card on a questions hub, its tab or badge. Delete the first of several and the choice leads to the next one. A side-quest slide also offers **Delete the whole side quest**, and a slide with side quests of its own offers **Delete it with its side quests**. Ctrl+Z brings anything back. The map's right-click menu and the Delete key work the same way.
- **Details.** Open it from the bar beside a slide or box. Its **Path** tab holds the transition (with what Auto will play), Continue, and each side quest: name, target, kind (stub or detail path), where a detail path rejoins, whether it starts from the whole slide or a box, and **▶ Preview**. With nothing selected it holds the deck settings: theme, signposts, interactive diagrams, the map in transitions and the backdrop.
- **Renaming.** Double-click a card's name on the map, a name in the Journey outline, or a side quest's label on the map, and type. Double-click anything else on a card to open the scene with that thing being edited (its title, a box, the points).
- **Preview on hover.** Pointing at a card shows a large preview: the slide as presented, where it sits (trunk scene *n*, or side quest step and where it rejoins), where Continue and each side quest lead, and the first lines of the notes.
- **Zoom.** Mouse wheel or Ctrl+scroll zooms at the pointer, a trackpad's two-finger scroll pans, and two fingers pinch and pan on a tablet. `+` `−` `0` and the **− 100% +** control in the top bar do the same; `0` (or clicking the percentage) fits.
- **Right-click or long-press a card** for Present from here, Edit, Rename, Copy, Cut, Paste after, Duplicate, Scene after, Stub from here, Detail path from here, Key point and Delete.
- **Backdrop.** One picture sits behind the whole map, here and when presenting, so the map reads as a single place. Choose it in the deck settings (**Map backdrop** in the app menu):

  | Group | Styles |
  | --- | --- |
  | Places | **Archipelago**, **Old map**, **Night city**, **Zen garden**, **Koi pond**, **Deep sea**, **Survey map** |
  | Engineering | **Circuit board** (slides are chips, wired by a router, so no two traces ever cross), **Blueprint**, **Oscilloscope**, **Metro** |
  | Quiet | **Nebula**, **Silk**, **Watercolour**, **Plain**, **Off** |
  | Oddballs | **8-bit quest**, **Knitted**, **Crop circles**, **Microscope**, **Pizza** |

  Or use your own image.

  Most styles have small movements: boats, trains, koi, a walking hero. They run at 30 frames a second at most, rest when the map is out of sight or untouched for two minutes, and slow down or stop by themselves on a device that cannot keep up. Untick **Small movements** to hold them still; the system's reduced-motion setting does the same. Survey map, Watercolour and Plain are always still.

  Each side quest gets a region with its name in large letters, drawn to suit the style, which replaces the tag on its first card. The pictures are drawn from the deck itself, so the same deck always looks the same and nothing extra is saved; while you edit, the picture catches up when you pause. The map has edges: the backdrop fades out at them, panning stops when an edge reaches the side of the view, and you can zoom out only until the whole map fits. The backdrop follows the scenes: it grows when you drag a card outwards and redraws when you let go.

## Scene view (editing)

- **Templates:** Title, Section, Points, Diagram, Diagram + points, Big number, Quote, Compare, Agenda (built from the key points), Questions hub (the detours shown as choice cards), Plot, three data viewers (Signals, Messages and Document, below), and five for [engineering reviews](#engineering-reviews): Formula and curve, Sequence and timing, Trade study, Requirements and Parts list.
- **Themes.** Midnight, Paper, Ocean, Ember, Mono, Slate, Forest, Sand, Blueprint, High contrast and Clean (white, for brand colours): the **Theme** button, or the deck settings.
- **Company look.** In the **Theme** menu:
  - a **logo** in a corner of every slide, optionally left off title slides
  - a **brand colour** and a second colour in place of the theme's accents
  - a **footer line** such as "Company · Confidential"
  - **Save as company template** keeps the theme, density and company look in this browser. New presentations start with it, and **Apply the company template** puts it on any presentation.
- **Layout density.** **Sparse**, **Normal** or **Dense** for the whole presentation (Theme menu or deck settings), and per slide with right-click → **Layout**. Dense fits more text, bullets and comparison points on one slide; Sparse gives each point room. Only sizes and spacing change: everything stays where the template puts it.
- **Keyboard while editing** (press **?** for the list): **M** map, **S** or **Enter** the selected slide's scene, **← →** previous and next slide on its path, **↓ ↑** into its first side quest and back to where it left, **P** present from the selected slide (**Shift+P** from the start), **R** rehearse, **T** preview the transition into the slide, **W** the audience window, **K** key point, **Ctrl+D** duplicate, **Del** delete, **Ctrl+Z** undo, **+ − 0** zoom. Keys are ignored while typing.
- **Audience window while editing.** **Present ▾ → Audience window** (or **W**) opens a second window showing exactly what the audience will see. Put it on a second screen. While you edit it follows the selected slide and your changes, and transition previews (**T**, or the inspector's ▶ Preview) play in it, full size, instead of in the small window over the map. When you present, it becomes the audience window as before.
- **Subtitles.** Any slide can have a subtitle (inspector, or click it on the slide); it shows as a line under the title.
- **Questions hub.** Each side quest from the hub is a choice card, numbered by its key when presenting.
  - **Fleshing it out without leaving the hub:** **＋ Add a choice** (on the slide, in the editor) adds a stub and puts you straight into naming it; **Tab** moves to its subtitle, then to the next card. A card's title and subtitle *are* its stub's title and subtitle, so the stub slide updates as you type (the inspector's Paths rows edit the same two fields). Side-panel **＋ Stub** and **＋ Detail path** also leave you where you are.
  - **Reorganising:** drag a card onto another place to reorder (the numbers and keys follow), or use **↑** / **↓** in the side panel. With more than four cards the hub switches to three columns, and with more than six to compact cards. **Carry on** stays last.
  - **Coming back:** a stub taken from a hub returns to the hub at its end, so the next question can be chosen there, or **Carry on** (Space) continues along the trunk. While presenting, the choices already covered show ✓. Detail paths from a hub still rejoin further on.
  - **Following a choice:** **Ctrl+click** (Cmd+click on a Mac) a card, or a side-quest badge or tab on any slide, to open the slide it leads to; **Open** in its Paths row does the same.
- **Numbering.** Side-quest slides are numbered after the slide they leave from: one side quest gives 3a, 3b for its steps; several from the same slide give 5a, 5b, 5c, with later steps 5b2, 5b3.
- **Themes:** Midnight, Paper, Ocean, Ember and Mono.
- **Editing in place.** Click any text on the slide to edit it: titles, kickers, subtitles, quotes, comparison headings, and lists of points (one line per point; Enter adds one, Esc or clicking away finishes). Right-click text for **Edit here** or **Edit in the side panel**, which scrolls to its field and lights it up. Clicking a side quest's badge, tab or choice card jumps to that side quest in the panel; double-click a connection's tag to rename it.
- **Diagrams (a light Linkboard):**
  - boxes, group frames, bus lines with terminators, and tagged connections
  - drag to place a box; drag the dot on its edge to connect it
  - **Continue diagram** copies the previous scene's diagram, so the shared boxes morph between the two scenes
  - **Side quest from this box** creates a stub that zooms into that box
  - **Bus ends.** Select a bus line and choose each end: **Terminator**, **Device** or **Plain**. Device puts a box at that end (named Controller, ready to rename) that the line runs straight into, for a master controller, gateway or end node; the terminator there is removed. A box placed level with an end and connected to the bus also joins it end-on.
  - **The whole diagram as one thing.** Point at the diagram and a frame with a **Diagram · n boxes** tab appears. Click the tab or any empty space inside the frame (or press **Ctrl+A**, or right-click a box → **Select the whole diagram**) to select it. Then drag inside the frame to move it, drag a corner to resize it (text, tags and lines scale with it), **Delete** to remove it (Ctrl+Z brings it back), **Ctrl+C** / **Ctrl+X** to copy or cut it for another slide. The panel (and right-click) adds **Fit to the slide**, **Centre**, **Larger**, **Smaller** and **Delete the diagram**. Deleting also unlinks it from Linkboard. A linked drawing keeps the size and place you gave it when it is saved again in Linkboard. Click a single box to work on that box again.
- **Drawing in Linkboard.** **✎ Edit in Linkboard** (toolbar, inspector, or right-click the slide) turns the slide's diagram into a Linkboard drawing and opens it in Linkboard, the full drawing app: ports, signal tags, buses, routing and parts, with no slideshow around it. Boxes keep their ids, so morphs still work. Every save in Linkboard updates the slide (and any other slide using the same drawing); **✓ Done · back to slide** saves and returns. **Use a drawing…** links a drawing already saved in Linkboard; **Unlink** keeps the slide's copy and stops following. The app switcher (click the logo) opens Linkboard on its own. Positions are kept while the drawing still fits the slide; a drawing made from scratch in Linkboard is scaled to fit, using the whole width when it has more than eight boxes (the slide's points are kept for when you switch back). A dense drawing is drawn in proportion: text, borders, tags and lines scale with the boxes, each label shrinks until it fits its box, groups are named on a tab across their top edge (nested groups stack properly), and connections follow Linkboard's own routes. Move a box on the slide and its connections are routed afresh. Linkboard's own extras (ports, parts) show on the slide as detail for exploring, not as drawn ports.
- **Views of one drawing.** A slide linked to a Linkboard drawing has **View of the drawing** in its panel: **Whole drawing**, or **Part of it**: any groups (with what is inside), any signals (with the boxes they join) and boxes picked by hand (**＋ Pick on the slide**, then click boxes; click again to take one out). The rest is **faded** for context or **hidden**, and the slide **zooms to the part** or **keeps it all in view**. **＋ Next slide: another view** adds a slide with the same drawing: give it a different view, and the step between the two morphs like a camera move, because boxes keep their identity. A save in Linkboard updates every view.
- **Pictures.** **＋ Insert → Picture**, pasting an image, or dropping a file on the slide adds one; it is scaled to 1600 px and kept in the deck, so exported files carry it. Drag to move, drag the corner to resize (Shift stretches), Delete removes it. In the panel: **In front** or **Behind the text**, and **Colour**: *As it is*, *Theme text* or *Theme accent*, which paints the picture's shape in the theme's colour (for logos, icons and line drawings). The same picture in the next scene morphs there.
- **Removing a background.** Double-click a picture (or **Remove the background…**). *From the edges* takes away the colour found most along the border and anything like it touching the border, so white inside a white-background logo stays. *That colour everywhere* takes it from holes too. Click the picture to choose the colour, or another spot that should go. **How close a colour counts** and **Soft edge** tune it; the old colour is taken out of the soft edge so there is no light fringe on a dark theme. Check the result against checks, dark, light or a colour; **Trim** crops the empty space. **Back to the original** undoes it at any time. This works on plain or near-plain backgrounds (logos, product shots, screenshots, scanned drawings); cutting a person out of a busy photo needs a proper segmentation model, which this mock-up does not have.
- **Plots.** Any slide can hold interactive plots of your data, next to its text and pictures: see [Plots from data](#plots-from-data). The Chart slides of earlier versions open as plots with the same numbers.
- **Previewing transitions.** Choosing a transition plays it at once: on the slide in the scene editor, or in a small window over the map. **▶ Preview** plays the move into the scene, **▶ Preview the next step** the move out along Continue, and each side quest's **▶ Preview** the move into it. Beside the setting, "plays as …" says what Auto will do. **Present from here** starts the presentation on this scene.
- **Zoom** works as on the map; drag the grey around a zoomed slide to pan it.
- **Right-click or long-press a box** for Copy, Cut, Paste, Duplicate, Rename, Side quest from this box and Delete. Double-tap a box to rename it (pens and fingers too). Right-click an empty part of the slide for Paste, Add a picture, New box, Edit the drawing in Linkboard, Stub about this slide, Detail path from here and Preview the transition.
- **Detail for exploring.** A box has *More detail*; a connection has *Signals or detail* (one per line, e.g. `SCL — clock`). They are what the audience sees when the diagram is explored with I.

## Data viewers: slides bigger than the screen

Three templates hold more than fits on a slide and are browsed in place while presenting. Each has **waypoints** (named buttons along the top that jump straight to a moment, a message or a page), most have **search**, and the audience window follows. On a questions hub, **＋ Add a choice** asks what kind of stub to make, so a hub can offer "the datasheet", "the bench capture" and "what the node sends" side by side. Clicks and drags inside a viewer never move the talk on; click the slide outside it, or use the keys, to continue.

- **Signals.** Digital waveforms with the decoding drawn under them, like a protocol diagram: coloured bands for Start, Address, R/W, Ack, Data and Stop, and the values in a row of their own.
  - *From bytes:* type hex (or text, for UART) and pick **I2C**, **UART**, **SPI** or **Raw bits**: `0x48 W 01 A5` is a write of two bytes to 0x48, `0x48 R 3C 9A` a read (its last byte NACKed); put `!` after a byte to NACK it. Set the clock or baud rate and the time axis is in real units.
  - *Logic capture:* bring in a CSV export from a logic analyser (Saleae Logic, sigrok/PulseView: time in seconds, then a 0/1 column per channel) and decode it as I2C, UART, SPI or CAN, choosing which channel is which.
  - *CAN and CAN FD:* pick **CAN / FD** and type a frame per line: `0x123: 11 22 33`, a 29-bit ID `0x18FF50E5: 01 02`, CAN FD `fd 0x123: …` (up to 64 bytes) or `fd brs 0x123: …` to switch to the data rate, a remote frame `0x123 r`. The rate is `500k / 2M` (arbitration / data). The slide draws the bus as it really is:
    - **CAN_H and CAN_L in one lane**, a differential pair: both at 2.5 V when recessive, 3.5 V and 1.5 V when dominant. Hover for both voltages and the difference.
    - the logic level the transceiver sees, below it
    - the frame field by field: SOF, ID, control bits (RTR, IDE, FDF, BRS, ESI), DLC, the data bytes, the CAN FD stuff count, CRC, ACK and EOF. Stuff bits and CAN FD's fixed stuff bits are marked in red. The CRC (15, 17 or 21 bits) and the stuff count are checked, and the data phase after BRS runs at the data rate.
    - A capture decodes the same way: choose CAN_H and CAN_L to read it as a differential pair (dominant when CAN_H is 0.9 V above CAN_L), or one logic channel as RX.
  - *CAN payloads as protobuf:* under **Payload**, paste the `.proto` and pick the message type. With **First byte is the message length** (the default), the first data byte says how long the encoded message is, and the rest of the CAN FD length is padding: CAN FD only allows 12, 16, 20, 24, 32, 48 or 64 bytes past 8. Each frame's message shows in a **PROTO** row of its own; hover it for the fields. **Type per ID** (`0x18FF50E5 = MotorStatus`, one per line) decodes only the frames it names, each as its own type. Without it, every CAN FD frame is decoded as the chosen type. **Use an example schema** fills in a working example.
  - Drag to pan, scroll to zoom, double-click (or ⤢) for everything; the strip at the bottom shows the whole trace with the part in view, and clicking or dragging on it jumps. Search the decoded values (`0x77`, `NACK`, `'A'`) and step through the matches with Enter, ‹ and ›. **＋ Waypoint: this view** in the panel saves what is framed.
- **Messages (protobuf).** Paste the `.proto` schema and the saved messages (hex or base64, one per line), or bring in a file (length-prefixed messages, or a single message). Messages, nested messages, enums, repeated and packed fields, maps and oneofs decode with their names; fields the schema doesn't know still show, by number. The list scrolls through any number of messages; click one to open it, search any field or value, and bookmark messages as waypoints.
- **Document.** A PDF, picture or text file shows on the slide (the PDF in the browser's own viewer, with its pages, zoom and search); waypoints jump to pages. A viewer link also works for hosted pages. The document is the point of the slide, so it takes nearly the whole slide: the title shrinks to a strip along the top.
- **Altium boards.** On a Document slide, choose **Import Altium release ZIPs…**. Drop a ZIP into Current release and optionally another into Earlier release. Choose matching assembly paths from both menus. Each ZIP needs an IPC-2581 output. The importer uses a single matching BOM spreadsheet in the assembly folder when available. Zoom or pan either board to move both. Use Flip side, Probe and the Changes panel to inspect parts and nets. Choose One board to overlay changes.
- **Import and sharing.** ZIP import runs on the Linkboard host started with `./serve.sh`. The browser sends the archives to the host for discovery and conversion (200 MB combined). The host processes them in memory. Saved HTML includes the board viewer and selected board and component data, including hidden layers. Open the exported presentation offline to review it. New imports require the hosted editor.
- **Saved views.** In the editor, frame the STEP model or board and choose **Save current view**. Name the view and use its button during the talk. The first view opens by default. Rename or remove views in the inspector. STEP saves camera position, orientation and target. PCB saves zoom, pan, face, layers, comparison mode and the selected net or component. Temporary measurement picks are excluded.
- **STEP models.** On a Document slide, attach a .step or .stp file to use the Releases 3D viewer directly in the editor and presentation. If a link is also present you can switch between the model and linked page. Drag to rotate, right-drag to pan, scroll to zoom and double-click to centre. Select **Measure** and pick a hole, edge or face, then a second feature for the distance and X/Y/Z components. Shift-click picks a surface point. Esc clears the pick and then leaves Measure. Parts lists the overall dimensions and lets you hide bodies. Use X-ray or Section to inspect inside. Distances are in millimetres and depend on the tessellated mesh. Try Finer mesh for small features.
- **Sharing STEP slides.** The browser reads the file locally with OpenCascade in a worker. The viewer requires WebGL 2. HTML exports containing a STEP attachment include the reader, renderer and model for offline playback. Older exported files need re-exporting from the updated app. The projector mirrors the presenter's view when the browser permits access between the two windows.
- **Where the files live.** Captures, PDFs, message files and large data tables are kept in the browser's file store beside the presentation (they can be far bigger than the deck's storage allows) and are packed into exported files, so a presentation file carries them.

## Plots from data

A plot is an item on a slide, like a picture: move it, drag its corner, put several on one slide, or keep the same plot on the next slide and it morphs there. **＋ Insert → Plot from data** adds one, and so does dropping a CSV or Excel file on the slide or pasting cells copied from a spreadsheet. Double-click a plot to edit it. Right-click it for the rest.

**The editor** has the data on the left, the sheet in the middle, the plot as it will look on the slide, and a strip of graph types drawn from your own data.

- **Files.** CSV and text (commas, semicolons, tabs or spaces, decimal commas, notes above the headings), Excel workbooks with every sheet, pasted cells, the data already in the presentation, the data folder, and examples. A unit in the heading, such as `Torque (Nm)`, becomes the unit on the axis.
- **Columns** searches the headings and units of every open file. Tick columns from several files and they become one table.
- **Roles.** Click a heading and choose what the column is: **X**, **Y1**, **Y2** (right axis), **± Error** (both ways, one way, or along X), **Z**, **Group** (one line per name), **Label**, **Size**, or not used. With a heading selected the keys X, 1, 2, E, Z, G, L, S and Delete do the same. Shift+click takes a run of columns, and **Repeat to the right** carries a pattern such as Y ± Y ± across the sheet. Wide files and phones show a list instead of the sheet. The first guess comes from the headings and units.
- **Graph types.** 36 of them: lines and points, error bands, stacked panels, bars, Pareto, waterfall, histogram, boxes, violins, density, heat map, contours, 3D, polar, Smith chart, donut, flow and more. The strip shows the ones that fit the roles. **All types** shows the rest with what each one needs.
- **Error bars** come from columns, a percentage, or repeated readings at the same X (the mean ± 1 SD), as bars or a band.
- Click a line for its name, colour, axis, fit and outliers. Click an axis for its title, limits and log scale.

**Fitting.** **Fit a curve** offers a straight line, powers of x up to x⁵, exponential, power law, logarithm, levelling off, S-curve, sine, Gaussian and Lorentzian peaks, a moving average, and your own formula (`a*exp(-x/t) + c`, with any names for the numbers to find). It gives each number with its standard error and unit, R² and the spread of the points about the curve, in a box on the plot you can drag. Fit part of the range, weight by the error bars, hold a number at a value, draw the 95% confidence band, or draw the curve across the whole plot. A warning appears when the points leave a number undecided. **Also show this curve on** draws it on other plots in the presentation. It follows the plot it came from.

**Outliers.** Ring the points further from the fit than a limit in SD of the fit, in the unit, or in percent. Or use the **modified z-score**, 0.6745 × the distance from the median ÷ the median distance, with 3.5 as the usual limit, scored on the distance from the fit or on the readings themselves. They can be ringed or taken off the plot, and left out of the fit, which is then made again without them.

**While presenting.** Point at the plot to read every line there, drag across it to zoom, double-click to go back, click a name in the key to hide it. The audience window follows. A plot can also carry:

- **Steps:** zoom, hide lines or turn a 3D plot in the editor, then **Save this view as a step**. → goes through the steps before the next slide.
- **Read values:** a line across the curves with a handle below. Drag it to read each line and its fit anywhere along X.
- **Switch data:** buttons that show the same graph from another sheet or file, on the same axes.

**The data folder.** CSV and Excel files in `data/` beside `serve.py` (or the folder named in `LINKBOARD_DATA`) are listed in the editor on every device that opens the app from that server. The numbers are copied into the presentation, so it never depends on the folder. When a file changes, its plots offer **Refresh**, or refresh by themselves if you ask for that under Details. The folder is read only, and links and hidden files are left out.

**Recipes** keep a plot's columns, graph, styling, fits and outlier limits under a name, in the browser. A file with the same headings then gets the same plot. **Replace data** does the same for one plot.

**Read a graph from a picture.** For a graph in a datasheet or a photo: choose the picture (or right-click one on a slide, **Read a graph in it…**), check the four marks on the axes, type their values, and click a line. It is followed by its colour through crossings and dashes. **Click points** reads it by hand. Log axes and slightly turned photos work.

**Plotline.** To work on data in more depth, or use a plot in several presentations, make it in [Plotline](PLOTLINE.md). **＋ Insert → Plot from Plotline** adds one. It then follows the plot there. **Move to Plotline** on a plot's right-click menu does the reverse.

Where it lives: `deck.data` holds the tables and `scene.c.plots` the plots. Tables over about 40 kB go in the browser's file store. Plots are drawn with [Plotly.js](https://plotly.com/javascript/) (MIT, `app/sidequest/plotly/`), loaded when first needed and packed into exported files that contain plots, which adds about 5 MB. The slide editor, the map and the handout show still drawings.

## Engineering reviews

*Motor drive unit: design review*, under **Examples**, uses everything in this section.

![A test replayed up to the moment it tripped: the boxes show what each part measured, and both plots are dimmed after the line](screens/replay.png)

**Formula and curve.** Write a formula the way you would on paper: `T (°C) = T_a + P*R_th*(1 - exp(-t/tau))`. The slide shows it typeset, with its curve and a slider for each number in it. A line that does not use the variable along the bottom is a number, and later lines can use it by name. The numbers are [shared values](../README.md#values-shared-by-every-slide), so moving a slider also moves other slides that use them. **＋ Insert → Formula plot with sliders** and **＋ Insert → Equation** put the parts on any slide.

**Sequence and timing.** Participants across the top, messages down the page. Drag from one participant's line to another to add a message. **Timeline** shows the same steps to scale, against a time limit. A duration can be a number or a shared value in braces, such as `{CAN period}`. When presenting, → goes through the steps one at a time. **As text…** edits the whole sequence as lines of text, and **Participants from a diagram…** takes the names from a slide you have. The total time can be saved as a shared value.

**Trade study.** Options against weighted criteria, with a score for each and a radar chart. Each criterion says whether higher or lower is better, and can have a limit an option fails on. Drag the weights while presenting to try other priorities: the order follows.

**Requirements.** The presentation has one list of requirements. Each is checked against a shared value (`≤ 40 ms`), or marked met or not met by hand. Those with a value check themselves, so moving a slider or changing a parts list can turn one red. Show the whole list on a **Requirements** slide, or put one on any slide with **＋ Insert → Requirement**. **This slide is its evidence** links the two: a click goes there and → comes back. Lists can be pasted, or brought in from Linkboard.

**Parts list.** A list from [Partlist](PARTLIST.md) beside its 3D model. Pick a line to light the part, or a part to find its line. **New slide about this part** starts a slide from it.

**Layers to switch.** Buttons on the slide that show and hide parts of it while presenting. A layer can be a group, one connection type, any boxes you pick, or a layer of a floor plan. Parts that are off are hidden or faded, and connections go with the boxes at their ends.

**Floor plan.** **＋ Insert → Floor plan** puts a plan from Floorplan on the slide, with its layers. **Update from Floorplan** fetches the current one.

**One thing, lit everywhere.** Point at a box, a curve, a participant, an option or a part. Everything on the slide with the same name lights up and the rest fades. *Motor* also finds *Motor current*. **Also called**, on a box, adds other names. On a touch screen, turn on Explore (I) and tap.

**Replay up to a moment.** On a plot with **Read values** on, drag the line to the moment that matters and press ▶. The run-up plays to the line and stops there. Other plots with the same X axis follow, and boxes named after a curve show what they measured at that moment. A saved step remembers where the line was, so → can take it to the event.

**Source line.** Right-click a plot, or open its settings, to show the file, its date and the test conditions under it.

Where it lives: each kind of slide has its own file in `src/sidequest/` (`formula.js`, `sequence.js`, `trade.js`, `requirements.js`, `bom.js`, `layers.js`) and is registered in `kinds.js`. The highlighting and the replay are in `highlight.js`. Equations use the browser's MathML with a reduced STIX Two Math font (SIL Open Font License 1.1).

## Copy and paste

A copy goes onto the system clipboard as JSON, so it works across tabs, files and the two apps. It is also kept for the right-click menus, which cannot read the clipboard over plain http.

| Copy | Paste on the map | Paste in the scene editor |
|---|---|---|
| A scene (map, or the editor with nothing selected) | inserted after the selected scene, on its path | inserted after this scene |
| A box (a group brings the boxes inside it) | a new diagram scene | added to the diagram. **It keeps its id**, so pasting a box into the next scene makes it morph between the two |
| Boxes from Linkboard | a new diagram scene, scaled to fit | added to the diagram |
| Plain text | a Points scene: first line the title, the rest the points | one box per line |

Ctrl+D duplicates the selected box or scene.

## Transitions

These are chosen automatically unless a scene sets one:

| When | Transition |
|---|---|
| Stepping onto or off a side quest (with **The map in transitions** on **Side quests**, the default) | **Map step**: the box the side quest explains pulses, the slide sinks back into its card, and the camera rises over the map backdrop. The side quest's region lights up while the rest of the map dims, a banner names it ("Side quest · Battery & charging · 2 scenes · rejoins at …"), the path draws in, and the camera settles into the next card. Coming back to the trunk, the region lets go and the banner says "Back on the trunk". Back retraces it. |
| Next scene shares 2+ diagram boxes | **Morph**: boxes glide to their new places, new connections draw in, other content fades |
| Taking a side quest that has an anchor box (map in transitions **Off**) | **Zoom** into that box; Back zooms out to it again |
| A side quest rejoining the trunk (map in transitions **Off**) | **Rejoin**: pulls back out of the quest and settles on the trunk |
| Search, a minimap click, or Back after a map jump | **Fly**: the slide becomes its card, the camera pulls out over the map, travels, and dives into the target |
| Choosing a scene on the map (G) | **Dive**: the camera falls into the chosen card until it fills the screen |
| Otherwise | **Slide** in the direction the map runs (detours below slide up, and so on) |

**The map in transitions** (deck settings, under Presenting): **Off** keeps every change on the slide; **Side quests** (the default) uses a map step whenever you step onto or off a side quest; **Every step** uses a shorter map step for every move, without the banner. A scene's own transition always wins, and **Map** is one of the choices, so a single scene can use a map step whatever the setting. The audience window and the editor's **▶ Transition** play the same thing.

## Presenting

| Key | Action |
|---|---|
| Space, click, → or Enter | Continue |
| Right-click | Take the side quest. With more than one, a numbered list opens: press its number or click it. Right-click or Esc again stays on the trunk |
| 1–9 | Take side quest *n* directly |
| I | Explore the diagram (see below) |
| ← | Back along the path actually taken, reversing its transition |
| G or M | Pull back to the map (see Fast travel below) |
| / | Search for a scene by name, key points first |
| P | Presenter view: timer, notes, Continue and detour cards with thumbnails, a clickable minimap |
| N | Capture a private question, action or note |
| S | Spotlight |
| D | Fading ink with a mouse, touch or pen |
| W | Shared scratchpad |
| B | Black screen |
| Esc | Exit |

### Presenting a meeting

Open **Audience** and share just that window in Teams. Keep the presenter window for controls and private notes. Sharing your entire screen or the presenter window exposes anything you type there.

The bar under the slide shows where you are and what comes next, with the recommended route when a slide has rules. **⋯** has the map, presenter view, spotlight, scratchpad and notes. The bar fades after a moment and never covers the slide. Hover the line along its top for timing. The percentage remaining uses estimated time on the main path, rounded to the nearest 10%. The minute range accounts for the remaining time on this slide and the shortest and longest compatible routes. Only one of several alternative paths can be taken at the same branch. A questions hub can visit each remaining choice that returns to the hub once. Hover over the estimate for more precise times and your remaining budget. Estimates use planned slide times, rehearsal history or template defaults.

- **Spotlight (S)** dims the slide around the pointer. Scroll to change the radius, click to lock or release the circle, or drag to frame a rectangle. Tap S to toggle or hold it for a temporary spotlight.
- **Ink (D)** lets you point and draw with the mouse. Marks fade a few seconds after you lift. Hold D for temporary ink. A pen can still write directly on ordinary slides.
- **Scratchpad (W)** lets you draw, add arrows and boxes, or click to place text. Choose **Show slide** to use the current slide as the background. The marks stay available across slides until you end this presentation. **Save to notes** keeps a snapshot of the marks alone. The audience sees the pad while it is open.
- **Escape** closes the current tool or pull-out before exiting the talk.

### Pull-out information

Choose **＋ Insert → Pull-out info**. Click the preview to place an information button, or choose a diagram box to follow. Give the card a title and add any supporting text, picture, spreadsheet data, web link or existing side quest. Spreadsheet rows can display as a table, line chart or bar chart. Click an existing title in the inspector to change or delete it.

During the talk click the **i** button to show the card. Expand, shrink and scroll it in place. The audience window follows. A web link opens in a separate browser tab. Pull-outs travel with the deck.

### Questions and follow-up

Choose **＋ Question** or press **N**. Pick Question, Action or Note, then type, write in the white area, or do both. **Ctrl+Enter** saves the entry with the current slide and time. **Review** shows the open question and action count. You can record a follow-up, mark an item answered or done, and jump to its slide. **Resume** returns to the slide you left.

After the talk use **Export → Questions & actions** to review the same list. Entries stay in this browser for this presentation across meetings. They are excluded from deck exports and handouts. **Export notes** downloads a separate HTML record with sketches and follow-ups. Export before clearing browser storage or moving to a different computer.

**Signposts.** The audience can see that more detail is there:

- the box a side quest explains glows in the quest's colour with its number on a badge;
- side quests without a box are numbered tabs at the right edge of the slide, labelled "Side quest" or "Detail path";
- badges and tabs can be clicked or tapped.

Deck settings: **Badges** (default), **Subtle** (numbers only, no glow) or **Off**.

**Exploring a diagram (I).** Off by default; the deck setting is **Off**, **Press I** (default) or **Always on**. While exploring, pointing at (or tapping) a box lights it, its connections and what it connects to, dims the rest, and shows a card with its detail and connections. A connection shows its signals. Clicking pins the card; clicking the background unpins it, and the next click moves on. The audience window mirrors it.

**Trace a conductor.** Try slide 3 of *How a CAN bus works*. Shift-click Present, press I, click the engine ECU and choose Trace CANH. Reveal endpoints lights the other connected boxes. Hide them again, choose another sender, or Reset without advancing the talk. The display shows connectivity. It does not simulate message filtering or which device is driving the bus.

A refreshed Linkboard slide includes the signal and pin mappings for its visible connections. Hidden and faded connections are excluded from the trace. Possible continuations are labelled as previews. Edit the original drawing to make a mapping permanent. Native slides can use one signal per line in Signals or detail, for example `SDA — data`. Existing standalone presentations need a fresh export to include these controls.

**Tablets and pens.**

- Swipe left or right to continue or go back; tap to continue; long-press for the side quests.
- Pinch in on a slide to pull back to the map. There, the first tap on a card chooses it and a second tap (or **Fly here**) goes; one finger pans and two fingers zoom.
- A pen's barrel button is a right-click, and the eraser end deletes the diagram box or connection it touches (Ctrl+Z undoes it).
- A palm resting on the screen while the pen is in use is ignored.

**Audience window.** Opens a second window that follows the presenter through a `BroadcastChannel`: same transitions, and nothing on screen except the slides. When you pull back to the map, the audience sees the same camera, the chosen scene and the dive. The presenter view stays on the presenter's screen.

**Export.** Download a single HTML file that opens as a viewer or editor, or a portable JSON backup. Each includes referenced attachments. Export stops and names a missing file if it cannot be included. Use **Attachments and storage** to check file usage. **Recovery copies** restores a separate copy from this browser.

The presenter opens its audience window with a unique session identifier. Other open decks have separate channels. Reopen an old projector window from the active presenter after reloading.

## Wire it yourself

Tick **Wire it yourself** on a diagram slide and choose a grading level. In presentation mode drag between boxes, click a wire to remove it and choose **Check** or **Show the answer**.

- **Connectivity** counts distinct box pairs. Direction and type are ignored. This remains the default for existing puzzles.
- **Engineering** asks for the type and direction of every wire. Parallel links count separately and a duplicate cannot earn credit twice.
- **Expert** also asks for ports. Linkboard checks the attempted wiring for issues such as voltage mismatches, missing required ports and bus address clashes. The exercise uses the visible boxes, so a partial view can generate warnings about omitted connections. Bus termination settings come from the original drawing. Hover over the result to see the full issue list.

Use **Refresh drawing** on older linked slides to import port metadata and the new shapes. Whole drawings use the shared bus geometry, end caps and shape renderer. Filtered views keep the slide routing when some devices are omitted. Slide typography, colours and morphs still belong to Side quest.

## Timing, rehearsal and the handout

**A time for every slide.** Each slide's time is the one typed in its settings (`1:30`, `90s`, `2m`), else the middle of its last five rehearsals, else a guess from its kind (a title 0:30, points 1:00, a diagram 1:15, a data viewer 1:30). Guesses show faint in the Journey list and on the map cards.

**What each path costs.** The main path is the talk. A stub adds its slides; a detail path adds its slides and takes away the ones it skips, so it can cost less than nothing. The Journey list shows the main path's total at the top and each side quest's cost on its first row; the map shows each cost in the side quest's region and on its tag. Deck settings → **Timing** lists them all, with the total if every side quest were taken.

**Time for the talk.** Set the minutes in deck settings → Timing. While presenting, the presenter view (**P**) shows when the talk will end at the current rate ("ends about 17:40 of 20:00 · 2:20 spare for side quests"), and each path's cost. Side quests that no longer fit grey out and say "won't fit"; they can still be taken.

**Rehearse.** The **Rehearse** button (Shift: from the selected scene) presents with a stopwatch bar: the time on this slide against its time, the talk so far, and the time to spare. **H** pauses. Press **Q** to start and stop an audience discussion. Q&A consumes the talk budget but is excluded from the slide estimate. First visits set the slide time. A return to a questions hub has a separate estimate, initially five seconds, then based on rehearsed return visits. At the end (Esc or **Finish**) a summary shows each slide's time against what was expected; **Keep these times** adds them to each slide's last five. Rehearsing an example keeps the times in your own copy.

**The handout.** Presenting or rehearsing remembers the route taken. Export → **Handout: the talk you gave** opens a page with the map and the route drawn on it, the slides in the order they were shown (with time spent, and speaker notes that can be switched off), the side quests not taken as an appendix, and main-path slides that were skipped. **The whole deck** makes the same page from the main path with every side quest after it. The page prints or saves as PDF, and downloads as a single HTML file. Choose **Exclude speaker notes** before **Download this page** to remove the notes from the downloaded HTML. The live preview keeps them available until you close it. Deck exports and backups contain authoring data, including notes. After a talk of three or more slides, a prompt offers the handout straight away.

## Fast travel: pull back to the map

Press **G** (or **M**), pinch in on a slide, or pinch in on a trackpad. The slide shrinks back into its card on the live map, and the camera pulls out until the whole map fits between the title at the top and a preview strip at the bottom.

- **You are here.** The scene you left has a gold "You are here" label. The route walked so far is green.
- **Choosing.** Point at a card, tap it, or step with the arrow keys; the arrows pick the nearest scene in that direction. **Tab** cycles through the key points (★) and **Home** goes to the first scene. A dashed gold flight line runs from here to the chosen scene.
- **Preview strip.** It shows the chosen slide as presented, where it sits (trunk scene *n*, or side quest step), and where Continue and each side quest lead.
- **Going.** **Enter**, **Space** or a click dives into the chosen card. **Esc**, **G** or **Backspace** dives back into the scene you left. **←** afterwards flies back.
- **Moving around.** Drag to pan. The wheel, a pinch, or `+` `−` zoom; `0` fits again. **/** opens the search list, and choosing from it dives there.
- **Other screens.** The audience window follows the camera and the dive.

Other ideas considered: a metro-line diagram, a radial menu of key points (still a good fit for pens), a chapter film strip, and a live agenda.

## Not in the mock-up yet

- Full visual parity for filtered drawings, including every manual routing detail and expanded signal lane.
- Builds within a scene (step-by-step reveals). Today the progression is scene to scene, using morph.
- Video.
- Raw PcbDoc and SchDoc rendering, and analogue traces in captures (digital channels only for now).
- Several decks, sharing and storage on the platform (the Linkboard storage adapter would carry over).
