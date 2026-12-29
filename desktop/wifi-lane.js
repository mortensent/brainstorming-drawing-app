// Wi-Fi straight to the tablet, for something too large for Bluetooth. The tablet has started a network of its own and
// told this app its name, password and address over Bluetooth. Windows joins it for as long as the transfer takes, and
// goes back to the network it was on. The profile is made for this one time and removed afterwards.
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const PROFILE = 'Linkboard-link', LONGEST = 16 * 1024 * 1024;
const xml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const near = a => { const p = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(a); return !!p && net.isIPv4(a) && (p[1] === '10' || p[1] === '192' && p[2] === '168' || p[1] === '172' && +p[2] >= 16 && +p[2] < 32); };
const good = m => !!m && typeof m.ssid === 'string' && Buffer.byteLength(m.ssid) > 0 && Buffer.byteLength(m.ssid) <= 32 && !/[\x00-\x1f]/.test(m.ssid) && typeof m.pass === 'string' && /^[\x20-\x7e]{8,63}$/.test(m.pass) && Number.isInteger(m.port) && m.port > 0 && m.port < 65536 && typeof m.key === 'string' && /^[0-9a-f]{16,64}$/.test(m.key) && Array.isArray(m.addresses);
const profile = m => `<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1"><name>${PROFILE}</name><SSIDConfig><SSID><hex>${Buffer.from(m.ssid).toString('hex').toUpperCase()}</hex><name>${xml(m.ssid)}</name></SSID></SSIDConfig><connectionType>ESS</connectionType><connectionMode>manual</connectionMode>
<MSM><security><authEncryption><authentication>${m.sae ? 'WPA3SAE' : 'WPA2PSK'}</authentication><encryption>AES</encryption><useOneX>false</useOneX></authEncryption><sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>${xml(m.pass)}</keyMaterial></sharedKey></security></MSM></WLANProfile>`;
/* Which network it was on. The word for it depends on the language of Windows; not finding it is no loss, because
   Windows goes back by itself as a rule. */
const profileNow = text => /^\s*(?:Profile?|Perfil|Profilo|Profiel|Профиль)\s*:\s*(.+?)\s*$/m.exec(text || '')?.[1] || null;

class WifiLane {
  constructor({ dry, temp, tell }) { Object.assign(this, { dry, temp, tell, n: 0, socket: null, joined: false, was: null }); }
  netsh(...a) { return new Promise(ok => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'netsh.exe'), ['wlan', ...a], { timeout: 15000, windowsHide: true }, (e, out) => ok({ ok: !e, text: String(out || '') }))); }
  async join(m) {
    if (!good(m)) return { error: 'The tablet sent something this app does not understand.' }; if (!this.dry && process.platform !== 'win32') return { error: 'Joining the tablet’s Wi-Fi only works on Windows.' };
    await this.leave(); const n = ++this.n, gone = () => n !== this.n, to = m.addresses.filter(a => typeof a === 'string' && (near(a) || this.dry && a === '127.0.0.1')).slice(0, 6), end = Date.now() + 50000; let asked = 0;
    if (!this.dry) {
      const file = path.join(this.temp, `linkboard-wifi-${process.pid}.xml`); this.was = profileNow((await this.netsh('show', 'interfaces')).text); let r;
      try { fs.writeFileSync(file, profile(m), { mode: 0o600 }); r = await this.netsh('add', 'profile', `filename=${file}`, 'user=current'); } finally { fs.rmSync(file, { force: true }); }
      if (!r.ok) return { error: 'Windows did not accept the tablet’s Wi-Fi network. Is this laptop’s Wi-Fi on?' }; this.joined = true;
    }
    while (Date.now() < end && !gone()) {   /* it takes Windows a few looks to see a network that has just started */
      if (!this.dry && Date.now() - asked > 7000) { asked = Date.now(); await this.netsh('connect', `name=${PROFILE}`); }
      const s = await this.first(to, m.port); if (gone()) { s?.destroy(); break; } if (s) { this.hold(s, m.key, n); return { ok: true }; } await new Promise(r => setTimeout(r, 400));
    }
    if (gone()) return { error: 'Stopped' }; await this.leave(); return { error: 'Windows did not get through to the tablet’s Wi-Fi network.' };
  }
  /* The tablet has more than one address. All are tried at once. */
  first(list, port) { return new Promise(ok => { let left = list.length, won = false; if (!left) return ok(null); for (const host of list) { const s = net.connect({ host, port }), no = () => { s.destroy(); if (!--left && !won) ok(null); }; s.setTimeout(2500, no); s.once('error', no); s.once('connect', () => { s.removeListener('error', no); s.on('error', () => {}); s.setTimeout(0); s.removeAllListeners('timeout'); if (won) s.destroy(); else { won = true; ok(s); } }); } }); }
  hold(s, key, n) {
    this.socket = s; s.setNoDelay(true); s.setEncoding('utf8'); let held = []; let size = 0; s.write(key + '\n');
    s.on('data', d => { const all = d.split('\n'); for (let i = 0; i < all.length; i++) { held.push(all[i]); size += all[i].length; if (i < all.length - 1) { this.tell({ what: 'line', text: held.join('') }); held = []; size = 0; } } if (size > LONGEST) s.destroy(); });
    s.on('close', () => { if (n === this.n) { this.socket = null; this.tell({ what: 'lost' }); } });
  }
  send(text) { const s = this.socket; if (!s || typeof text !== 'string' || text.includes('\n')) return false; return new Promise(ok => s.write(text + '\n', e => ok(!e))); }
  async leave() {
    this.n++; const s = this.socket; this.socket = null; s?.destroy(); if (!this.joined) return; this.joined = false;
    await this.netsh('delete', 'profile', `name=${PROFILE}`); if (this.was && this.was !== PROFILE) await this.netsh('connect', `name=${this.was}`); this.was = null;
  }
}
module.exports = { WifiLane, good, profile, profileNow };
