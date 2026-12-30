# Linkboard on Android

Install the signed Linkboard.apk on your phone or tablet. Open the APK from My Files, review the Android installer prompt and install. Use a current Android System WebView. The manifest minimum is Android 7 (API 24). Older WebViews may lack browser features used by the editors.

## Back button

Back closes the top layer first: a menu, a dialog or the Notes page, then a presentation, the phone properties sheet or a side drawer. In Side quest it then returns from the scene view to the map. Only when nothing is left open does back return to the previous app page or leave the app.

## Drawing

- Tap the arrow by the title, then **New drawing**, for a blank drawing or an example.
- Tap **＋ Insert** and choose a shape, part or control. It is placed in a free spot. Drag to move it. Double-tap a box to rename it.
- Tap Connect, then tap the two boxes. Long-press for the context menu. Pinch with two fingers to zoom.
- The S Pen uses standard pen events. Touch events are ignored while drawing with a pen and briefly after pen movement. Button and eraser events depend on the tablet and WebView.
- Tap **Pen → Notes page** to write or sketch on a separate page for this drawing. The pressure reading shows what the WebView reports. Choose colour and width, try varying pressure, or switch to Eraser to remove whole strokes. Leave **Finger drawing** off for palm rejection. Enable it for a phone without a pen.
- In Notes, select **Pen**, hold the S Pen side button and touch a stroke to erase it. Release the button to write again. The Eraser button highlights when the side button is detected. A red ring marks tip contact on the page. Lift the pen and release the button before writing. Hovering alone does not erase. The diagram canvas keeps its context menu shortcut.
- **Done** returns to the diagram. Notes save with the draft and travel with JSON and standalone HTML. **Save PNG** exports just the handwriting on white. Notes do not appear on diagram image exports.
- Tap the green logo to switch to Side quest.

## Drawing over a diagram

Tap **Pen → Draw on the diagram**. Write directly over the diagram with the S Pen. For touch input, turn on **Finger drawing**. Use **Pan** to move the view, **−** and **+** to change scale, and **Pen** to resume drawing. The S Pen side button and **Eraser** remove ink without deleting components. **Done** returns to diagram editing.

The pen layer is fixed to diagram coordinates. It follows pan and zoom and stays in place when individual components move. Whole-diagram and current-view image exports include the ink. Selected-component exports omit it. **Clear** in Draw clears the overlay only. The separate Notes page is unchanged.

## Smart Ink in 1.8

1. In **Draw** or **Notes**, sketch two boxes and write MCU and GPS inside them. You can write first and draw the boxes afterwards. Join the box edges with an arrow and write CAN beside the shaft.
2. Tap **Smart Ink**, then drag around the sketch or tap **Convert all**. Wait for the Android handwriting suggestions. On desktop, enter labels in the preview.
3. Check the numbered shapes, names, suggested library parts, connection endpoints, direction and signal bundles. Uncheck anything you want to leave as ink. **Keep all ink** preserves a copy of the entire sketch.
4. Choose **As drawn** or arrange the new objects left to right or top to bottom. Tap **Convert**. Diagram undo restores the sketch in one step.

For nested components, surround smaller boxes with a larger outline. Writing belongs to the smallest enclosing shape. For a bus, draw a horizontal or vertical trunk and connect at least two boxes to it with separate perpendicular branches. Leave space between labels and outlines so the recogniser can separate them.

Wires can wobble, bend at right angles, stop a little short of a box or run into it. Arrowheads can be part of the same stroke or drawn separately. A line that reaches only one box is listed unticked as **Check the ends**. If a wire still appears as handwriting or a shape, set its type to **Connection / line** in the preview. The longest stroke becomes the wire, strokes near its ends become arrowheads and the remainder becomes its label. Choose the endpoints and direction, or **Not a connection** to revert.

If strokes are grouped wrongly, for example an arrow merged into a box outline, correct them in the preview on the left. Tap strokes to pick them, or drag a rectangle across several. Tap a row's **#number** to pick the strokes in that row. Then choose **Box**, **Wire / arrow**, **Label** or **Keep as ink**. Picked strokes leave whatever they were grouped into. A shape keeps its other strokes and is re-fitted to them, and wires re-attach to the nearest remaining boxes. **✕** clears the selection. A single stroke can't be split, so if one stroke draws both a box and an arrow, redraw it as two strokes.

For individual shapes, enable **Hold to straighten** under **Smart Ink**. Pause at the end of a stroke for about half a second. Lift the pen after a closed shape snaps to review it. Straight lines stay as ink until conversion.

## Pen mode in 1.10

The first S Pen contact in the diagram editor turns on pen mode. **Pen → Edit with the pen** turns it off or back on, and the choice is remembered. In pen mode, fingers pan and pinch, and the pen edits:

| With the pen | Result |
|---|---|
| Hover | Outlines the box or wire under the pen and shows its details |
| Line from a box to another box | New wire. Draw an arrowhead in the same stroke for direction |
| Line from a box onto a wire | Branches the wire to that box |
| V at the end of a wire | Adds an arrow at that end |
| Scribble over a box or wire | Deletes it. Undo restores it |
| Loop around boxes | Selects them. A loop that covers only part of a box adds a new shape over it, for Venn diagrams |
| Closed shape on empty canvas: circle, ellipse, rectangle, rounded rectangle, pill, diamond, triangle, hexagon or parallelogram | New box of that shape and size. The ends can miss each other or overlap a little. A nearly round shape becomes a circle. You can use several strokes, with up to two seconds between them |
| Drag any corner handle of a selected box | Resizes it. The opposite corner stays fixed, and the handle accepts touches a little outside the dot |
| Side button + tap | Context menu |
| Side button + drag | Lasso selection |
| Side button + drag on a selected box | Moves it at quarter speed |

