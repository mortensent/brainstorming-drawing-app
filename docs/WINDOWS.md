# Linkboard for Windows

One program with all six apps inside: Linkboard, Side quest, Floorplan, Plotline, Partlist and Guidebook. Nothing it needs is
fetched from the internet, so it works the same on a computer that is never online.

## Install

There are two downloads, for Windows 10 and 11 (64-bit):

| File | What it does |
| --- | --- |
| `Linkboard-Setup-<version>.exe` | Installs for you only, without administrator rights. Adds a Start menu entry, opens the five kinds of file by double-click, and updates itself. |
| `Linkboard-Portable-<version>.exe` | Runs without installing, for example from a USB stick. It does not update itself; **Check for updates** says when there is a newer one. |

The program is not signed, so Windows SmartScreen says "Windows protected your PC" the first time. Choose
**More info**, then **Run anyway**.

## Where your work is kept

Everything is saved inside the app as you work. The button beside the name says where else it goes, and changes it:

- **A file** (`.linkboard`, `.sidequest`, `.floorplan`, `.plotline`, `.partlist`, `.guidebook`). `Ctrl+Shift+S` picks one. From then
  on every change is written to it; `Ctrl+S` writes at once. Pictures and 3D models are inside the file, so it can be
  copied, mailed or kept in a shared folder.
- **The server**. Every change is sent there, and the same document can be opened on other computers and in the
  browser version. Without a connection the button says *waiting* and the changes go once the server answers.

`Ctrl+O` lists recent files and everything on the server. Files can also be dropped on the window.

If a document was changed in two places, the app asks which version to go on with. The other is kept as a copy.
A file is written beside the old one and then swapped in, so a crash cannot leave half a file.

## The server

The address is under the button beside the name, in **Server address…**. It starts as the address in
`desktop/package.json`. That server is only reachable over Tailscale, so the computer needs Tailscale running and
signed in to the same network. Leave the address empty to use files only.

The server has no log-in: anyone who can reach it can open, change and delete what is on it. Keep it on a private
network. Two things need it: documents on the server, and importing Altium releases in Side quest.

## For developers

```
python3 build.py && cd desktop && npm ci
npm run stage      # copies the built pages and the fonts to desktop/web
npm start          # runs it
npm test           # the file handling, then the app itself
```

`desktop/main.js` serves the pages from `app://linkboard/` and passes `/api/` on to the server. `desktop/files.js`
reads and writes files, and only those the person chose. `desktop/preload.js` is all that the pages can call; it is
used by `src/shared/places.js`, which the browser version shares.

The Windows job in `.github/workflows/test.yml` builds both downloads, installs the program, and runs the tests on the
installed copy. To release: raise `version` in `desktop/package.json`, push, wait for the run, then
`bash desktop/publish.sh`. Installed copies look for a newer version at start and every six hours, and install it when
they are closed.

## Together with a tablet

**Connect to tablet…** in the logo menu of any app links this computer to the Android app: it compares the documents on the two, brings them into step, opens one where the other left off, and lets the tablet drive the slides shown here. See [TWO-DEVICES.md](TWO-DEVICES.md).

## Bluetooth test

The logo menu has a **Bluetooth test** in the Windows and Android apps. It links a tablet to a laptop without a network,
keeps four sample slides together on both screens, and measures how fast the link is and how it recovers from a drop.

Pages cannot open this kind of Bluetooth connection, so a small program holds it: `desktop/helper/Bluetooth.cs`, built
into `LinkboardBluetooth.exe` by `desktop/helper/build.cjs` with the C# compiler that is part of Windows. `main.js`
starts it and passes lines of JSON through its pipes. On the tablet the same is done by `BluetoothLink.java`. Both use
the service `9ae6350d-ff5e-4ade-b04f-3350c2e5d2e4`. The messages themselves are in `src/shared/link.js`.

`node tests/link.cjs` runs both ends against a simulated radio, and the `tablet` part of `desktop/test/app.cjs` runs the
app against a stand-in for the helper. The build machine has no radio: there the installed app only has to say so.
