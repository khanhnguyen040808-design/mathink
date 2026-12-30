const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mathinkDesktop', {
  isDesktop: true,
  reloadFresh: () => ipcRenderer.invoke('reload-fresh'),
  checkAppUpdate: () => ipcRenderer.invoke('check-app-update'),
  installAppUpdate: () => ipcRenderer.invoke('install-app-update'),
  onAppUpdateStatus: (cb) => {
    const handler = (_e, payload) => cb?.(payload);
    ipcRenderer.on('app-update-status', handler);
    return () => ipcRenderer.removeListener('app-update-status', handler);
  }
});
