# Guidebook

Instructions, guides and other text, written as a map and read as a page.

## Writing

- **A step** is a box on the main path. **A side quest** is a box beside a step. Press ＋ under or beside a box to add one.
- **Double-click** a box to write in it. On a touch screen, tap a selected box again. `Esc` or **Done** closes it.
- Every box has a name, one line that shows while it is folded, and its text.
- **Drag** a box to move it. Dropped beside a step it becomes a side quest; dropped in the left column it becomes a step.
- **Right-click** a box, or hold it on a touch screen, for the rest. *Use instead of this step* makes a side quest another version of its step: the reader switches between the two.

In the text, `/` at the start of a line offers steps, tick lists, warnings, tips, fold-outs, tables and code. Markdown works as you type: `#`, `-`, `1.`, `- [ ]`, `!` for a warning, `>` for a tip, `**bold**`. `Tab` puts a list item inside the one above it, and `Shift+Tab` takes it out. `Ctrl+K` links to another box or a web page.

## Reading

The main path is the page. A side quest shows its name and one line until it is opened, and leads back to its step. The line of dots at the top shows how far the reader is; the small orange dots are side quests. Ticks are kept in the reader's own browser and are not sent with the guide. **Clear all ticks** is in the menu beside the name.

## Markdown

**Markdown** in the bar shows the whole guide as text. It can be changed there, or replaced by a document of your own. A file can also be dropped on the window.

| In the file | In the guide |
| --- | --- |
| The first `#` heading | The name of the guide |
| The highest heading level below it | Steps |
| The level below that | Side quests of the step above |
| Lower levels | Headings in the text |
| A first line in *italics* | The line that shows while folded |

Links between boxes are written as links to their headings, so they also work on GitHub and in other readers. Nested lists, tables, code, fold-outs, warnings and pictures from the web are kept. A picture or file that is only named by its path shows as missing here, and its link is kept as it was.

Pictures cannot be added to a guide yet, other than by their web address.

## Where guides are kept

In the app, as with the others, and in one place outside if you choose: the server, or a `.guidebook` file in the Windows app. See [WINDOWS.md](WINDOWS.md) and [TWO-DEVICES.md](TWO-DEVICES.md).

## Source

`src/guidebook/`: `text.js` turns Markdown into a page and back, `model.js` has the guide and its file, `store.js` changes, undoes and saves, `editor.js` is the writing surface, `map.js` the boxes, `page.js` what a reader sees, `shell.js` the bar and the list of guides. Tests: `tests/guidebook.cjs`.
