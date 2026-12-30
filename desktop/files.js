// Files on this computer. A page can only reach a file the person chose: in a dialog, by double-clicking it,
// by dropping it on the window, or from the list of recent ones. And only the six kinds of document.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomBytes } = require('node:crypto');

const KINDS = { linkboard: 'drawing', sidequest: 'deck', floorplan: 'floorplan', plotline: 'plotline', partlist: 'partlist', guidebook: 'guide' };
const NAMES = { linkboard: 'Linkboard drawing', sidequest: 'Side quest presentation', floorplan: 'Floorplan plan', plotline: 'Plotline project', partlist: 'Partlist parts list', guidebook: 'Guidebook guide' };
const LIMIT = 400 * 1024 ** 2;
const extOf = p => path.extname(p).slice(1).toLowerCase();
const wait = ms => new Promise(r => setTimeout(r, ms));

class Files {
  /* `recent` is the list kept between runs; `save` is called when it changes. */
  constructor(recent = [], save = () => {}) {
    this.recent = recent.filter(p => typeof p === 'string' && this.ok(p)).slice(0, 40);
    this.granted = new Set(this.recent.map(this.key));
    this.save = save;
    this.seen = new Map();
    this.jobs = new Map();
  }
  key(p) { const full = path.resolve(p); return process.platform === 'win32' ? full.toLowerCase() : full; }
  ok(p) { return typeof p === 'string' && path.isAbsolute(p) && !p.includes('\0') && extOf(p) in KINDS; }
  grant(p) {
    if (!this.ok(p)) return null;
    const full = path.resolve(p);
    this.granted.add(this.key(full));
    return full;
  }
  allowed(p) { return this.ok(p) && this.granted.has(this.key(p)); }
  used(p) {
    const k = this.key(p);
    if (this.recent[0] && this.key(this.recent[0]) === k) return;
    this.recent = [path.resolve(p), ...this.recent.filter(q => this.key(q) !== k)].slice(0, 40);
    this.save();
  }

  /* A stamp is worked out from what is in the file, so a sync program touching its date changes nothing. */
  async stamp(p) {
    let s;
    try { s = await fs.stat(p); } catch (e) { if (['ENOENT', 'ENOTDIR'].includes(e.code)) return null; throw e; }
    if (!s.isFile()) return null;
    const k = this.key(p), was = this.seen.get(k);
    if (was && was.time === s.mtimeMs && was.size === s.size) return { stamp: was.stamp, updated: s.mtimeMs };
    if (s.size > LIMIT) throw Object.assign(Error(), { code: 'TOOBIG' });
    return { stamp: this.note(k, await fs.readFile(p), s), updated: s.mtimeMs };
  }
  note(k, body, s) {
    const stamp = createHash('sha256').update(body).digest('hex').slice(0, 32);
    this.seen.set(k, { time: s.mtimeMs, size: s.size, stamp });
    return stamp;
  }
  why(e, p) {
    return ({
      ENOENT: `“${path.basename(p)}” is not there any more. It may have been moved, renamed or deleted.`,
      EACCES: `Windows does not allow “${path.basename(p)}” to be changed. It may be read-only, or open in another program.`,
      EPERM: `Windows does not allow “${path.basename(p)}” to be changed. It may be read-only, or open in another program.`,
      EBUSY: `“${path.basename(p)}” is in use by another program.`,
      ENOSPC: 'The disk is full.', EROFS: 'This disk can only be read.', TOOBIG: 'This file is too large to open.',
    })[e.code] || `“${path.basename(p)}” could not be used (${e.code || e.message}).`;
  }

  async read(p) {
    if (!this.allowed(p)) return { error: 'Choose this file with Open first' };
    try {
      const s = await fs.stat(p);
      if (s.size > LIMIT) throw Object.assign(Error(), { code: 'TOOBIG' });
      const body = await fs.readFile(p);
      this.used(p);
      return { path: path.resolve(p), name: path.basename(p), text: body.toString('utf8').replace(/^\uFEFF/, ''), stamp: this.note(this.key(p), body, s) };
    } catch (e) { return { error: this.why(e, p) }; }
  }
  async stat(p) {
    if (!this.allowed(p)) return null;
    try { return await this.stamp(p); } catch { const s = this.seen.get(this.key(p)); return s ? { stamp: s.stamp, updated: s.time } : null; }
  }

  /* Writes one at a time to each file. `stamp` is the version this was made from; null writes whatever is there. */
  write(p, text, stamp) {
    if (!this.allowed(p)) return Promise.resolve({ error: 'Choose this file with Save first' });
    if (typeof text !== 'string' || text.length > LIMIT) return Promise.resolve({ error: 'This is too large to save in a file' });
    const k = this.key(p), job = (this.jobs.get(k) || Promise.resolve()).then(() => this.put(p, text, stamp)).catch(e => ({ error: this.why(e, p) }));
    this.jobs.set(k, job);
    job.finally(() => { if (this.jobs.get(k) === job) this.jobs.delete(k); });
    return job;
  }
  async put(p, text, stamp) {
    if (stamp) {
      const now = await this.stamp(p);
      if (!now) {
        // An unplugged drive or a lost network share is not a deleted file.
        try { await fs.access(path.dirname(p)); } catch { return { error: `The folder of “${path.basename(p)}” cannot be reached.` }; }
        return { gone: true };
      }
      if (now.stamp !== stamp) return { changed: true, updated: now.updated };
    }
    // Written beside it and then swapped in, so a crash or a full disk leaves the old version whole.
    const body = Buffer.from(text, 'utf8'), temp = path.join(path.dirname(p), `.${path.basename(p)}.${randomBytes(4).toString('hex')}.tmp`);
    try {
      const f = await fs.open(temp, 'wx');
      try { await f.writeFile(body); await f.sync(); } finally { await f.close(); }
      for (let n = 0; ; n++) {
        try { await fs.rename(temp, p); break; } catch (e) {
          // Virus scanners and sync programs hold a file for a moment.
          if (!['EPERM', 'EACCES', 'EBUSY'].includes(e.code) || n > 6) throw e;
          await wait(60 * 1.6 ** n);
        }
      }
    } catch (e) { await fs.rm(temp, { force: true }).catch(() => {}); throw e; }
    this.used(p);
    return { stamp: this.note(this.key(p), body, await fs.stat(p)) };
  }

  async list() {
    const rows = await Promise.all(this.recent.map(async p => {
      try { await Promise.race([fs.access(p), wait(700).then(() => { throw Error(); })]); } catch { return null; }
      return { path: p, name: path.basename(p), folder: path.dirname(p), kind: KINDS[extOf(p)] };
    }));
    return rows.filter(Boolean);
  }
}

module.exports = { Files, KINDS, NAMES, extOf };
