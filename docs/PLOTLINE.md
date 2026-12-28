# Plotline

Plotline is the app for data: open it, change it, plot it, and come back to it later. It is served at `/plotline/` and listed in the app switcher. Presentations in Side quest can use any plot made here and keep it up to date.

![Plotline with a table on the left and its plot on the right](screens/plotline.png)

A **project** holds tables and the plots made from them. The graphs are tabs along the top. The table of the graph on show is always beside it, with each column in the colour of its line. Everything saves as you go, in this browser.

## Finding your way

- **One row of tools follows what you click.** Click the graph for its type, error bars, fit, outliers, comparisons and labels. Click a cell for the table's tools, a heading for that column's role and tools, or a line for its name, colour and style. A coloured line marks the side the tools belong to.
- **The table's name** opens the list of tables, with **＋ Add data…** at the end. **⋯** beside a table, or a right-click, has the rest. **1 change ▾** beside the name lists what was done to it.
- **Click an axis** to tick the columns on it, add a right axis, or set its title, scale and limits. Error columns come and go with their column.
- **＋** beside the graph tabs makes another graph of the same table. Choose what goes on each axis and see it before you make it. The table and the other graphs stay as they are.
- **Overview** shows every table once, with its graphs beside it. Double-click a graph to open it. An arrow appears only where a table was turned into a new one, such as a spectrum or a summary. Click the arrow to open that step.
- Click the graph tab on show for its menu. Double-click a tab to rename it.
- **Run 1 | Run 2** buttons over the graph, set up under **Compare → Switch between tables**, show the same graph from another table and change nothing.

## Getting data in

Open or drop a CSV or Excel file, paste cells from a spreadsheet, type in a new table, pick a file from the `data/` folder on the server, or read a curve off a picture. **＋ Add data…**, under the table's name, adds more to the same project.

## Changing data

The numbers you opened are never overwritten. Each change is a **step**, listed under **changes ▾** above the table. Untick a step to turn it off, or click it to edit, move or take it out. The tools below appear when you click the table. When the file changes, the steps run again on the new numbers.

| Step | What it does |
| --- | --- |
| **＋ Column** | A new column from a formula, such as `[Torque] * [Speed] * pi / 30`. The result shows while you type. |
| **More → Fit as a column** | What a fitted curve gives at every row, ready for any formula. See below. |
| **Filter**, **Sort** | Keep or leave out rows by a range, a name or a test. |
| **Summarise** | One row for each group, with the mean, SD, median, lowest, highest, total or count. The SD becomes error bars. |
| **More → Combine with another table** | Add another table's rows underneath, or its columns alongside, matched by a shared column. Values between readings can be interpolated. |
| **More → Fill gaps**, **Even steps along X** | Bridge missing readings, or read every column at regular steps. |
| **More → Frequency spectrum** | Amplitude against frequency (FFT with a Hann window). |
| **More → Columns into rows**, **Rows into columns**, **Swap** | Change the shape of the table. |
| Typing in a cell | Kept as a step for a file. In a table made here the cell simply changes. |
| Right-click rows | Take them out, or keep only those. |
| Double-click a heading | Rename it. Later steps and the plots follow. **Unit**, beside it, converts units. |

Formulas can use `slope`, `area`, `smooth`, `total`, `change`, `prev`, `mean`, `sd`, `min`, `max`, `if`, `round`, trigonometry and more. The list is under **Functions**. Angles are in radians.

### A fit as a column

Fit a curve on the graph, then choose **Add the curve to the table** in the Fit window. The new column, such as `Torque fit`, holds the value of the curve at the X of every row, also where there is no reading. It is a column like any other, so formulas, filters and graphs can use it: `[Torque] - [Torque fit]` for the residual, `[Torque] / [Torque fit]` for a ratio.

- The message after adding it offers **Residual…**, and so does a right-click on its heading. Both open the formula filled in, to change as you like.
- The numbers are those of the curve on the graph, with its range, held numbers, weights, masked points and outliers left out. With a Group column, each group has its own curve.
- Change the fit on that graph and the column follows, with everything worked out from it. Taking the fit off the graph leaves the column as it was. If another graph shows the column, only the graph you changed gets the new curve.
- It starts as **Not used**, because the curve is on the graph already. Give it a role to draw it.
- **About this fit…**, on a right-click, fills in only the rows that were fitted, or keeps the curve when the fit on the graph changes.
- A filter added later changes the curve on the graph, but not the column, which was worked out before it. The Fit window says so and offers the curve as a new column.

## Several graphs from the same data

Under the table's name, choose **⋯ → New table from this one**. You get a copy with all its steps and a graph set up the same way, and you change it from there. **New table from the raw data** starts without the steps. To keep only some of them, click a step and choose **New table up to here**.

- A linked table has a ↳ and stands after the raw table, even when it was made from another linked table. New numbers in the raw table reach all of them.
- It is a full copy, so deleting a graph or a table never breaks the others.
- When two graphs share a table and a change would alter both, **only the graph on show changes**. It gets a linked table of its own. The message offers to change the others instead.
- A new column appears on the graph on show, and is left off the table's other graphs.
- When the table it was made from changes, a linked table keeps its numbers and shows an orange dot. **Update this table** brings the changes in and keeps the steps you added. The first table's **⋯** menu updates everything made from it.
- **Relink to…**, on the same menu, goes back to one shared table. Keep the changes made here, and the other graphs get them, or drop them.
- **Compare → Overlay** draws columns of other tables on the same graph, such as raw and filtered readings. The X columns must be the same kind and unit. Click a line drawn this way to name, colour or fit it, move it to the other axis, or take it off. It always shows what its own table shows.

## Plotting

The plot editor is the one in Side quest: see [Plots from data](SIDEQUEST.md#plots-from-data) for roles, graph types, fits, outliers, steps and reading lines. Point at the plot to find a reading's row in the table. **Labels → Source line** puts the file, its date and the test conditions under the plot, there and on slides. **Present or share** saves a PNG or SVG picture, the table as it stands, or a backup.

## All plots, and examples

**All plots and projects**, in the menu beside the project's name, shows every plot in every project as pictures, with a search over names, columns and graph types. Below them are finished examples. An example always opens as your own copy. **Keep a copy as an example** adds a project of yours to them.

## Using a plot in a presentation

- **Present or share → Add to a presentation** puts the plot on a new slide, or on the slide you came from. If the presentation is open in another tab, it appears there.
- In Side quest, **＋ Insert → Plot from Plotline** shows all your plots in the colours of that presentation.
- A plot on a slide follows the one in Plotline: change it here and the slide updates. Its place and size belong to the slide. Double-click it to edit it in Plotline, or choose **Edit only on this slide** to stop following.
- A plot made on a slide can **Move to Plotline**.
- The data is copied into the presentation, so presenting and exported files do not need Plotline.

## Where it lives

`src/plotline/` holds the page, the table (`grid.js`), the step windows (`prep.js`, with fits as columns), linked tables (`links.js`), the project and saving (`store.js`), the overview and new-graph window (`overview.js`) and the gallery. The step engine is `src/shared/plot-prep.js`. The plot editor and drawing are shared with Side quest (`src/shared/plot-*.js`).

A project is stored as `plotline.doc.<id>`, with a list in `plotline.index`. A data set keeps the text it was read with in `sheets` and its steps in `prep`, by sheet name. Tables over about 40 kB go in the browser's file store and travel inside backups. A linked table has its own steps and a `link` to the raw table and the one it was made from. A plot's lines from other tables are in `over`. A plot on a slide has `link: { doc, plot, v }`, where `v` is the version it was copied from.
