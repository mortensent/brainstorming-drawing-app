# A tablet and a laptop together

Connect the two by Bluetooth, see which presentations are the same on both, and present from either. The laptop shows the
slides on its whole screen. The tablet is the presenter's view, with notes, timing, the next slide and the points still
to come in grey, and it can move the slides and draw. No network is needed.

## Connecting

1. On the tablet, open Side quest and choose **Connect to laptop…** from ▾ beside **Present**.
2. On the laptop, open Side quest in the Windows app and choose **Connect to tablet…** from ▾ beside **Present**.
3. The first time, pair the two as the screens describe, then choose the tablet on the laptop. It is remembered.

The name of the other device then stands beside **Present** on both. Tap it to come back to the list. For twelve hours
the two connect again by themselves, also after a change of app, until **Disconnect** is pressed.

## The same on both

The list shows each presentation: *Same on both*, *Only on the laptop*, *Newer on this tablet* or *Changed on both*.
**Sync** brings one into step and **Sync all** every one that has a clear newest version, from either device.

- The device that is behind gets it from the server. If it cannot, it comes over Bluetooth.
- What would take more than a minute over Bluetooth goes over Wi-Fi: the tablet starts a network of its own for as long
  as it takes, and the laptop joins it and then goes back to its own. If that fails, Bluetooth is used.
- When both have changed, **Choose…** asks which one both should have. The other is kept as a copy.
- After a drop it goes on by itself, and attachments that arrived whole are not sent again.

The server keeps up to 20 earlier versions of a document.

## Presenting

Press **Present** on either, as always. The other one joins. **Esc** on either ends it on both.

- Whichever was touched last leads: the slide, points, values, ink, the scratchpad, the map and 3D models follow.
- The version of the device that starts is shown. If the other one lacks it, a small one is sent at once. For a large one
  the talk starts anyway, and a button says how long sending takes. Work of its own on the other device stays as it is.
- On the laptop the usual bar comes when the mouse moves. **Turn off tablet** in it makes the laptop ignore the tablet
  at once, and both go on by themselves. **Turn on tablet** brings the tablet to the slide the laptop is on.
- If the connection drops, both carry on. When it is back, the one that was used last is right, and the other follows.
  If either app was closed, it takes the talk up again once it is open.
- Timing and the handout are kept on the tablet. A hidden slide opened on one is not shown on the other.

## How it works

`src/sidequest/two-devices.js` holds the rules, `TWIN` in `init.js` is what the rest of Side quest asks, and
`device-files.js` sends presentations. `src/shared/link.js` carries lines of JSON over Bluetooth, and
`link-join.js` gets the two connected.

- **Both run the whole presentation.** Only what changes goes across: a slide change is about 100 bytes, and the camera
  of a 3D model about 200. The laptop reads the model itself.
- **Whoever was touched last leads.** A touch sends `lead` with a number that goes up. Only the leader sends its state,
  so nothing echoes. Every two seconds the leader says where it is, and a follower that is somewhere else asks for
  everything `again`.
- **The tablet works out values, dice and timers** while the two are connected. The laptop sends each input that was
  changed on it. An answer that was on its way before the last change does not undo that change.
- **One calls, the other joins.** The device where Present was pressed sends `start` with the fingerprint of its version.
  The other answers `showing` once it has the slides up, or `need` with what it lacks. Until then each is on its own.
- **Both know both lists.** Each sends a line for every presentation: fingerprint, server version, attachments, and what
  the two last had in common, which tells who has changed. The tablet keeps the queue of what is to be synced.
- **States are not queued.** Of a slider, a camera or a laser dot only the latest is sent. Slides, points and ink are
  sent in order.

`WifiLane.java` and `desktop/wifi-lane.js` are the two ends of the Wi-Fi network. Its password and a one-time key go
over Bluetooth, and nothing is taken from a connection that does not begin with the key. `ServerLink.java` gives the
Android app the document server. It allows plain `http` only to names that end in `.ts.net`.

## Tests

`node tests/twin.cjs` runs two real Side quest pages with a simulated radio, a simulated Wi-Fi network and the real
server. `desktop/test/app.cjs` (part `talk`) runs the Windows app against a stand-in tablet, and `desktop/test/lane.cjs`
the Wi-Fi end of the laptop. No test uses a real radio, or a real Wi-Fi network started by a tablet.
