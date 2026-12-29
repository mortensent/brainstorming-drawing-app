// What the pages can use of this computer (see shared/places.js). Everything is checked again in main.js.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
if (location.protocol === 'app:' || location.href === 'about:blank') {
  const ask = name => (...a) => ipcRenderer.invoke(name, ...a);
  let onFlush = null, onTablet = null, onLane = null;
  ipcRenderer.on('lane', (_e, m) => onLane?.(m));
  ipcRenderer.on('tablet', (_e, m) => onTablet?.(m));
  ipcRenderer.on('flush', async (_e, n) => { try { await onFlush?.(); } catch { } ipcRenderer.send('flushed', n); });
  contextBridge.exposeInMainWorld('desktop', {
    device: ipcRenderer.sendSync('device'),
    pickOpen: ask('pickOpen'), pickSave: ask('pickSave'), read: ask('read'), write: ask('write'), stat: ask('stat'), recent: ask('recent'), show: ask('show'), showing: ask('showing'),
    dropped: file => ipcRenderer.invoke('dropped', webUtils.getPathForFile(file)),
    server: ask('server'), setServer: ask('setServer'),
    prompt: (text, value) => ipcRenderer.sendSync('ask', text, value),
    onFlush: fn => { onFlush = fn; },
    tablet: { list: ask('tabletList'), connect: ask('tabletConnect'), send: ask('tabletSend'), close: ask('tabletClose'), resume: ask('tabletResume'), settings: ask('bluetoothSettings'), on: fn => { onTablet = fn; } },
    lane: { join: ask('laneJoin'), send: ask('laneSend'), leave: ask('laneLeave'), on: fn => { onLane = fn; } },
    stage: { screens: ask('screens'), show: ask('stageShow'), hide: ask('stageHide') },
    updates: { installed: ask('version'), check: ask('update') },
  });
}
