import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('posDesktop', { printers: () => ipcRenderer.invoke('printers'), print: (x: unknown) => ipcRenderer.invoke('print', x), serial: (name: string | null) => ipcRenderer.invoke('serial', name) });
