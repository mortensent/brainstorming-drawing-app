/* ------------------------------------------------------------------ a guide: boxes in an order, each with its text
   { id, title, updated, front, list: [box ids in reading order], secs: { id: { id, t, g, md, up, kind } } }
     t   the name        g    one line that shows while it is folded
     md  the text        up   the step it is a side quest of, or null for a step on the main path
     kind  of a side quest: 'extra' is more about the step, 'instead' can be read in its place
     front  what a Markdown file had above its text, kept as it was */
const Guide = (() => {
  const KEY = 'guidebook.doc.', INDEX = 'guidebook.index', GOOD = /^[\p{L}\p{N}_-]{1,160}$/u;
  const fresh = () => 'w' + Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
  const blank = title => ({ id: fresh(), title, updated: 0, list: [], secs: {} });
  const list = () => { try { const a = JSON.parse(ls.get(INDEX) || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x.id === 'string' && ls.get(KEY + x.id)) : []; } catch (_) { return []; } };
  function check(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d) || d.schemaKind && d.schemaKind !== 'guide') throw Error('This is not a Guidebook guide'); if (![undefined, 1].includes(d.schemaVersion)) throw Error('This guide was made by a newer version. Update the app to open it');
    if (!Array.isArray(d.list) || !d.secs || typeof d.secs !== 'object') throw Error('This guide is damaged'); const secs = {}, order = [], str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    for (const id of d.list) { const s = typeof id === 'string' && Object.hasOwn(d.secs, id) && d.secs[id]; if (!s || typeof s !== 'object' || !GOOD.test(id) || id in Object.prototype || Object.hasOwn(secs, id)) throw Error('This guide is damaged'); order.push(id); secs[id] = { id, t: str(s.t, 400), g: str(s.g, 2000), md: str(s.md, 5e6), up: typeof s.up === 'string' ? s.up : null, kind: s.kind === 'instead' ? 'instead' : 'extra' }; }
    const main = new Set(order.filter(i => secs[i].up === null)); for (const i of order) if (secs[i].up !== null && !main.has(secs[i].up)) secs[i].up = null; for (const i of order) if (!secs[i].up) secs[i].kind = 'extra';
    d.title = str(d.title, 200) || 'Untitled guide'; d.updated = Number.isFinite(d.updated) ? d.updated : 0; d.list = order; d.secs = secs; if (typeof d.front !== 'string') delete d.front; return d;
  }
  const load = id => { try { const d = JSON.parse(ls.get(KEY + id) || 'null'); return d && check(d); } catch (_) { return null; } };
  const save = d => saveIndexed(KEY + d.id, d, INDEX, { id: d.id, title: d.title, updated: d.updated, boxes: d.list.length });
  const remove = id => { ls.del(KEY + id); ls.del('guidebook.ticks.' + id); ls.set(INDEX, JSON.stringify(list().filter(x => x.id !== id))); };

  /* ---- the order */
  const mains = d => d.list.filter(i => !d.secs[i].up), kids = (d, id) => d.list.filter(i => d.secs[i].up === id), has = (d, id) => Object.hasOwn(d.secs, id);
  function free(secs, base) { let n = base, i = 1; while (n in secs) n = `${base}-${i++}`; return n; }
  /* A new box goes after another one, or inside it. */
  function add(d, { after, up = null } = {}) { const id = free(d.secs, 'box'); d.secs[id] = { id, t: '', g: '', md: '', up, kind: 'extra' }; const ref = after ?? up; let at = d.list.length; if (ref != null) { at = d.list.indexOf(ref) + 1; if (!(up && after)) while (at < d.list.length && d.secs[d.list[at]].up === (up ?? ref)) at++; } d.list.splice(at, 0, id); return id; }
  /* A box moves with everything inside it. Made a side quest, its own side quests come along beside it. */
  function move(d, id, up, before) { const mine = kids(d, id), all = [id, ...mine]; d.list = d.list.filter(i => !all.includes(i)); d.secs[id].up = up; if (up) mine.forEach(i => { d.secs[i].up = up; }); else d.secs[id].kind = 'extra'; let at = before ? d.list.indexOf(before) : -1; if (at < 0) { at = d.list.length; if (up) { at = d.list.indexOf(up) + 1; while (at < d.list.length && d.secs[d.list[at]].up === up) at++; } } d.list.splice(at, 0, ...all); }
  function drop(d, id) { const all = [id, ...kids(d, id)]; d.list = d.list.filter(i => !all.includes(i)); for (const i of all) delete d.secs[i]; }

  /* ---- the whole guide as one Markdown file, and back. Steps are second-level headings, side quests third-level ones, and
     links between boxes point at their headings, so it also reads and works elsewhere. */
  const slug = t => t.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-').slice(0, 120) || 'section', INSTEAD = '<!-- can be read instead of the step above -->';
  function names(d) { const used = {}, to = {}; for (const i of [...mains(d).flatMap(m => [m, ...kids(d, m)])]) used[to[i] = free(used, slug(d.secs[i].t))] = 1; return to; }
  function write(d) {
    const to = names(d), body = s => Text.outside(s.md, l => l.replace(/^#{1,5} /, '#$&').replace(/\]\(#([^)\s]+)\)/g, (all, i) => Object.hasOwn(to, i) ? `](#${to[i]})` : all));
    const one = (i, n) => { const s = d.secs[i], h = [`${'#'.repeat(n)} ${s.t || 'Untitled'}`]; if (s.kind === 'instead') h[0] += '\n' + INSTEAD; if (s.g) h.push(`*${s.g.trim()}*`); if (s.md.trim()) h.push(body(s).trim()); return h.join('\n\n'); };
    return (d.front ? d.front + '\n\n' : '') + [`# ${d.title}`, ...mains(d).flatMap(m => [one(m, 2), ...kids(d, m).map(k => one(k, 3))])].join('\n\n') + '\n';
  }
  function read(text, name = 'Untitled guide') {
    const d = blank(name); text = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\n*<!-- questions and tasks[\s\S]*$/, '\n'); const f = text.match(/^---\n[\s\S]*?\n---(?=\n|$)/); if (f && /^[\w-]+\s*:/m.test(f[0])) { d.front = f[0]; text = text.slice(f[0].length); }
    /* underlined headings, and links whose address is further down */
    const refs = new Map(); let was = ''; text = Text.outside(text, l => { const m = l.match(/^ {0,3}\[([^\]^][^\]]*)\]:\s*<?([^\s>]+)>?/); if (m) { refs.set(m[1].toLowerCase(), m[2]); was = ''; return ''; } if (/^=+\s*$/.test(l) && was) { was = ''; return '\u0003'; } if (/^-+\s*$/.test(l) && was && !/^\s*([-*+>|]|\d+[.)]|#)/.test(was) && !was.includes('|')) { was = ''; return '\u0004'; } was = l.trim() ? l : ''; return l; }).replace(/^(.*)\n([\u0003\u0004])$/gm, (_, t, k) => (k === '\u0003' ? '# ' : '## ') + t.trim());
    if (refs.size) text = Text.outside(text, l => l.replace(/\[([^\[\]]+)\]\[([^\[\]]*)\]/g, (all, t, r) => refs.has((r || t).toLowerCase()) ? `[${t}](${refs.get((r || t).toLowerCase())})` : all).replace(/(?<![\]\\])\[([^\[\]]+)\](?![[(:])/g, (all, t) => refs.has(t.toLowerCase()) ? `[${t}](${refs.get(t.toLowerCase())})` : all));
    /* which level of heading makes a step: the highest one there is below the title */
    let deep = 0, titled = false, cur = null, main = null; const heads = [], old = new Map(), L = Text.outside(text, l => '\u0005' + l).split('\n').map(l => l[0] === '\u0005' ? [l.slice(1), true] : [l, false]);   /* each line, and whether it is outside code */
    for (const x of L) { if (!x[1]) continue; const l = x[0], m = l.match(/^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/); if (m && deep) { x[2] = m[1].length; x[3] = m[2]; x[4] = true; } else if (m) { if (m[1].length === 1 && !titled && !heads.length) { titled = true; x[2] = 0; } else { heads.push(m[1].length); x[2] = m[1].length; } x[3] = m[2]; } deep = Math.max(0, deep + (l.match(/<details\b/gi) || []).length - (l.match(/<\/details>/gi) || []).length); }
    const top = Math.min(...heads, 9), start = (t, up) => { t = Text.bare(t); const id = free(d.secs, slug(t)); cur = { id, t: t === 'Untitled' ? '' : t, g: '', md: [], up, kind: 'extra' }; d.secs[id] = cur; d.list.push(id); if (!up) main = id; };
    for (const [l, open, n, t, folded] of L) {
      if (n === 0) { d.title = Text.bare(t) || d.title; continue; } if (n && n === top && !folded) { start(t, null); continue; } if (n && n === top + 1 && !folded) { start(t, main); continue; }
      const empty = cur && !cur.md.some(x => x.trim()); let m;
      if (open && empty && (m = l.match(/^<!-- (?:can be read instead|id: ([\w-]+)(.*?side quest: instead)?)/))) { if (cur.up && (!m[1] || m[2])) cur.kind = 'instead'; if (m[1]) old.set(m[1], cur.id); continue; }
      if (open && empty && !cur.g && (m = l.match(/^\*(?!\s)([^*]|[^*].*[^*\\])\*$/))) { cur.g = m[1]; continue; }
      if (!cur) { if (!l.trim()) continue; start('Introduction', null); } cur.md.push(n ? '#'.repeat(Math.max(3, n - top + 1)) + ' ' + t : l);
    }
    for (const i of d.list) { const s = d.secs[i]; s.md = Text.outside(s.md.join('\n').replace(/^\n+|\s+$/g, ''), l => l.replace(/\]\(#([^)\s]+)\)/g, (all, x) => { let k = x; try { k = decodeURIComponent(x); } catch (_) {} k = old.get(k) || k; return Object.hasOwn(d.secs, k) ? `](#${k})` : Object.hasOwn(d.secs, k.toLowerCase()) ? `](#${k.toLowerCase()})` : all; })); }
    return d.list.length || titled ? d : null;
  }

  /* ---- small facts about a box */
  const words = s => (s.t + ' ' + s.g + ' ' + s.md.replace(/\(data:[^)]*\)|<[^>]+>|[|#>*`-]/g, ' ')).split(/\s+/).filter(Boolean).length;
  const mins = (d, ids) => { const m = ids.reduce((n, i) => n + words(d.secs[i]), 0) / 130; return m < .75 ? 'under 1 min' : `${Math.round(m)} min`; };
  function inside(s) { const n = r => (s.md.match(r) || []).length, st = n(/^\d+[.)] /gm), tk = n(/^- \[[ xX]\]/gm), f = n(/^<details/gm), p = n(/!\[[^\]]*\]\(/g), out = []; if (st) out.push(plural(st, 'step')); if (tk) out.push(plural(tk, 'check')); if (p) out.push(plural(p, 'picture')); if (/^\s*\|?[\s:|-]*-+\s*\|[\s:|-]*$/m.test(s.md)) out.push('table'); if (/\[!(WARNING|CAUTION|IMPORTANT)\]/.test(s.md)) out.push('warning'); if (/\[!TIP\]/.test(s.md)) out.push('tip'); if (f) out.push(plural(f, 'fold-out')); return out.length ? out : s.md.trim() ? ['text'] : ['empty']; }
  return { KEY, INDEX, blank, fresh, list, check, load, save, remove, mains, kids, has, add, move, drop, write, read, mins, inside };
})();
