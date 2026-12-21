/* ------------------------------------------------------------------ M5: real-time multi-tab / WebSocket collab sync & presence cursors */
const COLLAB_PEER = uid('peer');
const COLLAB_COLORS = ['#0284c7', '#7c3aed', '#059669', '#d97706', '#e11d48'];
const COLLAB_COLOR = COLLAB_COLORS[Math.floor(Math.random() * COLLAB_COLORS.length)];
let collabChan = null, collabDocId = null, collabApplying = false;
const remotePeers = new Map();

function mergeById(localArr, remoteArr) {
  const by = new Map((localArr || []).map(x => [x.id, x]));
  for (const r of remoteArr || []) by.set(r.id, r);
  const remoteIds = new Set((remoteArr || []).map(x => x.id));
  /* Keep items present in the latest remote state (LWW snapshot merge). */
  return [...by.values()].filter(x => remoteIds.has(x.id));
}

function initCollabChannel() {
  if (!doc?.id || typeof BroadcastChannel === 'undefined') return;
  if (collabDocId === doc.id && collabChan) return;
  try { collabChan?.close(); } catch (_) {}
  collabDocId = doc.id;
  remotePeers.clear();
  try {
    collabChan = new BroadcastChannel('linkboard-collab-' + doc.id);
    collabChan.onmessage = ev => {
      const m = ev.data;
      if (!m || m.peer === COLLAB_PEER) return;
      if (m.type === 'cursor') {
        remotePeers.set(m.peer, { x: m.x, y: m.y, name: m.name || 'Collaborator', color: m.color || '#0284c7', at: Date.now() });
        renderPresenceLayer();
      } else if (m.type === 'sync' && m.doc && m.doc.id === doc.id) {
        if ((m.ts || 0) <= (doc.updated || 0) && m.seq && m.seq <= (doc._collabSeq || 0)) return;
        collabApplying = true;
        try {
          doc.title = m.doc.title;
          doc.nodes = mergeById(doc.nodes, m.doc.nodes);
          doc.edges = mergeById(doc.edges, m.doc.edges);
          doc.tags = mergeById(doc.tags, m.doc.tags);
          doc.annotations = mergeById(doc.annotations || [], m.doc.annotations || []);
          if (!document.querySelector('#ink-notes[open]:not(.diagram-mode)')) doc.inkNotes = m.doc.inkNotes;
          if (!document.querySelector('#ink-notes.diagram-mode[open]')) doc.diagramInk = m.doc.diagramInk;
          doc.updated = Math.max(doc.updated || 0, m.ts || Date.now());
          doc._collabSeq = m.seq || 0;
          forceFull = true;
          render();
        } finally { collabApplying = false; }
      }
    };
  } catch (_) { collabChan = null; }
}

let collabSeq = 0;
function collabBroadcastDoc() {
  if (collabApplying || !doc?.id) return;
  initCollabChannel();
  if (!collabChan) return;
  collabSeq++;
  doc._collabSeq = collabSeq;
  try {
    collabChan.postMessage({ type: 'sync', peer: COLLAB_PEER, ts: doc.updated || Date.now(), seq: collabSeq, doc: JSON.parse(JSON.stringify(doc)) });
  } catch (_) {}
}

let lastCursorSent = 0;
function collabBroadcastCursor(pt) {
  if (!collabChan || Date.now() - lastCursorSent < 45) return;
  lastCursorSent = Date.now();
  try {
    collabChan.postMessage({ type: 'cursor', peer: COLLAB_PEER, name: ls.get('linkboard.author') || 'Collaborator', color: COLLAB_COLOR, x: pt.x, y: pt.y });
  } catch (_) {}
}

function collabPresenceSVG() {
  const now = Date.now();
  let s = '';
  for (const [id, p] of remotePeers) {
    if (now - p.at > 15000) { remotePeers.delete(id); continue; }
    s += `<g class="peer-cur" transform="translate(${r1(p.x)},${r1(p.y)})"><path d="M0,0 L12,5 L7,7 L5,12 Z" fill="${p.color}" stroke="#fff" stroke-width="1.2"/><rect x="10" y="9" width="${r1(p.name.length * 6.5 + 12)}" height="16" rx="5" fill="${p.color}"/><text x="16" y="20" fill="#fff" font-size="10" font-weight="600">${esc(p.name)}</text></g>`;
  }
  return s ? `<g class="peer-layer">${s}</g>` : '';
}

function renderPresenceLayer() {
  const host = $('#overlay');
  if (!host) return;
  host.innerHTML = collabPresenceSVG();
}
