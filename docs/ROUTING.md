# Connection routing

How Linkboard decides where a connection goes, and how a person overrides it. Most of the rules were taken from the module drawing generator's router (`module-drawing-generator/docs/routing-rules.md`, now in `robot-cable-planner/apps/module`). That router was tuned against real hand-drawn sheets. Its lessons are cited below as **MDG §n**.

All of the code is in `app/index.html`, in the "connection routing" section.

## The search

Elbow routes use A* on a sparse, orthogonal grid. The grid has a line at:
- every obstacle's margin
- every zone edge
- every lane beside an existing connection
- the midpoint of any wide gap

A route is the cheapest path through that grid. Each rule is a **price** inside that one search (MDG §7, §9: *say what a thing costs, do not wall off the sheet*).

| Cost | Value | Why |
|---|---|---|
| Corner (`BEND`) | 40 px | Keeps routes simple without forbidding a corner that saves a crossing. |
| Crossing another connection | 70 | A crossing is allowed but not free. |
| Running on top of another connection | 6 per px | Close to forbidden: two lines on top of each other read as one. |
| Running within one lane (`LANE` = 10 px) of another | 1.2 per px | Parallel connections settle about one lane apart by themselves, with no separate lane pass (MDG §4). |
| Inside a **routing channel** | × 0.35 | Connections that pass nearby are drawn in. A channel well out of the way is ignored (MDG §14). |
| Within 20 px of a **keep-out** | 1.5 per px | People route around a keep-out, not along its edge. |
| Through a box or a keep-out | blocked | A box that contains either end of the connection is not an obstacle. |

## How a connection leaves a box

- It leaves straight for a 16 px lead-out before it may turn, and it never turns straight back across that face (MDG §1–2).
- Several connections on one side each get their own slot. Slots are ordered by where each connection is heading, so they don't cross on the way out. A bundle fanned out into its signals reserves the width of all its lines.
- **Exit sides are tried, not assumed** (MDG routing study, rule 1). Each loose end tries its two likely sides and keeps the cheapest complete route. Each branch of a bus tries all four sides and joins the tree from the cheapest.

## Bus lines

A bus line is its own route mode, built for one backbone with many boxes hanging off it: a CAN bus, a power rail, a backplane, a shaft with parts on it, or a timeline with tasks off it. It is the default for any connection with more than two ends.

- **The backbone.** It is horizontal or vertical (Auto, Horizontal or Vertical in the inspector). Auto picks the direction in which the boxes spread furthest.
- **Its position.** It is chosen to keep the drops short and clear of every box: the candidates are just clear of each box, mid-way between boxes, and the median centre. Drag the selected line to move it. **Auto position** gives the choice back to the app.
- **Its length.** It runs 36 px past the outermost drops. Drag the end grips to lengthen it; it can never be shortened past a drop. **Fit length to boxes** resets it.
- **Drops.** Each box drops from the side that faces the line, from its centre, straight onto the backbone. Moving a box slides its drop along the line.
- **Line ends.** Each end is set on its own: Plain, Terminated (CAN-style cap), Arrow, Dot, or **Device**. A device is a box at the end of the line, such as a master controller, gateway or end node: the line runs straight into the side facing it (or ends above it and drops in, if the box is not level with the line). Choosing Device adds a new box named Controller there, ready to rename; the drop-down beneath picks any box on the line instead, and moves it level with the line just past the end. Tick **Terminator built in** when the device terminates the bus; a small cap then marks it where the line meets the box. A line drawn or created with a Communications tag starts out terminated at both ends.
- **Arrows on drops.** None, Into boxes (every box except the first end of a connection that was converted), or Both ways.
- **Signals.** The backbone splits into one conductor per signal. Each drop's conductors tee into the same conductors on the backbone, with a dot at each tee.

**Making one, or adding to one:**
- the **Bus line** tool (`L`): drag to draw a backbone, which starts with no boxes
- click a **＋** beside the selected line: a new box appears right next to the line at that spot, in the shape and colour picked in the palette, ready to be named. If that spot is taken, the box slides along until it fits.
- **＋ Above / Below** (or **Left / Right**) in the inspector: adds a box after the last one on that side
- drag from any box's edge dot and release on the line
- select several boxes and choose **Put boxes on a bus line**
- choose **Bus line** in any connection's Route control

