const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ask', { ...ipcRenderer.sendSync('ask-ready'), done: v => ipcRenderer.send('ask-done', v) });
