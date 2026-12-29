# A tablet and a laptop together

Connect the two by Bluetooth, in any of the five apps. See which documents are the same on both, go on with one on the
other device, and present from either. No network is needed.

## Connecting

1. On the tablet, press the logo at the top left of any app and choose **Connect to laptop…**.
2. On the laptop, do the same in the Windows app and choose **Connect to tablet…**.
3. The first time, pair the two as the screens describe, then choose the tablet on the laptop. It is remembered.

In Side quest it is also in ▾ beside **Present**. The name of the other device then stands in the top bar on both. Tap it
to come back to the list. The connection stays when either one changes app. For twelve hours the two connect again by
themselves after a break, until **Disconnect** is pressed. With several windows open on the laptop, one of them has the
connection: the one where you last chose **Connect to tablet…**.

## The same on both

The list shows the documents of every app: *Same on both*, *Only on the laptop*, *Newer on this tablet* or *Changed on both*.
**Sync** brings one into step and **Sync all** every one that has a clear newest version, from either device.

- The device that is behind gets it from the server. If it cannot, it comes over Bluetooth.
- What would take more than a minute over Bluetooth goes over Wi-Fi: the tablet starts a network of its own for as long
  as it takes, and the laptop joins it and then goes back to its own. If that fails, Bluetooth is used.
- When both have changed, **Choose…** asks which one both should have. The other is kept as a copy.
- After a drop it goes on by itself, and attachments that arrived whole are not sent again.

The server keeps up to 20 earlier versions of a document.

## Going on with it on the other device

**Open on the laptop** (or **on the tablet**) in the list opens a document there at the same place: the same part of the
drawing or plan, the same slide, graph or line. If it is not the same on both, it is synced first. **Open here** fetches
what the other one has open. The other device changes to the right app by itself.

While both have the same document open, each change goes across as soon as it is saved. Work on both at the same moment
is not mixed: the list then says *Changed on both* and asks which one to keep.

## Presenting

Press **Present** on either, as always. The other one joins, also from another app. **Esc** on either ends it on both.
The laptop shows the slides on its whole screen. The tablet is the presenter's view, with notes, timing, the next slide
and the points still to come in grey, and it can move the slides and draw.

- Whichever was touched last leads: the slide, points, values, ink, the scratchpad, the map and 3D models follow.
- The version of the device that starts is shown. If the other one lacks it, a small one is sent at once. For a large one
  the talk starts anyway, and a button says how long sending takes. Work of its own on the other device stays as it is.
- On the laptop the usual bar comes when the mouse moves. **Turn off tablet** in it makes the laptop ignore the tablet
  at once, and both go on by themselves. **Turn on tablet** brings the tablet to the slide the laptop is on.
- If the connection drops, both carry on. When it is back, the one that was used last is right, and the other follows.
  If either app was closed, it takes the talk up again once it is open.
- Timing and the handout are kept on the tablet. A hidden slide opened on one is not shown on the other.

### Look first, then show

**Look first** on the tablet lets you go to other slides, the map or values without anyone seeing it. The laptop stays
where it is. A bar on the tablet says which slide is on show, with **Show** to put yours up, and a way back to theirs.
On the slide that is on show, points and ink go across as usual. The handout and the timing only count what was shown.

## A parts list on one, its 3D model on the other

In Partlist, right-click the model's name or press ⋯ beside it, and choose **Show it on the laptop** or **Show the list on
the laptop**. Picking a line lights its part on the other screen, and picking a part finds its line. OK, a question or a
change needed can be marked on either. It also works with two windows on one computer: see [PARTLIST.md](PARTLIST.md).

## How it works

All in `src/shared`: `pair.js` compares documents, syncs them and hands them over, `device-files.js` sends them, `link.js`
carries lines of JSON over Bluetooth, and `link-join.js` gets the two connected. `src/sidequest/two-devices.js` holds the
rules for a talk, and `TWIN` in `init.js` is what the rest of Side quest asks.

- **The connection outlives the page.** Each app is a page of its own. The native side holds the connection for up to 15
  seconds between two pages, and the next page takes it up with `resume` and says hello again.

- **Both run the whole presentation.** Only what changes goes across: a slide change is about 100 bytes, and the camera
  of a 3D model about 200. The laptop reads the model itself.
- **Whoever was touched last leads.** A touch sends `lead` with a number that goes up. Only the leader sends its state,
  so nothing echoes. Every two seconds the leader says where it is, and a follower that is somewhere else asks for
  everything `again`.
- **The tablet works out values, dice and timers** while the two are connected. The laptop sends each input that was
  changed on it. An answer that was on its way before the last change does not undo that change.
- **One calls, the other joins.** The device where Present was pressed sends `start` with the fingerprint of its version.
  The other answers `showing` once it has the slides up, or `need` with what it lacks. Until then each is on its own.
- **Both know both lists.** Each sends a line for every document: fingerprint, server version, attachments, and what
  the two last had in common, which tells who has changed. The tablet keeps the queue of what is to be synced.
- **States are not queued.** Of a slider, a camera or a laser dot only the latest is sent. Slides, points and ink are
  sent in order.

`WifiLane.java` and `desktop/wifi-lane.js` are the two ends of the Wi-Fi network. Its password and a one-time key go
over Bluetooth, and nothing is taken from a connection that does not begin with the key. `ServerLink.java` gives the
Android app the document server. It allows plain `http` only to names that end in `.ts.net`.

## Tests

`node tests/twin.cjs` runs two real pages with a simulated radio, a simulated Wi-Fi network and the real
server. `desktop/test/app.cjs` (parts `talk` and `carry`) runs the Windows app against a stand-in tablet, and `desktop/test/lane.cjs`
the Wi-Fi end of the laptop. No test uses a real radio, or a real Wi-Fi network started by a tablet.