Adding a box fixes the line where it is, so a new box never moves the line.

### Trees and Ys

For a branching connection that is not a straight bus, choose **Elbow** or **Curved** on the bus instead. Elbow draws a trunk between the two furthest ends, with T-branches and junction dots. Curved and Straight draw a Y from one hub. Drag a junction dot to place the split yourself; double-click it to give it back to the router.

## Stability (MDG §10)

- **Routes stay put.** A connection is routed again only when:
  - its ends moved
  - a box now covers its path
  - a zone near it changed
  - its own settings changed

  Moving one box therefore changes only that box's connections. A group dragged together keeps its internal routes, which shift with it.
- **Routes are saved** in the diagram (`layoutCache`), so a reload or an exported file shows exactly what was drawn.
- **Hand edits win.** Dragging a run of an elbow route stores that connection's corners (`edge.path`). From then on it is drawn exactly as left. When a box moves, its end run moves with it and the next run stretches; nothing else changes. Dragging an end run pulls a bend into the line. **Reset to automatic** discards the hand route.
- **Tidy all routes** routes everything afresh but keeps hand edits. It is the one action that may move routes nobody touched.

## Settings and alignment

- **Routing settings** (the diagram's details panel): corner radius, lane spacing, lead-out length, and how strongly corners are avoided (the corner cost). Changing a setting routes everything afresh; hand edits are kept.
- **Snapping** follows MDG `align-guides.js`:
  - a dragged box snaps level with a box it is connected to, so the line runs straight (green guide)
  - its edges and middle snap to other boxes' edges and middles (blue guide)
  - a dragged run snaps to the level of either end, which takes out the kink, or to one lane from a parallel run (amber guide, labelled with the gap)
  - hold Alt to drag freely
- **Align, distribute, row and column** for a selection, as MDG `arrangeObjects`. A container moves with its contents.

## Repair pass (MDG §16)

Connections are routed one after another, so the first one placed knows nothing about those that follow. Once every route exists, the connections with the most crossings are routed again with everything else in place:
- up to 12 connections per round, for 2 rounds
- a new route is kept only if it crosses less

Hand routes are never re-routed.

## Lane order

The routes are placed one after another, so two connections sharing a corridor can end up on the wrong sides of each other and cross on the way in or out. After the repair pass, each group of parallel runs is put in order:
- **Where a run turns, it takes the lane on that side.** At each end of a shared stretch, the run that turns off first takes the lane on the side it turns towards, so it doesn't cross its neighbours. Up to six runs are ordered exactly; larger groups are ranked.
- **Only inner runs move.** Lead-outs never do, and lanes keep their spacing: the runs swap the lanes they already had.
- **It is kept only if it helps.** The new order is kept only if every moved run stays clear of boxes and keep-outs and lands on no other line, and the drawing has fewer crossings than before.

Hand routes and buses are never reordered.

## Labels

Tag names, signal names and pin labels are placed after the routes. Each one is scored against:
- boxes
- labels already placed
- other connections' lines

The usual spot (the middle of the longest run) is kept whenever it is clear, so a clear drawing looks the same as before. When it is covered, the label moves to a clear spot along its own route, or just beside it. A fanned-out bundle's signal names move together as one block, and its tag name stays beside the lanes rather than on them.

## Breakouts

A breakout is a bar. Connections use its two long faces, so the bundle arrives on one face and its parts leave from the other.

## Not done yet (compare MDG §8 and §15)

- **Not every crossing is equal.** A crossing on a connection's way out of a box costs more in MDG (§15). Here every crossing costs the same.
- **No exact clearance check.** Parallel spacing is encouraged by cost, not enforced.
- **Labels can still collide with each other in very dense areas.** A label takes the least covered spot it is offered, which is not always a clear one.
- **No corridor planning.** Groups of connections are not reserved a track in destination order before routing (MDG routing study, rule 4). The repair pass and lane order cover most of what that would give.
