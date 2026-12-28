import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type MenuItemConstructorOptions } from 'electron';
import { join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { start, type Running } from '../server/main.ts';
import { smoke } from './smoke.ts';

// "--smoke file.json" checks an installed copy end to end in a throwaway folder and quits. The build uses it on every system.
const at = process.argv.indexOf('--smoke'), report = at > 0 ? process.argv[at + 1] : '';
app.setName('Pizza RES-POS');
if (report) app.setPath('userData', mkdtempSync(join(tmpdir(), 'pizza-res-pos-smoke-')));

let win: BrowserWindow | null = null, run: Running | null = null, leaving = false, port: string | null = null, ports: Electron.SerialPort[] = [];
const ours = (url: string) => !!run && new URL(url).origin === run.url;

function open() {
  win = new BrowserWindow({ width: 1366, height: 820, minWidth: 360, minHeight: 520, show: !report, backgroundColor: '#eaf0f0', autoHideMenuBar: true, title: 'Pizza RES-POS', webPreferences: { preload: join(import.meta.dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  // The till never leaves its own pages. Links such as the Pizza Technologies website open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!ours(url)) e.preventDefault(); });
  win.webContents.session.setPermissionRequestHandler((_, __, answer) => answer(false));
  // A scanner on a serial cable: the window asks for a port and this answers with the one chosen in Settings, or with none to only list them.
  win.webContents.session.on('select-serial-port', (e, list, _, answer) => { e.preventDefault(); ports = list; answer(list.find((p) => p.portName === port)?.portId ?? ''); });
  win.on('close', (e) => {
    if (leaving || report || !run?.service.app.device.share || !run.service.app.db.get('SELECT 1 FROM till WHERE active=1')) return;
    if (dialog.showMessageBoxSync(win!, { type: 'question', message: 'Other tills use this computer.', detail: 'They can keep selling while it is closed, but reports, credit sales and tax receipts wait until it is open again.', buttons: ['Keep it open', 'Close'], defaultId: 0, cancelId: 0 }) === 0) e.preventDefault();
  });
  win.on('closed', () => { win = null; });
  return win.loadURL(run!.url);
}

const menu: MenuItemConstructorOptions[] = [
  ...(process.platform === 'darwin' ? [{ role: 'appMenu' } as const] : []), { role: 'editMenu' },
  { label: 'View', submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] }, { role: 'windowMenu' },
];

ipcMain.handle('printers', async (e) => (ours(e.senderFrame?.url ?? '') ? (await e.sender.getPrintersAsync()).map((p) => ({ name: p.name })) : []));
ipcMain.handle('serial', async (e, name: unknown) => {
  if (!ours(e.senderFrame?.url ?? '')) return { ok: false, ports: [] };
  port = typeof name === 'string' ? name : null; ports = [];
  const ok = await e.sender.executeJavaScript('navigator.serial.requestPort().then((p) => { window.posPort = p; return true; }, () => false)', true);
  return { ok, ports: ports.map((p) => ({ name: p.portName, label: p.displayName || p.portName })) };
});
/** Prints the receipt on the page to the chosen printer without a window. Sizes are in microns: 1 px is 1/96 inch. */
ipcMain.handle('print', (e, x: { printer: string; width: number; height: number }) => new Promise<boolean>((ok) => {
  if (!ours(e.senderFrame?.url ?? '')) return ok(false);
  e.sender.print({ silent: true, deviceName: String(x.printer), printBackground: true, margins: { marginType: 'none' }, pageSize: { width: Math.round(Number(x.width) * 1000), height: Math.max(40_000, Math.ceil((Number(x.height) * 25400) / 96) + 4000) } }, (done) => ok(done));
}));

if (!report && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (e) => { if (!run || leaving) return; e.preventDefault(); leaving = true; void run.close().finally(() => app.quit()); });
  void app.whenReady().then(async () => {
    Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
    try {
      run = await start({ dir: join(app.getPath('userData'), 'shop'), web: join(import.meta.dirname, '../web'), port: report ? 0 : 4690, quiet: true });
      await open();
      if (report) await smoke(win!, run, report);
    } catch (e: any) {
      if (report) { console.error(e); return app.exit(1); }
      dialog.showErrorBox('Pizza RES-POS could not start', e.code === 'EADDRINUSE' ? 'Another program on this computer is using port 4690. Close it and open Pizza RES-POS again.' : String(e.message ?? e));
      return app.exit(1);
    }
    if (report) app.quit();
  });
}
