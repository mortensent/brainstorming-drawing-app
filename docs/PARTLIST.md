# Partlist

Partlist is the app for parts lists (bills of materials): open one, review its assemblies line by line beside the 3D model, see what to buy, and compare it with the last revision. It is served at `/partlist/` and listed in the app switcher.

![Partlist with a motor drive unit: the assembly on the left, its 3D model with one part lit on the right, and that part's review below](screens/partlist.png)

## Getting a list in

- **A file.** Drop a CSV or Excel file on the page, or paste cells. Exports from CAD, Altium and stock systems are read as they are: notes above the headings are skipped, and nesting comes from a level column, an item number such as `1.2.3`, or indented names. When a heading is not recognised, **Set the columns first…** lets you say what each one is.
- **A 3D model.** A STEP assembly on its own becomes the list, with its sub-assemblies and how many there are of each part.
- **By hand.** Type it in, a line at a time.
- **See the example** opens a motor drive unit with its 3D model and a few mistakes to find.

Dropping a STEP file on a list that is already open attaches it as that list's model.

## The assembly

The table shows assemblies with their parts indented under them. Click a cell and type to change it. Drag a line to move it, or right-click it for the rest: add a part inside, move it out a level, mark it as not fitted, duplicate or delete.

An assembly adds up its parts for cost and mass, and takes the longest lead time among them. A figure typed on the assembly itself is used instead, and you are told when it disagrees with its parts. Totals for the whole list are along the top, and say how many lines have no cost or mass.

| Key | Does |
|---|---|
| ↑ ↓ ← → | Move between cells |
| Enter, or start typing | Change the cell |
| Space | Mark the line OK, or take that back |
| ? | Ask a question about the line |
| ! | Say a change is needed |
| Alt+↑ ↓ | Move the line |
| Alt+← → | Move it out or in one level |
| Ctrl+Enter | New line below |
| Ctrl+K | Find a part or a command |
| Ctrl+Z, Ctrl+Y | Undo, redo |

## In 3D

Pick a line and its parts light up in the model while the rest fades. Pick a part in the model and its line is found. An assembly lights everything inside it. X-ray, Explode, Section and Measure are above the model.

Lines are matched to the model by part number and name. **Change**, beside **In 3D**, sets one by hand.

A line with a material but no mass gets one worked out from the volume of its part and the density of the material. These masses are shown in grey. They come from the drawn shape, so use the weighed figure when you have it.

The model stays in the browser that opened it. **Backup** carries it to another device.

### On a second screen

Press the window button beside the model's name, or double-click the name, to give the model a window of its own. Drag it
to another screen; it opens there again next time. The list then has the whole of the first window. Picking a line
lights its part there, and picking a part finds its line here. **OK**, **Question** and **Change needed** can be marked
in both, and undo covers both. **Show it here**, or closing that window, puts the model back.

With a tablet connected, the model or the list can be on that instead: see [TWO-DEVICES.md](TWO-DEVICES.md).

## Reviewing

**OK**, **Question** and **Change needed** are kept on each line, with remarks, and the bar along the top shows how far the review is. **To check** lists what looks wrong:

- the model has more or fewer of a part than the list, or a part the list does not have
- a line has no part number, quantity, cost or mass
- the lead time is longer than the limit you set
- one part number is used with different names, makers or prices
- an assembly's own figure disagrees with its parts

**Remarks** lists everything people have said.

## To buy

The same part used in several assemblies becomes one line, with how many are needed for the number of units you build and the spares you want. **Download CSV** saves it.

## Revisions

**Approve and keep…** keeps the list as it is now under a revision letter. **Revisions** then shows what has been added, removed and changed since, with the difference in cost and mass. **Compare with a file…** does the same with a list somebody sent you.

**Update from a file…** brings in a newer export. Reviews and remarks stay on the lines that did not change. A line marked OK that did change goes back to **Not reviewed**.

## In a presentation

- **Add to presentation** puts the list on a new slide, or on a slide of a presentation you have.
- In Side quest, choose the **Parts list** slide, then pick a list. While presenting, picking a line lights the part in 3D, and picking a part finds its line. The audience window follows.
- The slide follows the list in Partlist. The presentation carries its own copy, with the model, so it works on its own and in exported files.
- Total cost, mass, lead time and number of parts can become shared values, so a requirement can check them.

## Where it lives

`src/partlist/` holds the page: the list and saving (`store.js`), the table (`table.js`), the 3D model (`model.js`), the list and model on two screens (`screens.js`), the review panel (`panel.js`), the other views (`views.js`), and files, menus and keys (`shell.js`). Reading, adding up, checking, matching to 3D and comparing are in `src/shared/bom-core.js`, which Side quest uses too. The STEP reader and viewer are the ones Side quest uses (`app/sidequest/step/`).

A list is stored as `partlist.bom.<id>`, with a list of them in `partlist.index`. 3D models go in the browser's file store.
