<img src="assets/icon.svg" width="64" height="64" alt="">

# Linkboard (brainstorming drawing app)

An interactive diagram mockup for brainstorming how the parts of a system connect: PCB components, mechanical assemblies, or project plans.

See [Android installation, drawing and release builds](docs/ANDROID.md) for the phone and tablet app, and [Linkboard for Windows](docs/WINDOWS.md) for the computer program that also works without a network. [A tablet and a laptop together](docs/TWO-DEVICES.md) explains how the two work together.

Open the generated [Linkboard page](app/index.html) directly or use the existing server. Side quest loads its optional STEP reader from [app/sidequest/step](app/sidequest/step) on demand. Exported HTML files are self-contained, apart from external links and hosted viewers.

## The interface

The drawing, slide or plan fills the window. The apps work the same way.

- **Beside the selection.** Select something and its main actions appear next to it: box type, colour, connect and the value people change most. **⋯** or a right-click has the rest.
- **＋ Insert** holds everything you can add in one searchable list. Click to place in a free spot, or drag to a position.
- **Find or do anything** (`Ctrl+K`) searches boxes, slides, signals and every command. Use it for tools you rarely need.
- **Details** opens on request. Fields sit in short tabs, empty ones wait behind **Add**, and **?** shows tips. **Pin** keeps it open while you work through several boxes. Older notes that say *inspector* or *properties panel* mean Details.
- **Menus.** The arrow by the title has files, revisions and settings. In Linkboard, **View** has power, signals, layers and theme, **Tools** has checks, reviews, budgets, plan, events and tidying, **Share** has exports, and **Pen** has pen editing, drawing and notes.

## Live logic and decisions

Choose **＋ Insert** and pick a control, sum, threshold or gate. **All logic** shows every type. To convert an existing box, select it and choose its type in the bar beside it. In Linkboard the value or limit is edited in that bar. In Side quest it is edited on the slide itself: drag a slider, type a limit or flip a switch.

Side quest shares properties across slides using the same model. Adding or removing interactive boxes or changing their wiring gives that slide an independent copy, leaving the other slides and source drawing intact.

Linkboard comes with six interactive drawings. Choose **▾ → New drawing → From an example**, pick one under **Interactive**, then press **Present**. Each opens as a new drawing, so you can change it freely.

- **Dice game** (`?example=dice`): one button rolls a D20 against an armour class and three D6 for damage. A miss gives 0, a hit the damage and a 19 or 20 twice the damage.
- **Battery life** (`?example=battery`): days per charge from current, time awake and battery size.
- **Tolerance stack-up** (`?example=tolerance`): builds random assemblies and counts how many fit between two limits.
- **Machine interlock** (`?example=interlock`): start, stop, guard and overheating around a latch.
- **Price breaks** (`?example=order`): a quote with quantity prices, options and a budget.
- **Project approval** (`?example=approval`): cost, lead time and voltage checks. The values in all of them are illustrative.

To try a complete example in Linkboard, choose **＋ Insert → Decision example** on a blank drawing and then **Present**. The example adds boxes and ordinary connections to the current drawing, so you can undo it. Change the cost, lead time, approval switch or voltage. Select the title of **Proceed** to see which conditions passed. **Reset** restores defaults and clears timer, counter, latch and signal history state.

- Connect a source to its destination with the drawing tools or choose the inputs in the block form. The order matters for subtraction, division, percentages, truth tables and comparisons. A second comparison input replaces the fixed threshold. Percentages use A ÷ B × 100.
- Use **Slider** or **Number** for quantities such as hours, cost, current, speed and temperature. **Elapsed time** is a separate clock that starts with the run. Units are labels. Use **Scale + offset** for explicit conversion. Direct comparisons and sums flag conflicting units. A comparison with hysteresis retains its active state until the value crosses back beyond the band.
- Use **Switch** for a maintained state and **Momentary button** for a pulse. A latch takes set then optional reset. A counter counts rising edges on its first input. Reset takes priority. For a truth table, enter one row per combination, for example `01=1`. Lookup tables use exact numeric matches. Missing rows, circular wiring and incompatible types produce errors.
- **Present** places live controls on the original drawing. Ordinary shapes, labels, ink and routed connections stay in view. Arithmetic operators use symbols. Select one to inspect its calculation. Full drawings imported into Side quest include diagram ink. Filtered imports exclude freehand ink because it is not tied to individual boxes. **Save as new** stores the current inputs and any live threshold changes as a scenario. **Update** overwrites the loaded scenario. Loading a scenario starts a fresh run. On a slide, the live view takes its colours from the deck theme. **Signal history** compares two signals on the same time axis with individual scales. The latest 300 samples are kept in memory. The browser samples roughly every 100 ms and on input changes. This is a presentation simulator with no real-time guarantees.

### Dropdowns

A dropdown's options are a table in **Details**: text, an optional number, and which one to start with. **＋ Add option** adds a row and **×** removes one, with a warning if a scenario or Text equals box uses it. Connected boxes take what they need: sums, thresholds and gauges get the number (with the dropdown's **Unit**), while **Text equals** and **Text display** get the text. An option without a number is an error only for a box that needs one. Untick **Show values to the audience** to show only the text; a connected sum can still reveal the figure.

Connect one dropdown to another and the second follows the first. It takes its options and selection from there, cannot be changed on its own, and keeps its own numbers and unit. So one *High / Medium / Low* can set an hourly cost and a time estimate together. **＋ Linked dropdown** (in **Details**, or right-click) makes the second box and its connection in one step. Two dropdowns you already have can be connected instead: options are matched by name. Remove the connection and the second box has its own list again.

### Limits from other boxes

A slider's or number's **Minimum** and **Maximum** are each a fixed number, or come from another box: choose it beside the field in **Details**, and the connection is drawn for you. A connection you draw yourself sets the maximum, or the minimum if there is already a maximum. So a dropdown can raise the lowest allowed value, and a budget can cap a slider. When a limit moves past the slider, the slider is held at the limit, and goes back to your setting when it can. To share a budget between sliders, cap the first with the budget and each later one with what is left (**Subtract**).

### Ranges

A **Ranges** box turns a number into a result, depending on which range it falls in. It is a table read from the top, and the first row that fits wins: **Below** (<) leaves the limit out, **Up to** (≤) includes it, and **otherwise** covers the rest.

