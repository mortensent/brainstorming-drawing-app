// Linkboard for Windows. The five apps are packed inside and run from there, so nothing here needs a network.
// What a server answers in the browser version (/api and the board importer) is passed on to the server the
// person set. When it cannot be reached the pages are told so, and keep working.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, powerSaveBlocker, protocol, screen, session, shell } = require('electron');
const { WifiLane } = require('./wifi-lane.js');
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Files, NAMES, extOf } = require('./files.js');
const config = require('./package.json').linkboard;

const HOME = 'app://linkboard/', WEB = path.join(__dirname, 'web');
const APPS = { linkboard: '', sidequest: 'sidequest/', floorplan: 'floorplan/', plotline: 'plotline/', partlist: 'partlist/', guidebook: 'guidebook/' };
const TITLES = { linkboard: 'Linkboard', sidequest: 'Side quest', floorplan: 'Floorplan', plotline: 'Plotline', partlist: 'Partlist', guidebook: 'Guidebook' };
if (process.env.LINKBOARD_USER_DATA) app.setPath('userData', path.resolve(process.env.LINKBOARD_USER_DATA));
app.setAppUserModelId('app.linkboard.desktop');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);

/* ---- what is kept between runs */
const statePath = () => path.join(app.getPath('userData'), 'state.json');
let state = {}, files = null, saveT = null;
function loadState() {
  try { state = JSON.parse(fs.readFileSync(statePath(), 'utf8')); } catch { state = {}; }
  if (!state || typeof state !== 'object' || Array.isArray(state)) state = {};
  if (typeof state.server !== 'string') state.server = config.server;
  files = new Files(Array.isArray(state.recent) ? state.recent : [], saveState);
}
function writeState() {
  clearTimeout(saveT); saveT = null; state.recent = files.recent;
  try { const t = statePath() + '.tmp'; fs.writeFileSync(t, JSON.stringify(state)); fs.renameSync(t, statePath()); } catch (e) { console.error('state', e.message); }
}
function saveState() { saveT ||= setTimeout(writeState, 300); }