Tap a box with the pen to select it, then drag it to move it. A pen stroke that starts on an unselected box is a gesture, so wires, loops and scribbles can start inside a box. A touch within a moment of pen use is treated as your palm and ignored.

**Handwritten review note…** in the context menu, or **✎** under Review notes in the inspector, opens a writing pad for a question, decision or risk on a box or wire. The strokes are kept with the note. On Android the handwriting is also converted to text, so notes remain searchable and export to Side quest slides.

When presenting in Side quest, a hovering pen shows a laser dot. Drawing with the pen leaves red ink that fades about three seconds after you lift the pen, without changing the slide. A pen tap still moves to the next slide, and the side button still opens side quests.

## Handwriting to text

1. In **Draw** or **Notes**, tap **To text** and drag a rectangle around one handwritten line. Strokes touching the selection are included.
2. On Android, the first selection requests the English handwriting model (about 20 MB). After the download, [Google ML Kit](https://developers.google.com/ml-kit/vision/digital-ink-recognition/android) recognises strokes on the device. If the download fails or you are using the browser, you can type the transcription yourself.
3. Correct the proposed text, especially part numbers. Select **Keep original ink** if needed. **Add diagram note** creates an editable note at the handwriting's position or at the centre of the diagram view when converting from Notes. **Cancel** keeps the strokes unchanged. Diagram undo reverses a conversion.

Drafts are local to this app on this device. To transfer a drawing, use **Share → Download JSON**, save with Android's document picker and open the file on the other device with **New (+) → Open file**. Use **Download with evidence** for linked evidence. Back up your work before uninstalling or clearing app storage. Local revisions remain on the originating device.

The editors and STEP resources ship in the APK. Online services, hosted viewers and collaboration require their own connectivity and server configuration. The local app origin is independent of a desktop server. Separate browser windows, printing and connected hardware depend on WebView support.

## Presenting with a laptop, and the server, in 1.48

Side quest can show its slides on a laptop with the Windows app and be the presenter's view: see [TWO-DEVICES.md](TWO-DEVICES.md). All six apps can now save to and open from the document server, as in the browser. The button beside the name of your work says where it is kept, and its menu has the server address. Android allows plain http only to Tailscale names (`.ts.net`); any other server needs https.

## One source for all platforms

Implement features in the shared source tree under src. The desktop pages and the Android bundle are generated by the same build. Keep platform differences in src/shared/platform.js and native plugins. Never edit the copied WebView pages directly. The Android build includes Linkboard, Side quest and Floorplan, apps.json and the STEP runtime. Keep the staging list in build.py current when adding runtime assets. Local demo exports are excluded.

Install Node 22, JDK 21, Android SDK platform 36 and Build Tools 35.0.0. Set JAVA_HOME and ANDROID_HOME. From the repository root run

```sh
npm ci
npm run android:apk
```

The debug build is android/app/build/outputs/apk/debug/app-debug.apk. For Android Studio run `npm run android:sync` first and open the android directory. Run `node tests/mobile.cjs` with Playwright Chromium installed for simulated tablet, phone, pen and export tests. CI compares the packaged HTML with the desktop pages.

## Signed updates

Run `npm run android:release` to produce android/app/build/outputs/apk/release/Linkboard.apk. The signing script expects android.p12 and android.pass in ~/.local/share/linkboard or the directory specified by LINKBOARD_KEYS. Keep a secure backup of both files outside source control. Never distribute them with the APK. Increment versionCode and versionName in android/app/build.gradle for releases. Use the same signing key and application ID to update in place. A debug build has a different signature.

### Automatic updates from 1.15

Install [1.15](https://programming.tail26ef5.ts.net:5100/linkboard-updates/Linkboard-1.15.apk) over an earlier release once. On launch and when resuming after an hour, Linkboard checks the private HTTPS release feed over Tailscale. If the connection fails, the editor still works offline and retries on a later resume. It downloads newer versions to private cache and checks the digest, package ID, version and signing certificate.

When the first update is ready, choose **Open settings** and allow Linkboard to install apps from this source. You can revoke this permission in Android settings. Choosing **Later** defers the reminder for a day. On Android 12 and newer Linkboard requests an unattended update after the app has been in the background for three seconds. When Android requires confirmation, open Linkboard again and choose **Update**. On older versions, confirm installation manually. A device that never opens Linkboard will stay on its installed version.

From 1.16, tap the app logo in any of the apps to see the installed version and choose **Check for updates**. This checks immediately, even if an automatic check recently ran. If an update is already downloaded, the button shows how to install it and reopens any required permission or confirmation prompt.

### Publishing on the release host

Increment the Android version code and version name and align the npm metadata. Run `npm run android:publish` on the Tailscale release host. The publish script checks the signed APK against the original 1.14 certificate and bundled web pages, copies the versioned APK to both download locations and atomically replaces `latest.json` last. Keep the original 1.14 APK in the download directory for signer verification. The private HTTPS feed is served from `~/mockups/linkboard-updates/` on port 5100. The original port 5104 remains available for manual downloads. A local build alone does not publish an update.