- Every limit and every result is a typed number or comes from another box. Choose the box in **Details**, or drag a connection onto the row: the left half sets the limit and the right half sets the result. The first connection is the value to check.
- A row can give a **word** as well as a number. Boxes that take text, such as Text display, get the word (“Hit”); boxes that take numbers get the number (1).
- When the value comes from dice or another random box, each row shows how often it has come up. The count starts again when the odds change, for example when a slider moves a limit, and **↺** clears it. Turn it off with **Show how often each comes up**.
- Each connection ends at the row it supplies, and the row names its source, so the logic can be read from a screenshot. A box used in several rows has one connection.
- While presenting, the row in use is highlighted and connections to unused results fade. Limits must rise from top to bottom. If a slider moves one past the next, the box says which.
- In Side quest the rows can also choose the next slide. They are listed by their words.

**Sum** and **Multiply** count an On/Off signal as 1 or 0. Compare, Choose number, Subtract, Divide and Percentage boxes name their inputs, for example “Income − Costs”.

![A Ranges box whose limits and results come from other boxes](docs/screens/ranges.png)

### New box for any input

**＋ New box…** is at the end of every list of sources in **Details**: a slider's maximum, a normal distribution's mean, an input of a Sum, what triggers a dice, or a row of a Ranges box. Pick the kind, name it and set its starting values. It is placed beside the box and connected in one step, and one undo removes it. Number inputs offer a slider, number, dice, random number or normal distribution; On/Off inputs offer a switch, button or timer; text inputs offer text or a dropdown.

### Values on wires

While presenting, open **⋯** beside the diagram and press **Values on wires** to label each connection with what it carries, like a LabVIEW probe. It is off to begin with. The audience window follows.

![An attack roll with a value on each wire](docs/screens/attack.png)

### Dice, random numbers and graphs

Open the [chance example](app/sidequest/index.html?demo=chance&slide=1) and press **Present**.

- **Dice** has any number of sides. Click it to roll. D4, D6, D8, D10, D12 and D20 are drawn and tumble as their usual solids; other sizes are a spinning disc. One box can hold up to 20 dice and add a fixed number or another box's value: “3D6 + 2” shows each dice and the total. **Which count** keeps only the highest or lowest, so 2D20 keeping the highest is a roll with advantage, and the dice left out are faint.
- **Random number** gives any value between a minimum and maximum, rounded to steps, so 0 to 100 in steps of 0.25 can give 47.75. Every step is equally likely, both ends included. A step of 0 leaves it unrounded.
- **Normal distribution** gives a number weighted by a **Mean** and **Standard deviation**.
- **Repeat timer** turns on a set number of times per second, up to 1000. Connect it to one or more of the boxes above to trigger them. Any other On/Off box can trigger them too, once each time it turns on. Boxes on the same timer go together, so the sum of two dice is one sample per pair.
- **Bar graph** counts how often each value comes up. Fed by a normal distribution it also draws the true bell curve; **Bell curve → Always** fits one to any other data. It starts again when the odds behind it change, and **↺** clears it. It holds 200,000 samples.
- **Line graph** draws up to four signals: the last 200 new values, or the last minute for signals that do not involve chance.

The mean, standard deviation, minimum, maximum, timer rate and the number added to dice can each come from another box, such as a slider. **＋ Repeat timer**, **＋ Bar graph** and **＋ Line graph** in **Details** add the box and its connection in one step. Before the first roll, boxes that depend on it show a dash. Results are not saved: each presentation starts fresh.

![A bell curve forming from single samples of a normal distribution](docs/screens/bell-curve.png)

![Two dice, their sum, and how often each total comes up](docs/screens/dice.png)

### Scenarios

In Side quest, scenarios are buttons under the slide. Choose one and change values on the slide to edit it; **Drawing values** edits the defaults. **＋ Scenario** keeps the current values under a new name and **Edit…** opens the full list. In Linkboard, open **Tools → Scenarios**. Use **+ New**, **Duplicate**, **Delete** and the name field. Each scenario lists the inputs and thresholds. A blank field keeps the drawing default, and **↺** clears an override. **Compare all scenarios** shows every value side by side, with overrides in bold. **Load when presenting** (Linkboard) or **Load when this slide opens** (Side quest) picks the scenario a run starts with. Side quest loads a slide's scenario on arrival. Returning keeps any changes made since. Scenarios edited in a deck stay with the deck when its Linkboard drawing refreshes.

### Phones

At phone width the same controls move to the bottom. Tap a box for its value and main actions with large buttons. **Details**, **＋ Insert** and the pickers open as sheets, and the drawing moves up so the box stays in view. Swipe a sheet down or tap **✕** to close it. Presenting upright, live inputs become a stack of large sliders and switches under the slide.

### Editing thresholds

Select a box and choose **Threshold** as its type, then connect a numeric input to it. Change the comparison and limit in the bar beside it, or on the slide in Side quest. **Details** adds a slider, hysteresis and the margin. Units and step size come from the connected input. A single-input Compare box has the same controls. Two-input comparisons still use the second signal as the limit.

In the Side quest slide editor, select a Threshold box to change the rule for every view of that drawing in this deck. The drawing in Linkboard keeps its own settings. During a presentation, select a Threshold card to try a temporary rule. The audience sees the updated rule and result. Reset, loading a scenario or starting a new run restores the saved settings.

### Using a decision in Side quest

Open the [project approval example](app/sidequest/index.html?demo=decisions&slide=1), press **Present**, then choose **Scenarios → Over budget**. Select **Why?** to inspect the decision and **Review requirements** to try another value.

On a slide, choose **Use a drawing…** to import a saved Linkboard model. In **Live decisions**, choose a Boolean result and required state for Continue or a side quest. **Recommend** highlights a route. **Restrict** blocks that route until the condition passes or the presenter selects **Override**. **Automatic** follows a transition from unmet to met while presenting. If several qualify together, Continue takes priority, followed by side quests in order. Backtracking remains available.

### Arranging slides

The list beside the slide editor adds, deletes and reorders slides. **＋ Slide** stays at the bottom of the list and adds one after the selected slide. Drag a slide to move it, or use the ⠿ grip with a finger or pen; **Alt+↑/↓** and **Move up / Move down** in the right-click menu do the same. ✕ deletes a slide, asking what to do with any side quests that leave from it.

Side quests travel with the slide they leave from and come back to whatever slide follows it. A detail path is tied to the slides it replaces: moving its start takes those slides along, and it rejoins after the last of them, so its end can never come before its start. A slide dropped among them is replaced too. If they are all moved elsewhere, the detail path becomes an ordinary side quest. Slides inside a side quest can be reordered within it.

Drag the edge between the list and the slide to resize the list; double-click it for the usual width. A wider list indents side quests further, and once there is room each detail path sits beside the slides it replaces. All other slides fill the width.

![A wide slide list with a detail path beside the slide it replaces](docs/screens/wide-slide-list.png)

![Dragging a slide up the list, with its side quest coming along](docs/screens/arrange-slides.png)

### Choosing the next slide

