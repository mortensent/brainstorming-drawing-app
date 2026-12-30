/* A guide to look at. The crawler and its figures are made up. */
const GuideExample = (() => {
  const SECS = {
  before: { t: 'Before you start', g: 'Five checks, two minutes, before the crawler leaves the bench.', md: `- [ ] The pipe wall is below **60 °C**
- [ ] Both probe heads are clean and move freely
- [ ] All four wheel modules turn by hand
- [ ] The tether has no cuts or kinks
- [ ] Someone else on site knows you are starting

> [!WARNING]
> The wheels are magnetic. Keep watches, bank cards and pacemakers at least 30 cm away.` },
  first: { up: 'before', kind: 'instead', t: 'First time out of the case', g: 'The same checks, with what to look for at each one.', md: `1. Lift the crawler by the two **grey handles**, never by the gantry.
2. Set it on the foam block so the wheels hang free.
3. Turn each wheel by hand. It should feel stiff but smooth. Grinding means grit in the bearing.
4. Slide each probe head side to side. It should glide and stay where you leave it.
5. Run the tether through your fingers from end to end and feel for cuts.

> [!TIP]
> The first time takes about ten minutes. After a week you will use the short list.` },
  power: { t: 'Power up', g: 'Battery in, hold the button, wait for green.', md: `1. Slide the battery in until it **clicks**.
2. Hold the power button for two seconds.
3. Wait for the status light to turn steady green, about 20 seconds.

Any other colour? See [what the status light means](#lights).

<details><summary>What happens in those 20 seconds</summary>

Each wheel module reports in, then the gantry finds its end stops. You will hear it move a few centimetres each way.

</details>` },
  lights: { up: 'power', kind: 'extra', t: 'What the status light means', g: 'Green is ready. Anything else is telling you something.', md: `| Light | Meaning | Do this |
| --- | --- | --- |
| Off | No power | Charge the battery |
| Amber | Starting | Wait 20 seconds |
| Red, blinking | A module is missing | Restart once |
| Steady green | Ready | Carry on |` },
  battery: { up: 'power', kind: 'extra', t: 'Battery care', g: 'Charge it overnight. Never leave it empty.', md: `- A full charge takes **four hours** and lasts about six hours of scanning.
- Store it half full if it will sit for more than a month.
- Below 0 °C, keep the spare inside your jacket.

> [!WARNING]
> Do not charge a battery that is swollen or dented. Mark it and set it aside.` },
  connect: { t: 'Connect the laptop', g: 'One cable, and the live picture comes up by itself.', md: `1. Plug the tether into the blue socket on the laptop dock.
2. Open the control program.
3. Wait for the live picture, then press **Take control**.

Others can watch at the same time. Only one laptop can be in control.` },
  net: { up: 'connect', kind: 'extra', t: 'Set the network address by hand', g: 'Only when the laptop cannot find the crawler.', md: `1. Open the network settings and choose the tether adapter.
2. Set the address to \`192.168.10.20\` and the mask to \`255.255.255.0\`.
3. Open the control program again.

<details><summary>Why this happens</summary>

The laptop usually gets its address from the crawler. Some company laptops block that.

</details>` },
  drive: { t: 'Drive to the weld', g: 'Slow and straight, then line the red dot up with the weld.', md: `1. Set the speed to **25 %** until you are clear of the edge.
2. Drive along the pipe, keeping the tether behind you.
3. Stop when the red dot sits on the weld.

> [!TIP]
> Turning on the spot scrubs the wheels. Make wide turns instead.` },
  slip: { up: 'drive', kind: 'extra', t: 'When the wheels slip', g: 'Nearly always dirt, water or thick paint.', md: `- Wipe the wheels and the pipe in front of them.
- Drop to 10 % speed and try again.
- Paint thicker than 3 mm weakens the magnets. Take another way round.` },
  wheel: { up: 'drive', kind: 'extra', t: 'Change a wheel module', g: 'Four bolts and one connector, ten minutes.', md: `You need a 5 mm hex key and a spare module. [Make it safe](#safe) first.

1. Undo the four bolts and hold the module as the last one comes out.
2. Pull the connector straight down.
3. Seat the new connector until it clicks.
4. Tighten the bolts in a cross pattern to **6 Nm**.
5. Power up and check for steady green.` },
  help: { up: 'drive', kind: 'extra', t: 'Still not moving? What to send', g: 'Four things that let someone help you quickly.', md: `- [ ] The serial number, under the left handle
- [ ] A photo of the status light
- [ ] The log: **File → Save log**
- [ ] What you were doing just before it stopped` },
  scan: { t: 'Run a scan', g: 'Mark the start, press Scan, and do not touch the tether.', md: `1. Press **Set start** with the red dot on the weld.
2. Type the length to scan.
3. Press **Scan** and watch the signal bar. It should stay above half.
4. When it beeps, check for gaps and press **Save**.` },
  probe: { up: 'scan', kind: 'extra', t: 'Change a probe head', g: 'Quarter turn, swap, quarter turn back.', md: `1. Press **Park** so the gantry moves to the middle.
2. Turn the collar a quarter turn left and lift the head out.
3. Fit the new head with the arrow pointing forward.
4. Run the 10 cm test plate before you go back to the weld.` },
  gantry: { up: 'scan', kind: 'extra', t: 'How the gantry keeps its speed', g: 'Why scan speed matters more than scan time.', md: `The picture is built from readings taken at even distances. If the carriage speeds up, readings spread out and a small crack can fall between two of them.

At **40 mm/s** with 80 readings a second there is one reading every 0.5 mm.

<details><summary>What limits the speed</summary>

The probe needs time to hear its own echo. On a 25 mm wall, 40 mm/s leaves a comfortable margin.

</details>` },
  pack: { t: 'Shut down and pack', g: 'Hold it before you switch it off.', md: `1. Drive back to where you can reach the handles.
2. **Take hold of a handle**, then switch off.
3. Wipe the wheels and probe heads.
4. Put the battery on charge.` },
  safe: { up: 'pack', kind: 'extra', t: 'Make it safe to work on', g: 'Battery out before any tool goes in.', md: `- [ ] The crawler is on its foam block, off the pipe
- [ ] The battery is **out** and in your sight
- [ ] The status light is off

> [!WARNING]
> The wheels can move by themselves while the battery is in.` }
};
  return () => ({ id: 'ex-crawler', title: 'Inspection crawler: field guide', updated: 0, about: 'Steps for the day, with side quests for repairs and first timers', list: Object.keys(SECS), secs: Object.fromEntries(Object.entries(SECS).map(([id, s]) => [id, { id, t: s.t, g: s.g, md: s.md, up: s.up || null, kind: s.kind || 'extra' }])) });
})();
