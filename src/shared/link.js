/* ------------------------------------------------------------------ two devices, one talk
   A link carries messages between a tablet and a laptop. What carries them is a port: Bluetooth in the
   Android app (the tablet waits) or in the Windows app (the laptop connects). Messages are JSON, one to a line.
   Bluetooth can take a long time to say that the other device is gone, so both sides send a beat every two
   seconds, and a link that has been silent for seven is dropped and made again. */
const LINK_BEAT = 2000, LINK_DEAD = 7000;
const linkPorts = {
  tablet() {
    const b = window.Capacitor.Plugins.BluetoothLink; let n = 0, on = null;
    return {
      role: 'tablet',
      async start(to) {
        on = to;
        b.addListener('link', m => { if (m.what === 'connected') { if (m.n !== n) { n = m.n; on.up(m.name); } } else if (m.what === 'stopped') { n = 0; on.down('off'); } else if (m.n === n) { n = 0; on.down('lost'); } });
        b.addListener('line', m => { if (m.n === n) on.line(m.text); });
      },
      /* What an earlier page left connected, or waiting: a change of app does not end it. */
      async resume() { const s = await b.resume().catch(() => ({})); if (s.n && s.n !== n) { n = s.n; on.up(s.name, true); } return !!s.open; },
      ready: () => b.state(), allow: () => b.allow(), turnOn: () => b.turnOn(), visible: () => b.showToOthers(), settings: () => b.settings(),
      async open() { n = 0; try { await b.open(); return null; } catch (e) { return e.code || 'FAILED'; } },
      send: text => b.send({ text }).then(() => true, () => false), drop: () => b.drop(), close: () => b.close()
    };
  },
  laptop() {
    const t = window.desktop.tablet; let n = 0, on = null, name = '', early = [];
    const take = m => { if (n < 0) { early.push(m); return; } if (m.n !== n) return; if (m.what === 'line') on.line(m.text); else if (m.what === 'connected') on.up(name); else { n = 0; on.down(m.what, m); } };
    return {
      role: 'laptop',
      async start(fns) { on = fns; t.on(take); },
      async resume(device) { const got = await t.resume().catch(() => 0); if (got) { n = got; name = device.name; on.up(name, true); } return !!got; },
      ready: () => t.list(), settings: () => t.settings(),
      /* The first news can overtake the answer that says which connection it is about, so it is held until then. */
      async open(device) { name = device.name; n = -1; early = []; n = await t.connect(device.address).catch(() => 0); for (const m of early.splice(0)) take(m); return n ? null : 'FAILED'; },
      send: text => t.send(text), drop: async () => { n = 0; await t.close(); on.down('lost'); }, close: async () => { n = 0; await t.close(); }
    };
  }
};
/* The other device may load another page without the connection ending. The new page says hello and asks for one back (`re`). */
function makeLink(port, { hello, up, down, moved, message }) {
  let on = false, met = false, heard = 0, said = 0, quiet = 0, pings = 0, timer = 0, tail = Promise.resolve(true); const waiting = new Map();
  const send = m => write(JSON.stringify(m)), write = text => { if (!on) return Promise.resolve(false); said = performance.now(); return tail = tail.then(() => on && port.send(text), () => false); };
  const ended = (why, more) => { const was = on; on = met = false; clearInterval(timer); for (const done of waiting.values()) done(NaN); waiting.clear(); down(why, more, was); };
  const beat = () => { const t = performance.now(); if (t < quiet) { heard = t; return; } if (t - heard > LINK_DEAD) { port.drop(); return; } if (t - said >= LINK_BEAT - 100) send({ t: 'beat' }); };
  const L = {
    get on() { return on; }, send, write,
    start: () => port.start({
      up(name, again) { on = true; met = false; heard = said = performance.now(); quiet = 0; tail = Promise.resolve(true); clearInterval(timer); timer = setInterval(beat, LINK_BEAT); L.name = name; send({ t: 'hello', ...hello(), ...(again && { re: 1 }) }); },
      down: ended,
      line(text) {
        heard = performance.now(); let m; try { m = JSON.parse(text); } catch { return; }
        if (m.t === 'ping') send({ t: 'pong', n: m.n }); else if (m.t === 'pong') { waiting.get(m.n)?.(performance.now()); waiting.delete(m.n); }
        else if (m.t === 'quiet') quiet = performance.now() + m.ms; else if (m.t === 'hello') { quiet = 0; if (met) moved?.(); met = true; if (m.re) send({ t: 'hello', ...hello() }); up(m, L.name); } else if (m.t !== 'beat') message(m);
      }
    }),
    /* there and back, in milliseconds. NaN when nothing came back. */
    ping(extra) { if (!on) return Promise.resolve(NaN); const n = ++pings, t = performance.now(); return new Promise(ok => { const late = setTimeout(() => { waiting.delete(n); ok(NaN); }, 6000); waiting.set(n, at => { clearTimeout(late); ok(at - t); }); send({ t: 'ping', n, ...extra }); }); },
    /* No beats for a while, on either side: Bluetooth goes to sleep then, and waking it takes time. */
    hush(ms) { send({ t: 'quiet', ms }); quiet = performance.now() + ms; }
  };
  return L;
}