A box on a slide can decide which slide comes next. Select a dropdown on the slide and choose **Next slide** in the bar beside it, then pick a slide for each option. **＋ New slide** makes one, and **＋ A new slide for each** makes the rest, each leading back to the main path. **Anything else** is the slide's normal Continue, used for options without a slide of their own. While presenting, the **Next** button names the slide the current choice leads to, and the clicker, keyboard and audience window follow it.

Yes/no boxes work the same way with **On** and **Off**, as do Conditional text and a Text display fed by a dropdown. In **Details → Live**, **Next slide chosen by** also offers boxes from other drawings in the deck, so an answer given early can steer a later slide. The map draws each path with its option's name. This sits alongside Recommend, Restrict and Automatic: a restricted Continue still holds until its condition is met.

![A dropdown choosing the next slide, with a slide picked for each option](docs/screens/choose-next-slide.png)

Slides referencing the same drawing share inputs and running timers. Choose **Original diagram** on a slide to show the static drawing while keeping the run. The separate audience window receives the current values. Presentation HTML includes a copy of the logic and saved scenarios. Each new presentation starts with the drawing defaults.

### Values shared by every slide

A value is something the whole presentation shares: a name, a number, a choice or a yes/no. **{ } Values** above the slide (in **⋯** on a phone) lists them, each with a default.

- **Show it** in any text, plot data or speaker notes by typing its name in curly brackets, such as `{Price}`. Typing `{` offers the names. Renaming a value updates every slide.
- **Set it** on a slide with the **Values table** layout (one choice on its own becomes large answer buttons), with a button, or as a slide opens. Buttons and opening values are under **Live** in Details. A button can also open another slide.
- **Link a diagram** in a box's Details. A slider, number, switch, dropdown or text box has **Shared value**, and moves with it both ways. Any other box has **Save result as**, so other slides can use what it works out.
- **Choose the next slide** with it, under **Next slide chosen by** in Details.

While presenting, a value holds until something changes it. The defaults are not touched. **Reset to defaults** can be a button on any slide (press twice) and is always in the presenter's **⋯** menu. Both can be undone. Stopping and starting again, or reloading, keeps the values; closing the tab clears them. A handout uses the values from the talk.

**Hide this slide**, in the slide's **⋯** or right-click menu, leaves it out of the talk, the numbering, the timing and handouts. Open it from the presenter's **⋯** menu, search or a button; Next then returns to where you were, and the audience window keeps showing the previous slide. Hidden is not private: an exported file still contains the slide.

Two examples to open: *A quote that updates as you talk* and *A quiz that adapts to the answers*.

