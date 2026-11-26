'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('studyDesktop', { getStartup: () => ipcRenderer.invoke('startup:get'), setStartup: v => ipcRenderer.invoke('startup:set', v), openMini: () => ipcRenderer.invoke('focus:open'), syncFocus: s => ipcRenderer.send('focus:sync', s), onFocusAction: fn => ipcRenderer.on('focus:action', (_e, a) => fn(a)) });