/* ---- the pages, and the server behind them */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const onServer = u => u.pathname.startsWith('/api/') || u.pathname === '/sidequest/releases';
async function pass(req, u) {
  const away = why => new Response('The server cannot be reached', { status: 503, headers: { 'X-Linkboard': 'away', 'X-Why': why, 'Content-Type': 'text/plain' } });
  if (!state.server) return away('none');
  const headers = new Headers(req.headers); for (const h of ['host', 'origin', 'referer', 'content-length', 'connection']) headers.delete(h);
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.from(await req.arrayBuffer());
  let r;
  try { r = await net.fetch(state.server + u.pathname + u.search, { method: req.method, headers, body, credentials: 'omit', cache: 'no-store', signal: req.signal }); } catch { return away('off'); }
  const out = new Headers(r.headers); for (const h of ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie']) out.delete(h);
  return new Response([204, 304].includes(r.status) ? null : r.body, { status: r.status, headers: out });
}
async function serve(req) {
  const u = new URL(req.url); if (u.host !== 'linkboard') return new Response('', { status: 404 }); if (onServer(u)) return pass(req, u);
  let name; try { name = decodeURIComponent(u.pathname); } catch { return new Response('', { status: 400 }); }
  let file = path.join(WEB, name); if (name.endsWith('/')) file = path.join(file, 'index.html');
  if (name.includes('\0') || file !== WEB && !file.startsWith(WEB + path.sep)) return new Response('', { status: 404 });
  try {
    const body = await fs.promises.readFile(file);
    return new Response(body, { headers: { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' } });
  } catch { return new Response('Not found', { status: 404 }); }
}

/* ---- windows */
const own = url => { try { const u = new URL(url); return u.protocol === 'app:' && u.host === 'linkboard'; } catch { return false; } };
const outside = url => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); };
const prefs = () => ({ preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true, allowRunningInsecureContent: true /* a slide may show an http page, as in the browser version */ });
const look = () => ({ autoHideMenuBar: true, backgroundColor: '#f3f5f8', icon: path.join(__dirname, 'icons/linkboard.png'), minWidth: 360, minHeight: 420, webPreferences: prefs() });
const showing = new Map(); /* window → the file it has open */
let leaving = false, last = null;

/* A screen may have been unplugged since. */
const onScreen = b => screen.getAllDisplays().some(d => b.x + 80 < d.workArea.x + d.workArea.width && b.x + b.width - 80 > d.workArea.x && b.y >= d.workArea.y - 10 && b.y + 40 < d.workArea.y + d.workArea.height);
function place() {
  const b = state.bounds, all = screen.getAllDisplays(); if (!b || !['x', 'y', 'width', 'height'].every(k => Number.isFinite(b[k]))) { const w = screen.getPrimaryDisplay().workArea; return { width: Math.max(360, Math.min(1360, w.width - 40)), height: Math.max(420, Math.min(880, w.height - 40)) }; }
  const seen = onScreen(b);
  if (!seen) return { width: Math.min(b.width, all[0].workArea.width), height: Math.min(b.height, all[0].workArea.height) };
  const step = BrowserWindow.getAllWindows().length ? 28 : 0; return { x: b.x + step, y: b.y + step, width: b.width, height: b.height };
}
function openWindow(where = '') {
  const win = new BrowserWindow({ ...look(), ...place(), show: false }); if (state.maximized && BrowserWindow.getAllWindows().length === 1) win.maximize();
  win.once('ready-to-show', () => win.show()); win.loadURL(HOME + where); return win;
}
function openPath(file) {
  const full = files.grant(file); if (!full) return null;
  for (const [win, p] of showing) if (files.key(p) === files.key(full) && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); return win; }
  const name = extOf(full); return openWindow(APPS[name] + '?place=' + encodeURIComponent('file:' + full));
}
/* What came with the start: files double-clicked in Explorer, or an app from the taskbar menu. */
function openArgs(argv, cwd) {
  const found = argv.slice(1).filter(a => !a.startsWith('-') && files.ok(path.resolve(cwd, a))).map(a => path.resolve(cwd, a)).filter(p => fs.existsSync(p)), which = argv.find(a => a.startsWith('--app='))?.slice(6);
  if (found.length) return found.map(openPath).filter(Boolean); if (which in APPS) return [openWindow(APPS[which])]; return [];
}

const flushes = new Map(); let flushN = 0;
/* Asks a page to finish saving. It answers when it has, and gets a few seconds for that. */
function flush(win, ms = 4500) {
  if (win.isDestroyed() || win.webContents.isCrashed() || !own(win.webContents.getURL())) return Promise.resolve();
  return new Promise(ok => { const n = ++flushN, end = () => { clearTimeout(t); flushes.delete(n); ok(); }, t = setTimeout(end, ms); flushes.set(n, end); win.webContents.send('flush', n); });
}

app.on('browser-window-created', (_, win) => {
  const page = win.webContents; win.setMenu(null); let done = false;
  win.on('focus', () => { last = win; });
  win.on('close', e => {
    if (win.asking) return; if (!win.isMinimized() && !win.isFullScreen() && own(page.getURL()) && !/[?&]screen=/.test(page.getURL())) { state.bounds = win.getNormalBounds(); state.maximized = win.isMaximized(); saveState(); }
    if (done || leaving) return; e.preventDefault(); if (win.closing) return; win.closing = true;
    flush(win).then(() => { done = true; win.closing = false; session.defaultSession.flushStorageData(); if (!win.isDestroyed()) win.close(); });
  });
  win.on('closed', () => { showing.delete(win); if (last === win) last = null; });
  win.on('app-command', (_e, c) => { if (c === 'browser-backward' && page.navigationHistory.canGoBack()) page.navigationHistory.goBack(); if (c === 'browser-forward' && page.navigationHistory.canGoForward()) page.navigationHistory.goForward(); });
  // The page could not put its work away: closing would lose it.
  page.on('will-prevent-unload', e => {
    const n = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Stay', 'Close anyway'], defaultId: 0, cancelId: 0, noLink: true, title: 'Not saved', message: 'The last changes could not be saved.', detail: 'Stay to try again, or to save them to a file or the server.' });
    if (n === 1) e.preventDefault(); else done = false;
  });
  page.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown') return; if (k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (k.control && k.shift && k.key.toLowerCase() === 'i') { page.toggleDevTools(); e.preventDefault(); }
  });
  page.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit' || win.isDestroyed()) return;
    const n = dialog.showMessageBoxSync(win, { type: 'error', buttons: ['Open it again', 'Close'], defaultId: 0, cancelId: 1, noLink: true, title: 'Linkboard', message: 'This window stopped working.', detail: 'Your work is saved as you go and will be there when it opens again.' });
    if (n === 0) page.reload(); else { done = true; win.destroy(); }
  });
});
app.on('web-contents-created', (_, page) => {
  page.setWindowOpenHandler(({ url }) => {
    if (own(url) || url === '' || url.startsWith('about:blank') || url.startsWith('blob:app://linkboard/')) return { action: 'allow', overrideBrowserWindowOptions: look() };
    outside(url); return { action: 'deny' };
  });
  page.on('did-create-window', win => { if (!onScreen(win.getBounds())) win.center(); });
  const stay = (e, url) => { if (own(url) || url.startsWith('blob:app://linkboard/')) return; e.preventDefault(); outside(url); };
  page.on('will-navigate', e => stay(e, e.url)); page.on('will-redirect', e => { if (e.isMainFrame) stay(e, e.url); });
  page.on('will-attach-webview', e => e.preventDefault());
  page.on('context-menu', (_e, p) => {
    const items = []; if (p.misspelledWord) { for (const w of p.dictionarySuggestions.slice(0, 5)) items.push({ label: w, click: () => page.replaceMisspelling(w) }); items.push({ label: 'Add to dictionary', click: () => page.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' }); }
    if (p.isEditable) items.push({ role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste }, { role: 'selectAll' }); else if (p.selectionText.trim()) items.push({ role: 'copy' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(page) });
  });
});

/* ---- what the pages may ask for. Only the apps' own pages, not a site shown inside a slide. */
const from = e => { const f = e.senderFrame; if (!f || f.parent || !(own(f.url) || own(f.origin + '/'))) throw Error('Not allowed'); return BrowserWindow.fromWebContents(e.sender); };
const handle = (name, fn) => ipcMain.handle(name, (e, ...a) => fn(from(e), ...a));
function ipc() {
  const filters = Object.entries(NAMES).map(([x, name]) => ({ name, extensions: [x] })), folder = () => { const p = files.recent[0]; return p && fs.existsSync(path.dirname(p)) ? path.dirname(p) : app.getPath('documents'); };
  handle('pickOpen', async win => { const r = await dialog.showOpenDialog(win, { title: 'Open', defaultPath: folder(), properties: ['openFile'], filters: [{ name: 'All of these', extensions: Object.keys(NAMES) }, ...filters] }); const p = !r.canceled && files.grant(r.filePaths[0]); return p ? { path: p } : null; });
  handle('pickSave', async (win, name) => {
    const clean = path.basename(String(name)), ext = extOf(clean); if (!(ext in NAMES)) return null;
    const r = await dialog.showSaveDialog(win, { title: 'Save to a file', defaultPath: path.join(folder(), clean), filters: filters.filter(f => f.extensions[0] === ext) }); if (r.canceled || !r.filePath) return null;
    const p = files.grant(extOf(r.filePath) === ext ? r.filePath : r.filePath + '.' + ext); return p ? { path: p, name: path.basename(p) } : null;
  });
  handle('read', (_w, p) => files.read(p)); handle('write', (_w, p, text, stamp) => files.write(p, text, stamp)); handle('stat', (_w, p) => files.stat(p)); handle('recent', () => files.list());
  handle('dropped', (_w, p) => files.grant(p)); handle('show', (_w, p) => { if (files.allowed(p)) shell.showItemInFolder(path.resolve(p)); });
  handle('showing', (win, p) => { if (p && files.allowed(p)) { showing.set(win, p); if (process.platform === 'win32') app.addRecentDocument(p); } else showing.delete(win); });
  handle('server', () => state.server);
  handle('setServer', (_w, text) => {
    let t = String(text || '').trim(); if (!t) { state.server = ''; saveState(); return { url: '' }; } if (!/^[a-z]+:\/\//i.test(t)) t = 'http://' + t;
    let u; try { u = new URL(t); } catch { return { error: 'That is not an address. It looks like http://my-server:4200' }; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname || u.username || u.password) return { error: 'That is not an address. It looks like http://my-server:4200' }; state.server = u.origin; saveState(); return { url: u.origin };
  });
  handle('version', () => ({ version: app.getVersion() })); handle('update', () => updates.check());
  handle('tabletList', () => tablet.list()); handle('tabletConnect', (win, a) => tablet.connect(win, String(a))); handle('tabletSend', (win, t) => tablet.send(win, t)); handle('tabletClose', win => tablet.close(win)); handle('tabletResume', win => tablet.resume(win));
  handle('laneJoin', (win, m) => laneFor(win).join(m)); handle('laneSend', (win, t) => lanes.get(win)?.send(t) ?? false); handle('laneLeave', win => lanes.get(win)?.leave());
  handle('screens', win => stage.screens(win)); handle('stageShow', (win, id) => stage.show(win, id)); handle('stageHide', win => stage.hide(win));
  handle('bluetoothSettings', () => { if (process.platform === 'win32') shell.openExternal('ms-settings:bluetooth'); });
  ipcMain.on('flushed', (e, n) => { try { from(e); } catch { return; } flushes.get(n)?.(); });
  ipcMain.on('device', e => { e.returnValue = os.hostname(); });
  // window.prompt does not exist here, and the pages wait for its answer: a small window gives it.
  ipcMain.on('ask', (e, text, value) => {
    let win; try { win = from(e); } catch { e.returnValue = null; return; } let answer = null;
    const ask = new BrowserWindow({ parent: win, modal: true, width: 440, height: 210, useContentSize: true, resizable: false, minimizable: false, maximizable: false, show: false, title: 'Linkboard', icon: look().icon, webPreferences: { preload: path.join(__dirname, 'ask-preload.js'), sandbox: true, contextIsolation: true } }); ask.asking = true;
    ask.webContents.ipc.on('ask-ready', x => { x.returnValue = { text: String(text), value: String(value) }; }); ask.webContents.ipc.on('ask-done', (_x, v) => { answer = typeof v === 'string' ? v : null; ask.close(); });
    ask.once('ready-to-show', () => ask.show()); ask.once('closed', () => { e.returnValue = answer; }); ask.loadFile(path.join(__dirname, 'ask.html'));
  });
}

/* ---- newer versions come from the same private address as the Android app's. Without it, nothing happens. */
const updates = {
  tool: null, ready: null, busy: null,
  start() {
    if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return; const { autoUpdater } = require('electron-updater'); this.tool = autoUpdater;
    Object.assign(autoUpdater, { autoDownload: true, autoInstallOnAppQuit: true, logger: null }); autoUpdater.on('error', () => {}); autoUpdater.on('update-downloaded', i => { this.ready = i.version; });
    setTimeout(() => this.check(), 15000); setInterval(() => this.check(), 6 * 3600 * 1000);
  },
  check() { return this.busy ||= this.look().catch(() => ({ state: 'failed' })).finally(() => { this.busy = null; }); },
  async look() {
    if (this.ready) return { state: 'ready', version: this.ready };
    if (!this.tool) {
      const r = await net.fetch(config.updates + '/latest.yml', { cache: 'no-store', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw Error(); const v = /^version:\s*'?([\d.]+)/m.exec(await r.text())?.[1]; if (!v) throw Error();
      const a = v.split('.').map(Number), b = app.getVersion().split('.').map(Number), i = a.findIndex((n, k) => n !== b[k]); return i >= 0 && a[i] > b[i] ? { state: 'portable', version: v, url: config.updates + '/' } : { state: 'current' };
    }
    const r = await this.tool.checkForUpdates(); if (!r?.isUpdateAvailable) return { state: 'current' }; await r.downloadPromise; return { state: 'ready', version: r.updateInfo.version };
  },
};

/* ---- a tablet over Bluetooth. A small program of ours holds the connection (helper/Bluetooth.cs); this passes lines of
   text between it and the page that asked. One tablet per window. The connection outlives
   the page: the next one takes it over, so that changing app does not end it. */
const tablet = {
  service: '9ae6350d-ff5e-4ade-b04f-3350c2e5d2e4' /* the same number is in BluetoothLink.java */, held: new Map(), count: 0,
  program() { const dev = !app.isPackaged && process.env.LINKBOARD_LINK_HELPER; return dev ? ['node', dev] : process.platform === 'win32' ? [path.join(app.isPackaged ? process.resourcesPath : __dirname, app.isPackaged ? 'helper' : 'helper/out', 'LinkboardBluetooth.exe')] : null; },
  list() {
    const p = this.program(); if (!p) return { error: 'windows' };
    return new Promise(ok => execFile(p[0], [...p.slice(1), 'list'], { timeout: 15000, windowsHide: true }, (e, out) => { try { ok(JSON.parse(out)); } catch { ok({ error: 'helper', text: String(e?.code || e?.message || 'no answer') }); } }));
  },
  connect(win, address) {
    const p = this.program(); if (!p || !/^[0-9A-F]{12}$/.test(address)) return 0;
    this.close(win); const n = ++this.count, page = win.webContents, tell = m => { if (!page.isDestroyed() && this.held.get(win)?.n === n) page.send('tablet', { n, ...m }); };
    const run = spawn(p[0], [...p.slice(1), 'connect', address, this.service], { windowsHide: true, stdio: 'pipe' }); let told = false;
    const lines = (from, fn) => { let held = ''; from.setEncoding('utf8'); from.on('data', d => { const all = (held + d).split('\n'); held = all.pop(); for (const l of all) fn(l); }); };
    lines(run.stdout, text => tell({ what: 'line', text })); lines(run.stderr, l => { try { const m = JSON.parse(l); told = m.what !== 'connected'; const h = this.held.get(win); if (h?.n === n) h.up = !told; tell(m); } catch { /* not ours */ } });
    run.stdin.on('error', () => {}); run.on('error', e => { if (!told) { told = true; tell({ what: 'failed', code: 0, text: e.message }); } }); run.on('close', () => { if (!told) tell({ what: 'lost', code: 0 }); if (this.held.get(win)?.n === n) this.held.delete(win); });
    this.held.set(win, { n, run }); page.setBackgroundThrottling(false);
    if (!win.watched) { win.watched = true; page.on('did-navigate', () => { const h = this.held.get(win); if (h) h.late = setTimeout(() => { if (this.held.get(win) === h) this.close(win); }, 15000); }); win.on('closed', () => this.close(win)); }
    return n;
  },
  send(win, text) {
    const run = this.held.get(win)?.run; if (!run || typeof text !== 'string' || text.includes('\n')) return false;
    return new Promise(ok => run.stdin.write(text + '\n', e => ok(!e)));
  },
  resume(win) { const h = this.held.get(win); if (!h?.up) return 0; clearTimeout(h.late); return h.n; },
  /* The program ends when its input does. If it is still trying to connect, it is stopped. */
  close(win) { const h = this.held.get(win); if (!h) return; clearTimeout(h.late); this.held.delete(win); h.run.stdin.end(); setTimeout(() => h.run.kill(), 400); },
};

/* ---- Wi-Fi to the tablet for something large: wifi-lane.js. */
const lanes = new Map();
function laneFor(win) {
  let l = lanes.get(win); if (l) return l; const page = win.webContents; l = new WifiLane({ dry: !app.isPackaged && !!process.env.LINKBOARD_LINK_HELPER, temp: app.getPath('temp'), tell: m => { if (!page.isDestroyed()) page.send('lane', m); } });
  lanes.set(win, l); page.on('did-navigate', () => l.leave()); win.on('closed', () => { l.leave(); lanes.delete(win); }); return l;
}

/* ---- showing slides: the whole of one screen, which stays on. Afterwards the window is where it was. */
const stage = {
  held: new Map(),
  screens(win) { const here = screen.getDisplayMatching(win.getBounds()).id; return screen.getAllDisplays().map((d, i) => ({ id: d.id, label: d.label || `Screen ${i + 1}`, here: d.id === here })); },
  async show(win, id) {
    if (!this.held.has(win)) { this.held.set(win, { awake: powerSaveBlocker.start('prevent-display-sleep'), full: win.isFullScreen(), max: win.isMaximized(), at: win.getNormalBounds() }); win.once('closed', () => this.end(win)); }
    const d = screen.getAllDisplays().find(x => x.id === id); if (d && d.id !== screen.getDisplayMatching(win.getBounds()).id) { if (win.isFullScreen()) await this.full(win, false); if (win.isMaximized()) win.unmaximize(); win.setBounds(d.bounds); }
    await this.full(win, true); win.focus();
  },
  full(win, on) { if (win.isFullScreen() === on) return; return new Promise(ok => { win.once(on ? 'enter-full-screen' : 'leave-full-screen', () => setTimeout(ok, 60)); setTimeout(ok, 1200); win.setFullScreen(on); }); },
  end(win) { const h = this.held.get(win); this.held.delete(win); if (h) powerSaveBlocker.stop(h.awake); return h; },
  async hide(win) { const h = this.end(win); if (!h || h.full) return; await this.full(win, false); if (win.isDestroyed()) return; win.setBounds(h.at); if (h.max) win.maximize(); },
};

function guard(ses) {
  const may = new Set(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'window-management', 'persistent-storage']);
  ses.setPermissionRequestHandler((page, name, ok, d) => ok(may.has(name) && own(d.requestingUrl || page.getURL()))); ses.setPermissionCheckHandler((_p, name, origin) => may.has(name) && own(origin + '/'));
  // The pages ask Google for two fonts. They are packed inside instead, so text looks the same offline.
  ses.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*'] }, (d, ok) => ok({ redirectURL: HOME + 'fonts/fonts.css' }));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv, cwd) => app.whenReady().then(() => { if (openArgs(argv, cwd).length) return; openWindow(APPS[state.app] ?? ''); }));
  app.on('window-all-closed', () => app.quit());
  app.on('quit', () => { if (files) writeState(); });
  app.whenReady().then(() => {
    loadState(); protocol.handle('app', serve); guard(session.defaultSession); ipc(); Menu.setApplicationMenu(null);
    app.on('web-contents-created', (_, page) => page.on('did-navigate', (_e, url) => { if (!own(url)) return; const p = new URL(url).pathname.slice(1), name = Object.keys(APPS).find(k => APPS[k] === p); if (name) { state.app = name; saveState(); } }));
    if (process.platform === 'win32') app.setUserTasks(Object.keys(APPS).map(k => ({ program: process.execPath, arguments: '--app=' + k, title: TITLES[k], description: 'Open ' + TITLES[k], iconPath: process.execPath, iconIndex: 0 })));
    if (!openArgs(process.argv, process.cwd()).length) openWindow(APPS[state.app] ?? ''); updates.start();
  });
}
