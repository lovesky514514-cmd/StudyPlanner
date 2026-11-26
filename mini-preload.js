'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('miniAPI', { onState: fn => ipcRenderer.on('focus:state', (_e, s) => fn(s)), action: a => ipcRenderer.send('focus:action', a) });
