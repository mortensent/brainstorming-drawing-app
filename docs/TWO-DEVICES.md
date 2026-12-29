# Presenting from a tablet on a laptop

The laptop shows the slides on its whole screen. The tablet is the presenter's view, with notes, timing, the next slide
and the points still to come in grey. Either can be used: the slide, the points, values, ink, the scratchpad, the map
and 3D models stay the same on both. The two are linked by Bluetooth, so no network is needed.

## To use it

1. On the tablet, open a presentation in Side quest and choose **Present with a laptop…** from ▾ beside **Present**.
2. On the laptop, open Side quest in the Windows app and choose **Show the tablet’s slides…** from ▾ beside **Present**.
3. The first time, pair the two as the screens describe, then choose the tablet on the laptop. It is remembered.
4. When both say **Ready**, press **Start presenting** on either.

**Esc** on the tablet ends the talk for both. On the laptop it asks first. Notes, questions and timing stay on the
tablet: their keys do nothing on the laptop. A hidden slide opened on the tablet is not shown on the laptop.

If the connection drops, both carry on. When it is back, the one that was used last is right, and the other follows.
If the tablet's app was closed, connect again and choose **Carry on from there**.

## The same version on both

The two compare a fingerprint of the presentation. If they differ, the one that is behind asks the server. If it cannot
get the new version there, both screens offer to

- send it from the other device, with the time it takes,
- or use the older version on both for this talk. The newer one stays as it was.

When both have changed, neither is overwritten: choose which to use for this talk. If sending would take more than a
minute over Bluetooth, Wi-Fi is offered first. The tablet starts a Wi-Fi network of its own for as long as it takes, and
the laptop joins it and then goes back to its own. Bluetooth stays connected meanwhile. Attachments that arrived whole
are not sent again after a drop.

The server keeps up to 20 earlier versions of a document, so that either device can also get the older one there.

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
- **States are not queued.** Of a slider, a camera or a laser dot only the latest is sent. Slides, points and ink are
  sent in order.

`WifiLane.java` and `desktop/wifi-lane.js` are the two ends of the Wi-Fi network. Its password and a one-time key go
over Bluetooth, and nothing is taken from a connection that does not begin with the key. `ServerLink.java` gives the
Android app the document server. It allows plain `http` only to names that end in `.ts.net`.

## Tests

`node tests/twin.cjs` runs two real Side quest pages with a simulated radio, a simulated Wi-Fi network and the real
server. `desktop/test/app.cjs` (part `talk`) runs the Windows app against a stand-in tablet, and `desktop/test/lane.cjs`
the Wi-Fi end of the laptop. No test uses a real radio, or a real Wi-Fi network started by a tablet.
