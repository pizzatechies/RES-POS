import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { app, type BrowserWindow } from 'electron';
import type { Running } from '../server/main.ts';

/** Sets up a shop that also serves food, searches, sells, serves a table and looks at the real window, all inside the packaged app. Throws if anything is off. */
export async function smoke(win: BrowserWindow, run: Running, file: string) {
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown): Promise<any> => {
    const r = await fetch(run.url + path, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) }), set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await r.json();
    if (!r.ok) throw new Error(`${path}: ${JSON.stringify(data)}`);
    return data;
  };
  const must = (ok: unknown, what: string) => { if (!ok) throw new Error(`Smoke check failed: ${what}`); };
  await call('POST', '/api/setup', { type: 'both', shop: 'Smoke Test Mart', country: 'KE', currency: 'KES', decimals: 2, locale: 'en-KE', language: 'en', owner: 'Test', pin: '1234', demo: true });
  await call('POST', '/api/login', { id: 1, pin: '1234' });
  const [milk] = (await call('GET', '/api/products?q=fresh%20mil')).rows;
  must(milk?.name === 'Fresh milk 500ml', 'name search');
  await call('POST', '/api/shift/open', { float: 0 });
  const sale = await call('POST', '/api/checkout', { uid: randomUUID(), lines: [{ productId: milk.id, qty: 2000 }], total: 12000, payments: [{ method: 'cash', amount: 12000 }] });
  must(sale.no === 'T1-000001' && (await call('GET', '/api/scan/6161100100015')).product.stock === 58_000, 'sale and stock');
  // A table: order, cook, serve, pay.
  const table = (await call('GET', '/api/floor')).areas[0].tables[0], dish = (await call('GET', '/api/products?menu=1&q=ugali')).rows[0], order = randomUUID();
  await call('POST', '/api/orders', { uid: order, kind: 'table', tableId: table.id, guests: 2 });
  await call('POST', `/api/orders/${order}/items`, { items: [{ uid: randomUUID(), productId: dish.id, qty: 1000, note: 'No salt' }], send: true });
  const [slip] = (await call('GET', '/api/kitchen')).tickets;
  must(slip?.table === table.name && slip.items[0].note === 'No salt', 'the kitchen screen');
  await call('POST', '/api/kitchen/done', { items: slip.items.map((i: { uid: string }) => i.uid) });
  await call('POST', `/api/orders/${order}/served`, {});
  const meal = await call('POST', '/api/checkout', { uid: randomUUID(), order, lines: [], total: dish.price, payments: [{ method: 'cash', amount: dish.price }] });
  must(meal.dining.table === table.name && !(await call('GET', '/api/floor')).orders.length, 'paying for a table');
  must((await call('POST', '/api/backups')).files.length === 1, 'backup');
  await win.webContents.session.cookies.set({ url: run.url, name: 'pos', value: cookie.split('=')[1], httpOnly: true, sameSite: 'strict' });
  await win.loadURL(run.url);
  const seen = await win.webContents.executeJavaScript(`new Promise((ok) => { const end = Date.now() + 15000; const look = () => { const tiles = document.querySelectorAll('.tile').length, by = document.querySelector('.by a'); if ((tiles && by) || Date.now() > end) ok({ tiles, by: by && by.href, text: by && by.textContent, logo: !!document.querySelector('.by img')?.naturalWidth, desktop: typeof window.posDesktop?.print }); else setTimeout(look, 100); }; look(); })`);
  must(seen.tiles > 10 && seen.by === 'https://pizzatechnologies.dpdns.org/' && seen.text === 'Pizza Technologies' && seen.logo && seen.desktop === 'function', `window: ${JSON.stringify(seen)}`);
  // A USB scanner is a keyboard that types fast: 13 digits and Enter, with the cursor anywhere.
  const cart = async (want: string) => { let now = ''; for (let i = 0; i < 60 && now !== want; i++) { await new Promise((ok) => setTimeout(ok, 100)); now = await win.webContents.executeJavaScript("[...document.querySelectorAll('.cart .line')].map((l) => l.querySelector('.q').textContent + ' ' + l.children[1].textContent).join('; ')"); } if (now !== want) must(false, `scanned: "${now}" instead of "${want}"; drawn after ${drawnAfter} ms, graphics ${graphics}; ${await win.webContents.executeJavaScript("JSON.stringify({ keys: window.keysSeen, cursor: document.activeElement?.outerHTML.slice(0, 120), hidden: document.hidden, focus: document.hasFocus(), says: [...document.querySelectorAll('[role=alert],[role=status]')].map((x) => x.textContent), screen: document.body.innerText.slice(0, 300) })")}`); };
  // Real key presses. Chromium ignores every key until the window has been drawn once, which takes a while without a graphics card.
  win.show(); win.focus(); win.webContents.focus();
  const from = Date.now(), drawn = () => win.webContents.executeJavaScript("performance.getEntriesByType('paint').length > 0");
  while (!(await drawn()) && Date.now() - from < 40_000) await new Promise((ok) => setTimeout(ok, 100));
  const drawnAfter = (await drawn()) ? Date.now() - from : 'never', graphics = app.getGPUFeatureStatus().gpu_compositing;
  await new Promise((ok) => setTimeout(ok, 300));
  const engine = win.webContents.debugger; engine.attach(); await engine.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
  // Each key carries the time it was pressed, as the computer gives it, so a slow build machine does not turn a scan into typing.
  let at = 0;
  const scan = async (code: string) => {
    at = Math.max(at, Date.now()); const sent: Promise<unknown>[] = [];
    for (const key of [...code, 'Enter']) {
      at += 5; await new Promise((ok) => setTimeout(ok, at - Date.now())); const enter = key === 'Enter', it = { key, code: enter ? key : `Digit${key}`, windowsVirtualKeyCode: enter ? 13 : key.charCodeAt(0), timestamp: at / 1000 };
      sent.push(engine.sendCommand('Input.dispatchKeyEvent', { ...it, type: 'keyDown', text: enter ? '\r' : key }), engine.sendCommand('Input.dispatchKeyEvent', { ...it, type: 'keyUp' }));
    }
    await Promise.all(sent);
  };
  await win.webContents.executeJavaScript("window.keysSeen = []; addEventListener('keydown', (e) => window.keysSeen.push(e.key + '@' + Math.round(e.timeStamp)), true)");
  await scan('6161100100015'); await cart('1 Fresh milk 500ml');
  await win.webContents.executeJavaScript("document.querySelector('.cart .line').focus()"); await scan('6161100100015'); await scan('6161100400025'); await cart('2 Fresh milk 500ml; 1 Sugar 1kg');
  // Scanners on a serial cable: the app must be able to list this computer's ports, even when there are none.
  const list = (await Promise.race([win.webContents.executeJavaScript('window.posDesktop.serial(null)'), new Promise<any>((_, no) => setTimeout(() => no(new Error('Smoke check failed: asking for the serial ports never answered')), 10_000))])).ports as unknown[];
  must(Array.isArray(list), 'serial ports');
  writeFileSync(file, JSON.stringify({ ok: true, ...seen, tableServed: true, keyboardScanner: true, serialPorts: list.length, drawnAfter, graphics, platform: process.platform, arch: process.arch, electron: process.versions.electron, node: process.versions.node, printers: (await win.webContents.getPrintersAsync()).length }, null, 1));
}
