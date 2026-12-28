/* ------------------------------------------------------------------ what the shared plot modules expect of an app
   They were written against Side quest: a `deck` with scenes that hold plots, one place that changes it,
   toasts and menus. Here the project stands in for the deck, and each plot for a slide of its own. */
const W = 1600, H = 900, VIEWER = false, AUDIENCE = false, PR = { on: false, busy: false }, THUMBS = new Map(), PLOTLY_SRC = '../sidequest/plotly/plotly.min.js';
const fillText = t => t, fillData = t => t, QS = new URLSearchParams(location.search);

let doc = null;
const deck = { theme: '', values: [], get id() { return doc?.id; }, get title() { return doc?.title; }, get data() { return doc?.data; }, set data(v) { doc.data = v; }, get scenes() { return doc ? shownPlots().map(p => ({ id: p.id, c: { plots: [p] } })) : []; } };
const S = id => { const p = shownPlots().find(q => q.id === id); return p ? { id, c: { plots: [p] } } : null; };
const sceneName = s => plotName(s.c.plots[0]), slideNum = () => '';

/* ---- the page's own colours */
const darkPage = matchMedia('(prefers-color-scheme: dark)'), isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : darkPage.matches; }, looks = {};
const plotLook = () => { const k = isDark() ? 'dark' : 'light'; return looks[k] ||= PlotKit.look(k, { key: 'plotline-' + k, axisInk: true, bg: k === 'dark' ? '#171b22' : '#ffffff', ink: k === 'dark' ? '#e9ecf2' : '#0f172a' }); };
function setTheme(t) { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; ls.set('plotline.theme', t || ''); repaintAll(); }
{ const t = ls.get('plotline.theme') || ls.get('linkboard.theme'); if (['light', 'dark'].includes(t)) document.documentElement.dataset.theme = t; }
darkPage.addEventListener('change', () => repaintAll());