![A client's requirements with the price worked out below](docs/screens/shared-values.png)

![The hidden slide that works out the price](docs/screens/shared-values-workings.png)

## Floorplan

Open [Floorplan](app/floorplan/index.html) from the app switcher. Choose **Whole floor** to explore a furnished example or use **File → Create plan** to name a copy, a blank floor or a single room. Split a floor into rooms and merge adjacent areas to make L-shaped rooms. Browse the catalogue to place furniture, equipment, doors and utility connections. Press **Space** to rotate a part or drag its rotation handle for finer angles.

### Floor shape

Choose **Floor shape**, or double-click an outside wall, to change the outside of the floor. Drag out from a wall to add a rough part such as a porch or a wing. Then click any dimension and type its size: width, depth, or the offset along the wall it joins. **Tab** goes on to the next dimension. Drag a part to slide it along its wall, or drag a handle to change one side. Parts can join other parts, which makes L, T, U and stepped shapes.

Doors, windows, services and drawn walls stay fixed to the wall they are on, and furniture in a part moves with it. A part drawn over a door keeps the wall that door is in. **Wall between** closes a part off from the floor, or opens it up again. On a floor with rooms it makes the part a room of its own. Layout checks list anything left outside the new shape.

![A porch joined to the floor, with its width, depth and offset](docs/screens/floorplan-shape.png)

### Walls

Choose **Wall** in the dock (or press **W**). Drag to draw one wall, or click from corner to corner to draw a run. Walls straighten to 45° steps, and their ends snap to other walls, to the outside wall and into line with other corners. Type a length while drawing and press **Enter** to place it exactly. Reaching another wall, pressing **Esc** or clicking the last point again finishes the run. On a floor with rooms, a wall drawn right across a room divides it into two.

Select a wall to see its length and the clear space on each side. Drag it sideways to move it: corners stay joined and neighbouring walls stretch. Drag a round handle to stretch or turn it. **Detach** moves one wall without the walls it meets. Length and thickness can be typed in the bar beside it.

Doors and windows snap into drawn walls and the outside wall, slide along them, and move with them. **＋ Door** and **＋ Window** beside a selected wall add one in the longest clear stretch. Removing a wall removes its doors and windows.

![A wall selected in Floorplan, showing its length, the space on each side and its end handles](docs/screens/floorplan-walls.png)

Plans save in the current browser on this device. Existing prototype layouts are available under their original names. Use **File → Download backup** to transfer a plan and **File → Open backup** to import a separate copy. **File → Recovery copies** also opens a separate copy.

## Plotline

Open [Plotline](app/plotline/index.html) from the app switcher to work on data. Open or paste a table, add columns by formula, filter, summarise or combine tables, and plot the result. Every change is a step you can edit later, and the file you opened stays as it was. Plots can be added to any presentation in Side quest, which then follows them. See [docs/PLOTLINE.md](docs/PLOTLINE.md).

![Plotline with a table on the left and its plot on the right](docs/screens/plotline.png)

## Partlist

Open [Partlist](app/partlist/index.html) from the app switcher to review a parts list. Open a CSV or Excel export, or a STEP assembly, and go through it line by line. Picking a line lights its part in 3D, and picking a part finds its line. It adds up cost, mass and lead time, finds what does not match the model, lists what to buy, and compares revisions. Lists can be shown in Side quest. See [docs/PARTLIST.md](docs/PARTLIST.md).

![Partlist with an assembly on the left and its 3D model on the right](docs/screens/partlist.png)

## Guidebook

Open [Guidebook](app/guidebook/index.html) from the app switcher to write instructions and guides. A guide is a map: steps down the main path, side quests beside them, and the text inside each box. Readers get a page where side quests stay folded until they are opened. Any Markdown file opens as a map of its headings, and a guide is saved as ordinary Markdown. See [docs/GUIDEBOOK.md](docs/GUIDEBOOK.md).

![Guidebook with the map of a guide on the left and its page on the right](docs/screens/guidebook.png)

## Development

Edit the templates and JavaScript in [src](src). Each app has its own index template, stylesheet and source modules. The build expands `/* @inline … */` markers in order, including shared drawing geometry, wiring checks, storage and attachment management. Keep all generated pages in sync with the source.

```sh
python3 build.py
python3 build.py --check
```

The build uses Python's standard library. The browser tests use Node 22 and Playwright. They serve the generated pages through an isolated browser route and use a fresh browser profile. No development server or personal drafts are needed.

```sh
npm ci
npx playwright install chromium
node tests/regression.cjs
node tests/mobile.cjs
node tests/floorplan.cjs
node tests/walls.cjs
node tests/floor-shape.cjs
node tests/decisions.cjs
node tests/scenarios.cjs
node tests/back.cjs
node tests/interface.cjs
node tests/backdrops.cjs
node tests/dropdown.cjs
node tests/choose-slide.cjs
node tests/values.cjs
node tests/plot-engine.cjs
node tests/plots.cjs
node tests/plotline.cjs
node tests/plotline-layout.cjs
node tests/plot-links.cjs
node tests/plot-fit-column.cjs
node tests/bom-engine.cjs
node tests/partlist.cjs
node tests/partlist-screens.cjs
node tests/guidebook.cjs
node tests/engineering.cjs
node tests/arrange-slides.cjs
node tests/chance-engine.cjs
node tests/chance.cjs
node tests/ranges-engine.cjs
node tests/ranges.cjs
node tests/attack-engine.cjs
node tests/attack.cjs
node tests/routing.cjs
node tests/guidance.cjs
node tests/live-examples.cjs
node tests/places.cjs
python3 tests/test_documents.py
```

Set `CHROME_PATH` to use an existing Chromium installation. GitHub Actions runs the build check and browser tests on pushes and pull requests, and builds, installs and tests the Windows app.

## Saving to the server

When the pages come from `serve.py`, the button beside the name saves the open document to the server and keeps sending each change. Any other device on the same network can then open it from **Open…**, with its pictures and 3D models. Work is always saved in the browser first, so a lost connection only delays the sending. If two devices change the same document, you choose which version to go on with and the other is kept as a copy. The server has no log-in, so everyone who can reach it can open, change and delete these documents.

The Windows app has the same button, and can also save to files.

## Recovery and backups

Linkboard **Share → Recovery copies** and Side quest **Export → Recovery copies** open a previous save as a new document. The local store keeps up to five copies per document in IndexedDB, including the latest and up to four earlier points. Deleting a draft leaves its history available until you choose **Forget history**. Clearing site data removes both drafts and recovery copies. Download backups for independent storage.

If a save fails, use **Download backup** before leaving the page. Retry after freeing storage. Linkboard offers drawing JSON. Side quest offers editable HTML and also has **Export → Portable backup (JSON)**. Both Side quest formats include locally attached files. A hosted viewer link still requires access to its site.

**Attachments and storage** in Side quest's Export menu and **Presentation attachments** in Linkboard's Share menu show attachment sizes and references from saved decks and recovery copies. The inventory flags missing files and files with no saved references. It leaves unused files intact.

## Revisions and change reviews

Choose **Revisions** in Linkboard to save a named snapshot with an author, a note and optional release status. Autosave continues on the working drawing. Select a thumbnail to compare it with the draft, or select any two versions in the menus. Try **New → Revision comparison** for a sensor module example.

- Pan and zoom either drawing. **Overlay** aligns both versions using the drawing coordinates. Click a change to focus it. Search by name, signal or pin. **Layout changes** hides or shows cosmetic edits in the change list.
- Green means added, red removed, amber modified and blue layout only. Comparisons use stable IDs and confirmed signal paths. The connected components list is a starting point for engineering review. New and cleared checks reflect unaccepted findings recorded at capture time.
- **Restore** records a backup revision before replacing the working draft. **Branch** copies the selected version into a new drawing. Marking a release records a label, without an approval workflow.
- **Generate change review** opens an editable Side quest deck on the same host. It contains frozen diagrams and a searchable comparison. Export it as HTML for offline use.

Named revisions live in IndexedDB for this browser and origin, separately from recovery copies. Use the same host name to find them again. Browser data removal clears them. Drawing exports include the current drawing only. The review export includes the selected versions' visible drawings and change details. The REST draft adapter does not synchronise history.

## What it does

- **Boxes**: 16 shapes (rectangle, rounded, pill, ellipse, diamond, hexagon, parallelogram, triangle, cylinder, document, note, IC/chip, connector, gear, person, breakout) in 12 colours. You can name them, add notes and key/value properties, and resize them.
- **Nesting**: drag a box fully inside another to nest it, or use the inspector's *Inside* field. Containers can be collapsed. Connections to hidden children re-route to the collapsed box, and several of them merge into one "N links" line.
- **Venn diagrams**: select two to eight shapes and choose **Convert to Venn** beside the selection, in the right-click menu or in Find. Colours mix where the shapes overlap. Click **＋** in an overlap to name it, and double-click a name to change it. Shapes that lie apart are brought together. Members still move and resize one by one, and the names follow. **Separate Venn** in the right-click menu turns them back into ordinary boxes. On a Side quest slide the diagram looks the same, and double-clicking an overlap names it there.
- **Connections**: solid, dashed or dotted lines, with no arrow, a one-way arrow or a two-way arrow.
- **Bus lines**: a straight backbone with boxes hanging off it on either side, like a CAN bus, power rail or timeline.
  - Draw one with the Bus line tool (`L`), then click ＋ beside it to drop a new box right next to the line.
  - Drag the line to move it, and its end grips to lengthen it. Each end can be plain, terminated, an arrow, a dot, or a **device**: a box at the end that the line runs into, such as a master controller or gateway, optionally with the terminator built in.
  - In signal view each drop's conductors tee into the matching backbone conductors.
  - Trees (T-branches) and Ys remain available by choosing Elbow or Curved for a multi-end connection.
- **Routing** ([docs/ROUTING.md](docs/ROUTING.md)):
  - Elbow routes avoid boxes and settle one lane apart. Crossings get line jumps.
  - Exit sides are chosen by trying them, and a repair pass reduces crossings. Connections sharing a corridor are put in lane order, so they don't cross on the way in or out.
  - Connection names, signal names and pin labels move along their route when their usual spot is covered by a box, another label or another line.
  - Routes stay put until something they touch moves, and they are saved with the diagram.
- **Steering the routes by hand**:
  - Drag any run of a selected elbow route; dragging an end run pulls a bend into it. A hand-edited route is kept exactly, and its ends follow when boxes move.
  - Draw **routing channels**, which attract connections, and **keep-outs**, which nothing may cross.
  - Pin the side a connection leaves from or arrives at, and add pin labels at each end.
  - Curved and straight routes take bend points.
- **Trace signal.** Select a connection or box and choose a conductor. The matching lanes light up across branches, shared ports and mapped connector pins. Try **New → Trace a signal**. Select the controller and choose SDA, then preview either path at J2. Enter the same pin ID in the two J2 fields to save a join. Use different IDs for independent paths. Pin IDs are local to a box and can join differently named conductors across ports. Without explicit pins, the same unambiguous signal name on the same assigned port carries through. A shared name alone only offers a preview. **Clear** ends the trace.
- **Connection types (signal bundles)**: a connection has a type such as `I2C` (SCL, SDA) or `Sensor Connection` (5V, GND, RX, TX). The canvas shows the name, a signal count and a line weight. Hovering lists the signals. Clicking the name fans the line out into one labelled line per signal, and the **Signals** toolbar button does this for every connection.
- **Signals on the canvas.** Right-click a connection for everything about its signals. Right-click one lane of a fanned-out bundle, or its name, for that one signal.
  - **Signals carried**: tick off the ones this connection doesn't use, such as INT on a sensor that only wires SDA and SCL. On a bus, **Signals at one box** leaves a signal out of one branch only. Lanes that aren't carried aren't drawn, traced or checked.
  - **Direction**: each signal is out, in, both, power or ground, seen from the connection's first end. Built-in connection types come with directions already set (UART TX out, RX in; SPI MISO in…). A fanned-out lane shows its flow with an arrow, and the name it has at each end: the first box's TX is the other box's RX, shown as `TX→RX`.
  - **Breakouts**: **Add breakout here** puts a breakout on a bundle, splitting it into two connections. Draw connections from the breakout's other side to split signals off. For example, a Sensor Connection (5V, GND, RX, TX) arrives, then 5V and GND go on to the power rail and RX and TX go on to the UART. Conductors join by name through a breakout (5V to 5V, `+5V` to `5V`, TX to TX). Double-click a breakout to see its wiring, cross-wire one signal or stop it there. A breakout is also in the shape palette, and **New breakout here** is on the canvas menu.
  - **Nets**: a net is everything electrically joined, across connections, connectors, shared ports and breakouts. Rails and ground (5V, 3V3, GND, VBUS…) are one net wherever they appear. Click a signal's name to highlight its net, and double-click to name it. Every conductor in the net takes the name, and conductors given the same name are one net. Right-click empty canvas → **Nets** lists them all.
- **Placing from Insert.** Drag a shape or part straight onto the drawing (into a container if you drop it in one). Or click it to place it in a free spot, ready to name. Press `B` to place several with repeated clicks, until `Esc`. Drag a connection type onto a connection to apply it.
- **Signals (single wires).** The **Signals** tab holds named wires that aren't part of a bundle, such as `IMU_INT`. Drag one onto a box, or click it and then click boxes. Each box shows a flag: `→ IMU_INT · INT1` drives it, `← IMU_INT · PA3` listens. On a box with ports it takes a free GPIO, so the MCU's interrupt input uses one of its GPIOs and counts against it. Click a flag to highlight every box on the signal, double-click it to set the pin, and right-click it for drive/listen, port, or removal. Right-click a box → **Add signal** too. Checks: a signal on only one box, two boxes driving it, nothing driving it, and a GPIO port over its limit.
- **Power rails as flags.** A rail is a signal of kind *rail*. Its flags sit on the top edge of each box on it: filled where the box makes the rail, outlined where the box runs from it. Click a flag to highlight every box on the rail. Right-click a box → **Add rail flag** to put one on by hand. Right-click a flag → **Draw as lines instead** to draw lines from the box that makes the rail to every box on it. Right-click a line → **Show as flags** does the reverse. Use flags for anything that reaches so many boxes that lines would only clutter the drawing: rails, reset, enable, sync. Checks: a rail that nothing makes, and a rail made by two boxes.
- **Board overview from an Altium release** ([docs/ALTIUM.md](docs/ALTIUM.md)). **New → From an Altium release…** reads the release ZIP: its IPC-2581 output and the BOM spreadsheet in the same assembly folder. It also reads a Protel or WireList netlist (`.NET`) with a BOM (`.xlsx` or `.csv`).
  - **Folding.** Parts that only support a chip are folded into it: decoupling caps, pull-ups, RC filters, threshold dividers, ESD and TVS diodes, crystals, LEDs, terminations and test points. Parts the BOM marks as not fitted are left out.
  - **Boxes.** What's left is chips, connectors, regulators and transistors, each a box.
  - **Values.** Each box shows what its folded parts set. An eFuse's UVLO/OVLO divider becomes *Runs at 9.06–32.4 V*, a feedback divider becomes the regulator's output voltage, and a crystal becomes its frequency.
  - **Flags and lines.** Rails are flags. Lines run only along the power chain, from a supply to the regulator it feeds. A signal that reaches four or more boxes is a flag; the rest are lines grouped by the boxes they join.
  - **Details.** Double-click a box for the sums and the folded parts.
  - **Updating.** Importing a newer release keeps your layout and your choice of flags or lines for each net.
  - **Example.** **New → Board overview example** loads an example release.
- **Palettes**: built-in connection types for Power, Communications, Signals, Mechanical (gear mesh, couplings, bolted joints, bearings and so on), Fluid & Thermal, and Project (then, depends on, verifies, delivers, assigned to and so on). You can also add custom types. Every connection type a diagram uses is copied into the diagram, so exported files are self-contained.
- **Logic tracking** ([docs/CHECKS.md](docs/CHECKS.md)):
  - Boxes carry hidden *ports* (type, direction, voltage, address, capacity).
  - Connections attach to ports and are checked: families, voltage, two supplies, nothing driving a line, address clashes, capacity and CAN termination. Problems are flagged with ! and listed under **Checks**.
  - Nets are checked too: two outputs driving one net (TX wired to TX), a net nobody drives, two rails joined (5V to GND), a net with two names, and a signal that stops at a breakout.
  - Boxes that can take a connection light up green while you drag it.
- **Parts library**: about 25 built-in parts with their ports already tagged, plus your own: **＋ New part** in the Parts tab makes one from scratch (shape, colour, size, ports, properties), ✎ edits it, ⧉ starts one from a built-in part, and **Save as new part** turns any box into one. Export and import the library as JSON.
- **Alignment**:
  - Dragged boxes snap level with connected boxes (green guide) and to other boxes' edges and middles (blue guide). Dragged runs snap to take out a kink or to sit one lane from their neighbour. Hold Alt to drag freely.
  - Align, distribute, row and column for a selection.
- **Routing settings**: corner radius, lane spacing, lead-out length and how strongly corners are avoided.
- **Plan**: start dates, a schedule worked out from Then, Depends on and Verifies links, a timeline with the critical path, weekly workload per person, and percent-done roll-ups on containers.
- **Export**: PNG (1–4×), PDF (A4, A3, Letter or fit), print to vector PDF, SVG, and interactive HTML. Each can include a title block and legend, in light or dark colours.
- **Project fields**: each box can have an owner, hours, a status and a due date. Containers show the hours of everything inside them, and **Summary** breaks the hours down by person and by status.
- **Legend**: click a connection type to highlight its connections and dim the rest.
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
| double-click breakout | See and change its wiring |
| click / double-click a signal name | Highlight its net / name the net |
| right-click a connection or lane | Signals carried, direction, nets, add a breakout |
| `Del` | Delete the selection (a container is deleted with its contents) |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Ctrl+D` | Duplicate |
| arrow keys | Nudge (hold `Shift` for larger steps) |
| `E` | Expand or collapse the selected connection's signals |
| `F` | Fit to screen |
| `Esc` | Clear the selection, a net highlight or the breakout wiring, and return to the select tool |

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

**Presentations.** A gallery of example talks (an introduction to Linkboard and Side quest, two design reviews, teaching, business review, data story, onboarding, pitch, update) and your own presentations. Examples never change: the first edit makes your own copy, and any presentation can be duplicated to experiment safely.

**Building a talk.** Side quests are stubs (extra slides, back to the next one) or detail paths (the in-depth version of the next slides, taken instead of them). Click, double-click or right-click anything to edit it; choosing a transition previews it. Slides take pictures (with background removal), interactive plots of CSV and Excel data (error bars, fits with their numbers, outliers, views to step through; the audience window follows) and diagrams drawn in Linkboard, which stay linked so every save in Linkboard updates the slide.

**Data viewers.** Slides that hold more than the screen and are browsed while presenting: **Signals** (bytes or a logic-analyser capture decoded as I2C, UART or SPI, with pan, zoom, search and waypoints), **Messages** (saved protobuf data decoded against its `.proto`, searchable), and **Document** (PDFs, local STEP models with rotation and measurement, or a hosted Altium release). Stubs from a questions hub return to the hub.

**Plots from data.** Open a CSV or Excel file, paste cells, pick a file from the `data/` folder on the server, or read a curve off a picture. Say which column is X, Y1, Y2 or an error, choose one of 36 graph types drawn from your own data, then fit curves and mark outliers. See [Plots from data](docs/SIDEQUEST.md#plots-from-data).

**Engineering reviews.** Slides for formulas with sliders, sequences and timing against a deadline, weighted trade studies, parts lists in 3D and requirements that check themselves. Pointing at a part lights it in every view on the slide, and a plot can replay the run-up to a moment while the diagram shows what each part measured. See [Engineering reviews](docs/SIDEQUEST.md#engineering-reviews).

**Timing.** Every slide has a time (typed, rehearsed, or guessed), so the main path and each side quest show what they cost. Rehearse to time each slide; set a time for the talk and the presenter view says when you will finish and which side quests still fit. Export a handout of the talk as given: the route on the map, the slides in order, and the side quests not taken as an appendix.

**Wire it yourself.** A diagram slide can be presented without its connections: drag from box to box to wire it, then Check marks each wire and counts what is missing. Choose Connectivity, Engineering or Expert grading in the inspector.

**Fast travel.** While presenting, G (or a pinch) shrinks the slide into its card on the map; choose any slide and the camera dives into it. Stepping onto or off a side quest rises briefly to the map, lights up the quest's region and names it (deck setting: off, side quests, or every step). The map has a backdrop drawn from the deck (20 styles, from islands and a circuit board to a knitted jumper, most with small movements) with named side-quest regions and soft edges.

**Both apps:**

- **Copy and paste.** Ctrl+C, Ctrl+X and Ctrl+V go through the system clipboard, so boxes copied in Linkboard paste into a Side quest slide and the reverse. Right-click or long-press for the same commands.
- **Tablets.** Pinch to zoom. Long-press opens the right-click menu.
- **Pens.** The barrel button is a right-click, and the eraser end deletes what it touches. A resting palm is ignored while the pen is in use.

## Engineering budgets and viewer links

Open `/?example=budget` to try a sensor module with illustrative loads. Choose **Tools → Engineering budgets** and switch from typical to maximum power to see the drawing exceed its limit. The optional canvas badges show the selected quantity. You can also enter individual values under **Engineering values** in a box’s inspector.

- Paste tab-separated cells into the grid. Use a single number or three ascending values such as `4 / 28 / 80 mA`. The headers give the default units. Costs default to GBP. USD, EUR, AUD and NZD are available. Changing the currency relabels amounts after confirmation without converting exchange rates. Power uses an explicit value first, then voltage times current.
- A group row holds limits. Totals count each leaf once. Blank means unknown and zero means no load. Current totals require a common rail. Assign supply roles to distinguish independent sources at the same voltage. Data rates are simple sums without scheduling or protocol overhead.
- Add a finding under **Evidence** on a box or connection. The optional file stays in IndexedDB on this browser and origin. Removing a reference retains the file for older revisions. Choose **Share → Download with evidence** to include all referenced files in a portable JSON archive. **Open file** restores it as a fresh drawing. This archive contains the current drawing and attachments only. **Create summary slides** sends totals and finding text to Side quest. It omits evidence files.

In Side quest, add a diagram and one or more viewer slides. In Details → Diagram choose **Link viewers**. Select a box, connection or signal, choose the viewer and confirm the suggested destination. Adding a link enables Explore mode. During the talk, click a diagram item to open the linked view. Use **↩ Diagram** in the viewer to return and pin a diagram item. A new PCB comparison moves the matching link to the top when you pick a linked part or net.

STEP links can focus individual bodies, assembly groups or saved camera views. Captures support channels and time ranges. Protobuf links use message positions. Review links after changing source data. For linked drawings, save the deck and use **Viewer links** on the corresponding Linkboard item in the same browser and origin. Standalone decks carry their own slide links.


### Cascaded DC supplies

Open `/?example=distribution` for the 48 V example, or choose **Budgets → Power rails** on a blank drawing. Add a supply, then add regulators using **From rail** to select each input. Select a row to see the devices and downstream regulators drawing from that output. **+ Device** adds a load to the selected rail. The planner creates boxes and tagged connections on the canvas. Use **Existing boxes** to assign roles to a diagram drawn by hand. Power connections run from the upstream supply to the downstream consumer. Taps share an output.

You can also start on the canvas. Right-click or long-press a box and choose **Power rail**, or select it and use the **Power rail** dropdown under its name. Choose **Use as supply** on an unconnected box to define the first rail. **Use as regulator** lets you select its input and enter output ratings. For a device, choose the rail by name and voltage, then enter the load in the inspector. A power value takes precedence over current. Shift-select several device boxes to connect them in one operation.

Changing rails updates the drawing and the budget together. On a shared connection only the selected branches move. For connections with pin mappings, endpoint labels, explicit bus geometry, edit the wiring on the canvas. **Disconnect power** leaves the box and its budget values in place. Undo reverses a batch assignment in one step.

**+ Estimate** supports two ways of budgeting for incomplete parts lists. **Whole rail** includes devices and downstream converter inputs. For a 150 mA estimate and 110 mA of known demand, 40 mA remains unallocated. If demand rises above 150 mA, the larger known value wins and the editor flags the difference. **Unspecified items only** always adds the estimate to the known demand. Remove an estimate when the list is complete. Estimates follow the same min / typical / max rules as devices.

The example uses 90% switching efficiency, 80 mA for the MCU, 30 mA for sensors and a 150 mA whole-rail estimate on 3.3 V. These values are illustrative.
Use **Exclude** for a connection that should be omitted from the power model. Each supply or converter box represents one output. A device can have several independent inputs on the same box.

- **Supply** sets the voltage and optional output current limit.
- **Switching** divides downstream watts by the efficiency fraction and input voltage to obtain input amps. **Linear** draws the output current from its upstream rail. Both add any separately specified idle current. Leave idle current blank if already included in switching efficiency.
- **Load** inherits the upstream voltage. Enter current directly or set explicit power in the main grid. Power takes precedence. Min / typical / max selects the corresponding entry at every stage, with a fixed efficiency per converter.
- **Show on canvas** displays demand on the power connections and output utilisation and losses below the converters. The regular power budget sums end loads and converter losses once. The rail review lists supply and regulator outputs individually.
- Unassigned loads, loops, mismatched voltages and multiple feeds into a regulator flag an incomplete model. The estimate assumes steady state. It does not simulate dropout, startup, thermal derating or load sharing.

### Shared power buses and devices with multiple rails

Open `/?example=power` for a sensor with separate logic and analogue supplies, alongside I²C, CAN controller and PWM connections.

- **View → Power connections** hides or shows power wiring and power badges for the current view. Budgets still include every input. Image exports follow the current view. Reopening the drawing restores visibility.
- **Routing → Shared power buses** groups compatible automatic routes with the same source, output port and power type. This setting is stored in the drawing. Hand-routed connections stay separate. Click a bus to select a branch for editing. The bus label counts wired devices' demand. An unallocated estimate appears on the regulator instead.
- Select a connected device and choose **+ Power input**, or select a rail in the budget planner and choose **+ Existing device input**. Name each input, select the upstream rail and enter current or power. Each input accepts a single value or min / typical / max. Click an input to edit or disconnect it.
- Each input has its own connection and appears on its rail. The main grid edits the first input's electrical values. The device's wattage includes all inputs. Currents on separate rails stay separate. Cost and mass count once. Each additional input needs its own dedicated edge.

### Reviewing links

Select a viewer slide in **Link viewers** to review matches by reference, part number, net or channel. Uncheck any unwanted suggestions and select **Link selected matches**. When exploring a diagram, a traced signal offers linked destinations along that path. Select a PCB item, STEP body, channel label or message to prioritise its diagram links. A unique match gives a return button. Multiple matches remain selectable in the return menu. Check links after changing a model, capture or message order.

### Operating profiles, power flow and battery runtime

Open **New → Battery duty cycle** or `?example=runtime` for an illustrative 48 V system. In **Budgets → Power rails** choose **Edit profiles**, or select a connected device and edit just its inputs.

- **Base** uses the original estimates. Sleep, Startup, Normal and Peak each allow a separate value per input and per rail estimate. Leave a cell blank to inherit Base or enter 0 for off. Bare numbers are mA. Device inputs also accept power such as 50 mW. Minimum, Typical and Maximum still select within each range. Whole-rail estimates remain floors, so include a sleep estimate when appropriate.
- Choose **Width by current** or **Width by power** and **Show on canvas**. Switch modes above the drawing. Width follows a fixed logarithmic scale with a cap, so compare exact amounts using the labels. Shared buses show the combined flow. Expanded signal lanes retain their usual width. The ordinary budget grid edits Base.
- **Battery runtime** stores capacity and cycle times per incoming supply. Wh is direct. Ah or mAh uses the selected source voltage. Usable energy divided by time-weighted source power gives hours, including regulator idle currents and losses. Startup runs once per repeating cycle. For continuous operation put time in only one row. Overloads are flagged and incomplete active modes prevent an estimate. Voltage, idle current and efficiency are fixed across modes. No discharge curve or cut-off simulation is included.
- Saved drawings keep the estimates and battery settings. The current canvas overlay is a view option. Power rail summary slides include the selected profile and saved battery cycle estimates.

### Reusable subsystems

Open **Parts → Subsystems**, choose **CAN interface**, then click the canvas to try the built-in example. Place inside an expanded box to nest the new subsystem.

1. Select a container with contents or Shift-click several boxes. Choose **Save subsystem** in the inspector, or the right-click menu. Multiple top-level boxes get a container in the saved copy. Your drawing stays unchanged.
2. Review the external connections. The optional port setting creates missing ports for tagged links with a single endpoint inside the selection. Internal signal branches of shared buses stay connected. If a power source is outside, reconnect the consumers after placement.
3. Name the subsystem and save it. Click its entry under **Parts → Subsystems**, then click to place an independent copy. The copy includes nested boxes, ports, properties, notes, internal wiring, signal definitions and pin mappings. Evidence attachments stay with the source drawing.
4. To revise a template, edit a placed copy and select its outer container. Choose **Save subsystem** and tick **Replace** to update future placements. Existing placements stay unchanged. Leave the box unchecked to make a variant.

The library is local to this browser and site. Use **Export library** and **Import** in Parts to transfer templates as JSON. Placed copies travel with the drawing even if the library is removed.


### Exploded architecture view, Follow the event, and automatic presentations

Open **New → Follow the event** or `?example=events` for a motor-control system with nested containers and two ready-to-play event sequences.

- **Exploded architecture view:** Select any container (even while collapsed) and choose **Explode view** in the inspector or right-click menu. Its contents spread out smoothly with dashed tethers back to the original footprint while external connections remain attached and routed. Saved coordinates and undo history are untouched; press `Esc` or **Collapse view** to return.
- **Follow the event:** Choose **Tools → Event walkthrough** to create or play sequences of Hardware, Firmware, Bus/Comms, and Actuation steps. Each step highlights the active component and animates a travelling signal pulse along the routed connection. Works in view-only HTML exports too (`Space` plays/pauses, `←`/`→` steps, `Esc` closes).
- **Automatic presentation generation:** Select a container and click **Present subsystem** (or **Share → Generate Side quest presentation**, or **Create slides** from an event sequence) to open an editable, morphing Side quest deck covering system context, subsystem components, progressive connection layers, event steps, and review checks.


### Revision time machine, 3D STEP explode/compare, and analogue waveforms

- **Revision time machine:** Open **Revisions** in Linkboard (`/?example=revisions`) and click **Time machine** to scrub or animate chronologically across all saved snapshots and the working draft, with release markers, live engineering change deltas per step, and one-click jump to side-by-side comparison.
- **STEP exploded assemblies & 3D comparisons:** In Side quest, a STEP document slide now includes an **Explode** slider in the 3D toolbar (grouping multi-body components by assembly node and saving the explode state inside saved views) and **Compare with earlier STEP…** in the side panel for side-by-side, taken-away (red ghost), added (green ghost), and body-by-body diff inspection.
- **Analogue & mixed-signal waveforms:** In Side quest **Signals** slides, choose **Analogue** to synthesise continuous traces (`ramp`, `pulse`, `damped`, `sine`, `ripple`, or raw numeric samples), or import a CSV capture with float columns—digital `0/1` and analogue channels render together on a shared timebase with auto-scaled Y axes and hover readouts.


### Interface definitions, Alternative designs, Review annotations, Templates & Shared storage

- **Interface definitions:** Manage reusable connector pinouts (built-in JST-GH I²C, DB9 CAN, SWD 10-pin, M12 Power+CAN, plus custom interfaces) with **Find → Interface library** and apply them directly to any box or connection in the inspector to populate ports, signal bundles, and pin mappings.
- **Alternative designs:** Select any container box to create and switch between named internal **Variants** in the inspector without duplicating the drawing; external connections stay attached and automatically remap.
- **Design review annotations:** Attach Questions, Decisions, and Risks to any box or connection in the inspector. Unresolved items show as clickable pins on the canvas, and **Review → Turn open items into Side quest slides** generates an interactive Questions Hub deck.
- **Side quest review templates:** Open **Presentations** in Side quest to bootstrap a **PDR**, **CDR**, **TRR**, or **ECO** review deck, or save any open presentation as a reusable custom template.
- **Shared REST / Postgres storage server:** Run `python3 server/storage_server.py --port 4210` for a shared REST backend (`/api/drafts`, `/api/parts`, `/api/interfaces`, `/api/revisions`, `/api/assets`) with PostgreSQL schema in [server/schema.sql](server/schema.sql) and zero-dependency SQLite fallback.


### Engineering exports, visible ports, type inheritance & scale navigation

- **BOM & Netlist exports:** Under **Share → Data**, export a grouped **BOM (CSV)** (part numbers, quantities, costs, mass, power) or a **Netlist (CSV / JSON)** covering all nets, per-signal pin mappings, ports, single-wire signals, protocol settings and physical cable properties.
- **Visible edge ports & per-signal pin mapping:** Turn on *Show port names on boxes* in the diagram inspector to draw interactive port pins along box edges (drag from a pin to connect directly to that port). Edit per-signal pin mappings (`From → To`) and physical properties (cable, length, gauge, connector, shield) in the connection inspector.
- **Type inheritance, protocol parameters & logic-voltage checks:** A connection type can extend another connection type to inherit its signals and protocol parameters (speed/bitrate, logic voltage, gear ratio, torque). Non-power ports accept a *Logic V* domain (e.g. `3.3`, `5`), and **Checks** flags logic-level mismatches.
- **Scale, navigation & layered auto-layout:** Press **M** (or **View → Minimap**) to pan with a live minimap; press **Ctrl+K** (**Find**) to jump to any box, net, signal, connection type or review item; filter by perspective (**Electrical**, **Power**, **Communications**, **Mechanical**, **Project**, or isolate a subsystem); **Drill down** into any container with a breadcrumb bar and boundary external boxes; enable **Auto-resize** on containers; and run **Routing → Auto-layout** (left → right or top → bottom) on the whole diagram or a single container.


### Shared server, importers, collaboration & project views (M3–M5)

- **Unified server & role-based share links:** [serve.py](serve.py) mounts the `/api/*` storage endpoints (drafts, Side quest decks, parts, interfaces, revisions, assets, and role-enforced share links for `viewer`, `commenter`, and `editor`). Uses zero-dependency SQLite by default; switching to and testing against a live PostgreSQL instance is tracked on the roadmap.
- **Threaded review replies:** Design review notes (Questions, Decisions, Risks) support multi-user reply threads in both the inspector and the Design Review dialog.
- **KiCad & Mermaid importers + Altium §7b helpers:** Choose **New → Import KiCad / Mermaid…** to import KiCad `.net` S-expression netlists or Mermaid flowcharts (with nested subgraphs) straight into an auto-laid-out diagram.
- **Side quest builds, video & radial key-point menu:** Enable `builds` on a slide for step-by-step reveals while presenting; attach `.mp4`/`.webm` clips on Document slides; press **K** while presenting to open the radial key-point jump ring.
- **Real-time multi-tab collaboration, PM views & rich box visuals:** Open the same drawing in two tabs for live LWW sync and presence cursors; open **Summary → Swimlanes** or **Traceability** for owner lanes and Requirement → Design Block → Test coverage; add Markdown notes, icons, and risk/health badges to boxes, plus gear-ratio validation on Mechanical links.


### Standalone hardware & review features (M6)

- **Before / After image wipe slider (Side quest):** Choose the **Before / After** template to compare two images (thermal shots, scope captures, board rework) with a draggable vertical or horizontal wipe bar, mirrored live to the audience window and exported offline.
- **MCU firmware resource consumption (Linkboard & Side quest):** Open **Firmware resources…** on any chip box in Linkboard (or choose the **Firmware** template in Side quest) to inspect Flash partitions (`Bootloader`, `Slot 0`, `Slot 1`, `NVS`, free headroom), RAM usage, and compilation size breakdown parsed from GNU linker `.map`, Zephyr `rom_report.json` / `ram_report.json`, or `bloaty` CSV/TSV — plus baseline build-to-build growth diffs (`+Δ / −Δ` per module).
- **Live CAN capture (CANable USB & MQTT → Protobuf):** Side quest includes browser-native WebSerial `slcan` parsing (`parseSlcanFrame` for classic & CAN FD/BRS) and an MQTT-over-WebSocket subscriber (`connectMqttGateway`) that decodes incoming CAN/MQTT protobuf payloads against the slide's `.proto` schema.
- **Connector pinout & cable harness sheet (Linkboard):** Open **Summary → Harness & Pinouts** to inspect connector pin-face tables and wire-by-wire cable schedules (with printable HTML export), plus `importCableHarnessJSON()` ready for direct design-suite cable builder integration.
