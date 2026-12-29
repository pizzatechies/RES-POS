// Drives the real screens in Chromium: first start, a sale, a refund, a barcode scanner, an import, eTIMS, phone and keyboard use.
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { start } from '../../server/main.ts';
import { fakeKra, fakeOjo } from '../helpers.ts';

const need = createRequire(import.meta.url);
let playwright; try { playwright = need('playwright'); } catch { playwright = need(join(execSync('npm root -g').toString().trim(), 'playwright')); }
const only = process.argv[2], shots = process.env.SHOTS, scale = Number(process.env.SCALE ?? 1), browser = await playwright.chromium.launch();
if (shots) mkdirSync(shots, { recursive: true });
const flows = [];
const flow = (name, fn, size = { width: 1366, height: 800 }) => { if (!only || name.includes(only)) flows.push({ name, fn, size }); };

async function open(size) {
  const dir = mkdtempSync(join(tmpdir(), 'pos-ui-')), run = await start({ dir, web: join(import.meta.dirname, '../../dist/web'), port: 0, host: '127.0.0.1', quiet: true });
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: scale, locale: 'en-KE', timezoneId: 'Africa/Nairobi', reducedMotion: 'reduce' }), page = await context.newPage(), problems = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/status of (4\d\d|503)/.test(m.text())) problems.push(m.text()); });
  await page.addInitScript(() => { window.printed = 0; window.print = () => { window.printed++; window.lastPrint = document.getElementById('print').innerText; }; });
  await page.goto(run.url);
  const u = {
    dir, run, page, problems, app: run.service.app,
    btn: (name, exact = true) => page.getByRole('button', { name, exact }), dlg: () => page.locator('dialog[open]').last(),
    shot: async (n) => { if (shots) await page.screenshot({ path: join(shots, `${n}.png`) }); },
    setup: async (x = {}) => { await u.btn('Yes, this is the shop computer').click(); await page.getByRole('button', { name: x.type ?? /^Shop or supermarket/ }).click(); await page.getByLabel(/^(Shop name|Name of the restaurant)$/).fill(x.shop ?? 'Mama Njeri Supermarket'); await page.getByLabel('Your name').fill('Amina'); await page.getByLabel('Choose a PIN').fill('1234'); await page.getByRole('button', { name: /^Open the (shop|restaurant)$/ }).click(); await u.pin('1234'); if (!x.type) await page.getByLabel('Scan a barcode or type a name').waitFor(); },
    pin: async (p) => { for (const c of p) await page.getByRole('button', { name: c, exact: true }).last().click(); await u.btn('Continue').last().click(); },
    scan: async (code) => { const n = await page.locator('.cart .line').count(), before = await page.locator('[data-total]').getAttribute('data-total'); const f = page.getByLabel('Scan a barcode or type a name'); await f.fill(code); await f.press('Enter'); await page.waitForFunction(([n, b]) => document.querySelectorAll('.cart .line').length !== n || document.querySelector('[data-total]').dataset.total !== b, [n, before]); },
    total: (n) => page.locator(`[data-total="${n}"]`).waitFor(), go: async (name) => { await page.getByRole('navigation').getByRole('button', { name, exact: true }).click(); },
    openTill: async (n = '5000') => { await u.dlg().getByLabel(/Cash in the drawer now/).fill(n); await u.dlg().getByRole('button', { name: 'Open the till' }).click(); },
    wide: async () => { const x = await page.evaluate(() => { const wide = [...document.querySelectorAll('.main, .main .panel, .main .page > *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.matches('.table')); return [document.documentElement.scrollWidth - innerWidth, wide.map((e) => `${e.className} ${e.scrollWidth}>${e.clientWidth}`).join('; ')]; }); assert.ok(x[0] <= 1 && !x[1], `wider than the screen: ${x}`); },
    close: async () => { await context.close(); await run.close(); rmSync(dir, { recursive: true, force: true }); },
  };
  return u;
}

flow('sale', async (u) => {
  const { page } = u;
  await u.shot('01-start'); const by = page.getByRole('link', { name: 'Pizza Technologies' });
  assert.equal(await by.getAttribute('href'), 'https://pizzatechnologies.dpdns.org');
  await u.setup(); assert.match(await page.locator('footer').innerText(), /Powered by Pizza Technologies/); assert.ok(await page.locator('footer img').evaluate((i) => i.complete && i.naturalWidth > 0), 'the logo loads');
  await u.scan('6161100100015'); await u.scan('6161100100015'); await u.scan('3*6161100400025'); await page.locator('.tile', { hasText: 'Bananas' }).click(); await u.dlg().getByLabel(/Weight/).fill('1.25'); await u.btn('Add to sale').click();
  await u.total(12000 + 57000 + 16250); await u.shot('02-till');
  await page.keyboard.press('F9'); await u.openTill(); await u.dlg().getByText('To pay').waitFor(); await u.dlg().getByLabel('Cash received').fill('6161100100015'); await page.keyboard.press('Enter'); await u.dlg().getByText('looks like a barcode').waitFor(); await u.dlg().getByRole('button', { name: '1,000.00' }).click(); await u.shot('03-pay');
  await u.btn('Finish sale').click(); await u.dlg().getByText('Sale done').waitFor(); assert.match(await u.dlg().innerText(), /147\.00/); await page.waitForFunction(() => window.printed === 1); assert.match(await page.evaluate(() => window.lastPrint), /Bananas/); await u.shot('04-done');
  await u.btn('Next customer').click(); await u.total(0);
  await u.scan('6161100600036'); await u.btn('Discount').first().click(); await u.dlg().getByRole('button', { name: '10%' }).click(); await u.total(35100);
  await u.btn('Hold sale').click(); await page.waitForFunction(() => document.querySelector('[data-total]').dataset.total === '0'); await page.getByRole('button', { name: /Held sales/ }).click(); await u.dlg().getByRole('button', { name: /Toilet paper/ }).click(); await page.waitForFunction(() => document.querySelector('[data-total]').dataset.total === '35100');
  await u.btn('M-Pesa').click(); await u.dlg().getByLabel('Payment code').fill('SKJ4H7'); await u.btn('Finish sale').click(); await u.btn('Next customer').click();
  await u.go('Sales'); await page.getByLabel('Find a sale').fill('SKJ4H7'); await page.getByRole('button', { name: 'T1-000002' }).click(); await u.dlg().getByRole('button', { name: 'Refund', exact: true }).click(); await u.btn('Everything is coming back').click(); await u.dlg().getByLabel('Reason').fill('Torn pack'); await u.dlg().getByRole('button', { name: /^Refund / }).click(); await u.dlg().getByText('Refund done').waitFor(); await u.shot('05-refund'); await u.btn('Done').click();
  await u.go('Cash-up'); await page.getByLabel(/Cash you counted/).fill('5850'); await page.getByText('Short by').waitFor(); await u.shot('06-cashup'); await u.btn('Close the till and print the Z report').click(); await u.dlg().getByText('Z report 1').first().waitFor(); await u.shot('07-z');
});
flow('office', async (u) => {
  const { page } = u; await u.setup();
  await u.go('Products'); await u.shot('10-products'); await u.btn('Import a spreadsheet').click(); await page.setInputFiles('input[type=file]', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('Item name,Barcode,Selling price,Section\nHoney 500g,777000111,650,Pantry\nBroken,777000112,free,Pantry\n') });
  await u.btn('Import products').waitFor(); await u.shot('11-import'); await u.btn('Import products').click(); await page.getByText('Import finished.').waitFor(); assert.match(await u.dlg().innerText(), /"free" is not a price/); await u.btn('Done').click();
  await page.getByLabel('Find a product').fill('honey'); await page.getByRole('button', { name: 'Honey 500g' }).click(); await u.btn('Promotion and more details').click(); await u.dlg().getByLabel('Promotion price').fill('599'); await u.dlg().getByLabel('In stock').fill('4'); await u.shot('12-product'); await u.btn('Save product').click(); await page.getByText('Saved').waitFor();
  await u.go('Stock'); await u.btn('Receive a delivery').click(); await u.dlg().getByLabel('Supplier').fill('Mzuri'); await u.dlg().getByLabel('Add a product').fill('777000111'); await u.dlg().getByLabel('Add a product').press('Enter'); await u.dlg().getByLabel('Arrived: Honey 500g').fill('12'); await u.shot('13-delivery'); await u.btn('Add to stock').click(); await page.getByText('Delivery added to stock').waitFor(); assert.equal(u.app.db.get("SELECT stock FROM product WHERE name='Honey 500g'").stock, 16000);
  await u.go('Customers'); await u.btn('New customer').click(); await u.dlg().getByLabel('Name').fill('Wanjiru Kamau'); await u.dlg().getByLabel('Phone').fill('0712000111'); await u.btn('Save customer').click(); await page.getByRole('button', { name: 'Wanjiru Kamau' }).waitFor();
  const now = Date.now(), db = u.app.db, items = db.all('SELECT id,name,price,cost FROM product LIMIT 12'); let n = 0;
  for (let d = 29; d >= 0; d--) for (let k = 0; k < 5 + ((d * 7) % 9); k++) { const p = items[(d * 3 + k) % items.length], q = 1 + (k % 4), t = p.price * q, id = `s${n++}`; db.insert('sale', { uid: id, no: `S-${n}`, kind: 'sale', at: now - d * 86400000 - k * 60000, till: k % 3 ? 'T1' : 'T2', staff_id: 1, staff_name: k % 2 ? 'Amina' : 'Musa', subtotal: t, discount: 0, tax: 0, rounding: 0, total: t, cost: p.cost * q, taxes: '[]', points: 0, synced: 1, sig_state: 'none' }); db.insert('sale_item', { sale_uid: id, n: 1, product_id: p.id, name: p.name, price: p.price, qty: q * 1000, gross: t, discount: 0, tax_code: 'A', tax: 0, total: t, cost: p.cost * q }); db.insert('payment', { sale_uid: id, n: 1, method: k % 3 ? 'mobile' : 'cash', label: k % 3 ? 'M-Pesa' : 'Cash', kind: k % 3 ? 'mobile' : 'cash', amount: t }); }
  await u.go('Reports'); await u.btn('Last 30 days').click(); await page.locator('.chart path').nth(20).waitFor(); await page.locator('.chart .hit').nth(22).hover(); await page.locator('.tip').waitFor(); await u.shot('14-reports'); await u.wide(); await u.btn('Show the figures').click(); assert.ok((await page.locator('table').first().locator('tr').count()) > 20);
});
/** Types the way a USB scanner does: a few milliseconds for each key, wherever the cursor happens to be. */
// A pretend USB scanner: keys 5 ms apart by the computer's own clock, as a real one is, so a slow test machine does not turn it into typing.
const lines = new WeakMap();
const gun = async (page, code, end = 'Enter') => {
  if (!lines.has(page)) lines.set(page, { to: await page.context().newCDPSession(page), at: 0 });
  const line = lines.get(page), keys = [...code, ...[end].flat().filter(Boolean)], sent = [];
  // Nobody clicks and scans in the same blink, so let the screen catch up first. Scans one after another get no pause.
  if (Date.now() - line.at > 25) await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => setTimeout(ok))))));
  line.at = Math.max(line.at, Date.now());
  for (const key of keys) {
    line.at += 5; await new Promise((ok) => setTimeout(ok, line.at - Date.now())); const c = key.toUpperCase(), one = key.length === 1, text = one ? key : key === 'Enter' ? '\r' : undefined;
    const it = { key, code: !one ? key : /\d/.test(key) ? `Digit${key}` : /[A-Z]/.test(c) ? `Key${c}` : key === '-' ? 'Minus' : '', windowsVirtualKeyCode: { Enter: 13, Tab: 9, '-': 189 }[key] ?? c.charCodeAt(0), timestamp: line.at / 1000 };
    sent.push(line.to.send('Input.dispatchKeyEvent', { ...it, type: text ? 'keyDown' : 'rawKeyDown', ...(text && { text }) }), line.to.send('Input.dispatchKeyEvent', { ...it, type: 'keyUp' }));
  }
  await Promise.all(sent);
};
flow('scanner', async (u) => {
  const { page } = u, MILK = '6161100100015', SUGAR = '6161100400025', milk = (n) => `${n} Fresh milk 500ml`, sugar = (n) => `${n} Sugar 1kg`;
  await page.addInitScript(() => {
    window.beeps = 0; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.beeps++; return start.apply(this, a); };
    // A pretend scanner on a serial cable.
    let out = null; const port = { log: [], readable: null, open: async (x) => { port.log.push(x); port.readable = new ReadableStream({ start: (c) => { out = c; } }); }, close: async () => { port.readable = null; }, setSignals: async () => {} };
    window.cable = { port, send: (s) => out.enqueue(new TextEncoder().encode(s)), pull: () => out.error(new Error('unplugged')) }; Object.defineProperty(navigator, 'serial', { value: { requestPort: async () => port, getPorts: async () => [port] } });
  });
  await page.reload(); await u.setup(); const beeps = () => page.evaluate(() => window.beeps), open = () => page.locator('dialog[open]').count();
  const cart = async (...want) => { const w = want.join('; '), read = () => page.evaluate(() => [...document.querySelectorAll('.cart .line')].map((l) => `${l.querySelector('.q').textContent} ${l.children[1].textContent}`).join('; ')); await page.waitForFunction(([w]) => [...document.querySelectorAll('.cart .line')].map((l) => `${l.querySelector('.q').textContent} ${l.children[1].textContent}`).join('; ') === w, [w], { timeout: 4000 }).catch(async () => assert.equal(await read(), w)); await page.waitForTimeout(150); assert.equal(await read(), w); assert.equal(await page.getByLabel('Scan a barcode or type a name').inputValue(), ''); };
  // The first answer comes last, and the sale still lists the items in the order they were scanned.
  let slow = 300; await page.route('**/api/scan/**', async (r) => { const ms = slow; slow = 0; await new Promise((ok) => setTimeout(ok, ms)); await r.continue(); }); await gun(page, SUGAR); await gun(page, MILK); await cart(sugar(1), milk(1)); await page.unroute('**/api/scan/**'); await u.btn('Clear sale').click(); await u.dlg().getByRole('button', { name: 'Clear sale' }).click(); await page.locator('dialog[open]').waitFor({ state: 'detached' });
  // Every ending a scanner can send, and an extra Enter that must not open the payment window.
  await gun(page, MILK); await cart(milk(1)); await gun(page, MILK, 'Tab'); await cart(milk(2)); await gun(page, MILK, ''); await cart(milk(3)); await gun(page, MILK, ['Enter', 'Enter']); await cart(milk(4)); assert.equal(await open(), 0);
  // Five quick scans while the shop computer answers slowly: none is lost, and the order is kept.
  await page.route('**/api/scan/**', async (r) => { await new Promise((ok) => setTimeout(ok, 80)); await r.continue(); }); for (let i = 0; i < 6; i++) { await gun(page, i % 2 ? SUGAR : MILK); await page.waitForTimeout(20); } await cart(milk(7), sugar(3)); await page.unroute('**/api/scan/**');
  // The cursor on a button, in a half-typed search, and "3*" typed before the scan.
  await page.locator('.cart .line').first().focus(); await gun(page, MILK); await cart(milk(8), sugar(3)); await page.getByLabel('Scan a barcode or type a name').fill('unga'); await gun(page, SUGAR); await cart(milk(8), sugar(4)); await page.getByLabel('Scan a barcode or type a name').fill('3*'); await gun(page, SUGAR); await cart(milk(8), sugar(7));
  // An unknown code beeps and sells nothing, even when it looks like the start of a name.
  assert.equal(await beeps(), 0); await gun(page, '9999999999994'); await page.getByText('Nothing found for 9999999999994').waitFor(); assert.equal(await beeps(), 1); await gun(page, 'avocad'); await page.getByText('Nothing found for avocad').waitFor(); await cart(milk(8), sugar(7)); let heard = await beeps();
  // Windows with numbers or buttons in them: nothing changes, nothing is pressed, and the cashier hears it.
  const refused = async (box, value) => { await gun(page, SUGAR); await page.getByText('Finish with this window first').waitFor(); assert.equal(await open(), 1); assert.equal(await beeps(), ++heard); if (box) assert.equal(await u.dlg().getByLabel(box).inputValue(), value); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog[open]')); };
  await page.locator('.cart .line').first().click(); await u.btn('Quantity').click(); await refused('Quantity', '8'); await u.btn('Price').click(); await refused('Price', '60.00'); await u.btn('Clear sale').click(); await refused(); await u.btn('Discount').last().click(); await refused('Percent off', ''); await cart(milk(8), sugar(7));
  await page.keyboard.press('F9'); await u.openTill(); await u.dlg().getByText('To pay').waitFor(); await refused('Cash received', '1,810.00'.replace(',', '')); await cart(milk(8), sugar(7));
  // The cursor starts in the cash box, so the cashier can type the cash and press Enter.
  await page.keyboard.press('F9'); await u.dlg().getByText('To pay').waitFor(); await page.keyboard.type('2000', { delay: 90 }); await page.keyboard.press('Enter'); await u.dlg().getByText('Sale done').waitFor(); assert.match(await u.dlg().innerText(), /190\.00/); const no = await page.evaluate(() => /T1-\d+/.exec(document.querySelector('dialog').innerText)[0]); await u.shot('60-receipt-bars'); if (shots) await u.dlg().locator('.bars').screenshot({ path: join(shots, '61-bars.png') });
  // The next customer's first item closes the finished sale and starts the new one.
  await gun(page, SUGAR); await cart(sugar(1)); assert.equal(await open(), 0); assert.equal(await beeps(), heard); await u.btn('Clear sale').click(); await u.dlg().getByRole('button', { name: 'Clear sale' }).click();
  // Refund: scan the receipt, then the items that come back.
  await u.btn('Refund').click(); await gun(page, no); await u.dlg().getByText('Coming back').first().waitFor(); await gun(page, MILK); await gun(page, MILK); await page.waitForFunction(() => document.querySelector('dialog tbody input').value === '2'); await gun(page, '6161100600012'); await page.getByText('That item is not on this receipt').waitFor(); await page.keyboard.press('Escape');
  // A delivery: each scan counts one, a typed number replaces it, and the next scan does not land in the count.
  await u.go('Stock'); await page.getByRole('heading', { name: 'Stock', exact: true }).waitFor(); await gun(page, MILK); await page.getByText('Open the till to sell it').waitFor(); await u.btn('Receive a delivery').click(); const rows = async (w) => page.waitForFunction(([w]) => [...document.querySelectorAll('dialog tbody tr')].map((r) => `${r.cells[0].innerText}=${r.querySelector('input').value}`).join('; ') === w, [w]);
  await gun(page, MILK); await rows('Fresh milk 500ml=1'); await gun(page, MILK); await rows('Fresh milk 500ml=2'); await page.keyboard.type('24', { delay: 90 }); await gun(page, SUGAR); await rows('Fresh milk 500ml=24; Sugar 1kg=1'); await u.shot('62-delivery'); await u.dlg().getByLabel('Supplier').fill('Mzuri'); await gun(page, SUGAR); await rows('Fresh milk 500ml=24; Sugar 1kg=2'); assert.equal(await u.dlg().getByLabel('Supplier').inputValue(), 'Mzuri'); await page.keyboard.press('Escape');
  // Products: find by scan, and add a barcode with the cursor in another box. Customers: a new points card.
  await u.go('Products'); await gun(page, SUGAR); await page.getByRole('button', { name: 'Sugar 1kg' }).click(); await u.dlg().getByLabel('Price').first().focus(); const price = await u.dlg().getByLabel('Price').first().inputValue(); await gun(page, '6009876543219'); await page.getByText('Barcode added').waitFor(); assert.equal(await u.dlg().getByLabel('Price').first().inputValue(), price); assert.equal(await u.dlg().getByLabel('Barcodes').inputValue(), `${SUGAR}\n6009876543219`); await u.btn('Save product').click(); await page.getByText('Saved').waitFor();
  await u.go('Customers'); await u.btn('New customer').click(); await page.keyboard.type('Wanjiru', { delay: 90 }); await gun(page, 'CARD-7781'); await page.waitForFunction(() => [...document.querySelectorAll('dialog input')].some((i) => i.value === 'CARD-7781')); assert.equal(await u.dlg().getByLabel('Name').inputValue(), 'Wanjiru'); await u.btn('Save customer').click(); await page.getByRole('button', { name: 'Wanjiru' }).waitFor();
  await u.go('Till'); await gun(page, 'CARD-7781'); await page.locator('.who', { hasText: 'Wanjiru' }).waitFor(); await gun(page, '6009876543219'); await cart(sugar(1)); await gun(page, ']E06161100400025'); await cart(sugar(2)); await gun(page, '010616110010001517270101'); await cart(sugar(2), milk(1));
  // Settings: the test page, then a scanner on a cable, which reconnects after it is unplugged.
  await u.go('Settings'); await page.getByRole('tab', { name: 'Scanner' }).click(); await gun(page, MILK, ''); await page.getByText('The scanner works.').waitFor(); await page.getByText('sends nothing after the code').waitFor(); await gun(page, MILK); await page.getByText('Fresh milk 500ml, ').waitFor(); await page.getByText('sends nothing after the code').waitFor({ state: 'detached' });
  await u.btn('Choose the scanner').click(); await page.getByText('Connected. Scan a product').waitFor(); assert.deepEqual(await page.evaluate(() => window.cable.port.log), [{ baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1 }]); await u.wide(); await u.shot('63-scanner'); await page.evaluate(() => window.cable.send('61611004')); await page.evaluate(() => window.cable.send('00025\r\n')); await page.getByText('Sugar 1kg, ').waitFor();
  heard = await beeps(); await u.go('Reports'); await page.getByRole('heading', { name: 'Reports' }).waitFor(); await page.evaluate((c) => window.cable.send(`${c}\r`), MILK); await page.getByText('Open the till to sell it').waitFor(); assert.equal(await beeps(), heard + 1);
  await u.go('Till'); await page.locator('.cart .line').first().waitFor(); await page.evaluate((c) => window.cable.send(`${c}\r`), MILK); await cart(sugar(2), milk(2)); await page.evaluate(() => window.cable.pull()); await page.locator('footer', { hasText: 'Scanner not connected' }).waitFor(); await page.waitForFunction(() => window.cable.port.log.length === 2, null, { timeout: 6000 }); await page.locator('footer', { hasText: 'Scanner not connected' }).waitFor({ state: 'detached' }); await page.evaluate((c) => window.cable.send(c), MILK); await cart(sugar(2), milk(3));
  // Signing in: a scan is not a PIN.
  await u.btn('Sign out').click(); await page.locator('.pins').waitFor(); await gun(page, MILK); await page.waitForTimeout(200); assert.equal(await page.locator('.pins i.on').count(), 0); assert.equal(await page.getByRole('alert').filter({ hasText: 'PIN' }).count(), 0);
});
flow('settings', async (u) => {
  const { page } = u; await u.setup(); await u.go('Settings'); const tab = async (n) => { await page.getByRole('tab', { name: n, exact: true }).click(); await u.wide(); };
  for (const [i, n] of ['Shop', 'Look', 'Till screen', 'Money and tax', 'Payment types', 'Receipt', 'Printer', 'Scanner', 'Points', 'KRA eTIMS', 'Staff and roles', 'Tills and phones', 'Words', 'Backups'].entries()) { await tab(n); await u.shot(`2${String.fromCharCode(97 + i)}-${n.toLowerCase().replace(/ /g, '-')}`); }
  await tab('Look'); await u.btn('Dark').click(); await u.btn('#7a2e6b').click(); await u.btn('Left').click(); await u.btn('Save changes').click(); await page.getByText('Saved').waitFor(); assert.equal(await page.evaluate(() => document.documentElement.dataset.mode), 'dark');
  await tab('Words'); await page.getByLabel('Find a word').fill('Customers'); await page.getByLabel('Customers', { exact: true }).fill('Members'); await u.btn('Save changes').click(); await page.getByRole('navigation').getByText('Members').waitFor();
  await tab('Till screen'); await page.getByLabel('Product name or barcode').fill('avocado'); await u.btn('Add product').click(); await u.btn('Save changes').click(); await page.getByText('Saved').last().waitFor(); await u.go('Till'); await page.locator('.tile.quick', { hasText: 'Avocado' }).click(); await u.total(2500); await u.scan('6161100100039'); await u.shot('30-dark-left');
  await u.go('Settings'); await tab('Shop'); await page.getByLabel('Language').selectOption('ar'); await u.btn('Save changes').click(); await page.waitForFunction(() => document.documentElement.dir === 'rtl'); await u.wide(); await page.getByRole('navigation').getByRole('button').first().click(); await page.locator('.board').waitFor(); await u.shot('31-arabic');
});
flow('etims', async (u) => {
  const { page } = u, kra = await fakeKra(); u.app.fetch = (a, o) => fetch(String(a).replace('https://etims-api-sbx.kra.go.ke/etims-api', kra.url), o);
  try {
    await u.setup(); await u.go('Settings'); await page.getByRole('tab', { name: 'KRA eTIMS' }).click(); await page.getByLabel('KRA PIN').fill('P051234567X'); await page.getByLabel('Device serial number').fill('DVC-1'); await u.btn('Activate').click(); await page.getByText('Activated but switched off').waitFor();
    await u.btn('Load the KRA item list').click(); await page.getByText('1 item classes loaded').waitFor(); await page.getByLabel('KRA item class').fill('5013170000'); await u.btn('Save changes').click(); await page.getByText('Saved').waitFor(); await u.btn('Switch eTIMS on').click(); await page.getByText('On, using the KRA test server').waitFor(); await page.locator('footer', { hasText: 'eTIMS ready' }).waitFor(); await u.shot('40-etims');
    await u.go('Till'); await u.scan('6161100600012'); await page.keyboard.press('F9'); await u.openTill(); await u.btn('Finish sale').click(); await u.dlg().getByText('SCU INFORMATION').waitFor(); assert.equal(await u.dlg().locator('.qr').count(), 1); await u.dlg().locator('.paper').scrollIntoViewIfNeeded(); await u.shot('41-tax-receipt'); if (shots) await u.dlg().locator('.paper').screenshot({ path: join(shots, '42-paper.png') }); await u.btn('Next customer').click();
    kra.dropReply = true; await u.scan('6161100600012'); await page.keyboard.press('F9'); await u.btn('Finish sale').click(); await u.dlg().getByText('KRA has not signed this receipt yet').waitFor(); assert.equal(await u.dlg().locator('.paper').count(), 0); assert.equal(await page.evaluate(() => window.printed), 1); await u.shot('43-waiting'); await u.dlg().getByText('SCU INFORMATION').waitFor({ timeout: 12000 }); await page.waitForFunction(() => window.printed === 2);
    assert.deepEqual(kra.sales().map((x) => x.invcNo), [1, 2, 2]);
  } finally { kra.close(); }
});
flow('ojo', async (u) => {
  const { page } = u, ojo = await fakeOjo(), foot = page.locator('footer'), again = async () => { await u.run.service.ojo.now; u.run.service.ojo.hurry(); await u.run.service.ojo.run(); }, sell = async () => { await u.go('Till'); await u.scan('6161100600012'); await u.btn('Card').click(); await u.btn('Finish sale').click(); await u.dlg().getByText('Sale done').waitFor(); await u.btn('Next customer').click(); }, look = async () => { await u.go('Settings'); await page.getByRole('tab', { name: 'Ojo Sentinels' }).click(); };
  try {
    await u.setup(); await look(); await page.getByText('Not connected. Nothing is being sent.').waitFor(); await u.shot('45-ojo-off');
    const at = page.getByLabel('Address for this shop'); await at.fill(ojo.url.replace('/pos', '/bank')); await u.btn('Connect').click(); await page.getByText('That address is not for a till').waitFor();
    await at.fill(ojo.url); await u.btn('Connect').click(); await page.getByText(`Connected to 127.0.0.1:${ojo.port}.`).waitFor(); assert.ok(!(await page.content()).includes('k3secret'));
    await page.getByLabel('Also send the products on each sale').check(); await u.btn('Save changes').click(); await page.getByText('Saved').waitFor();
    await u.go('Till'); await u.scan('6161100600012'); await u.btn('Card').click(); await u.openTill(); await u.btn('Finish sale').click(); await u.dlg().getByText('Sale done').waitFor(); await u.btn('Next customer').click(); await again(); assert.equal(ojo.got[0].items[0].barcode, '6161100600012');
    await look(); await page.getByText('Last sent').waitFor(); await u.shot('46-ojo-on'); await u.wide();
    ojo.mode = 'busy'; await sell(); await foot.getByText('Ojo Sentinels is not connected').waitFor(); await look(); await page.getByText('Selling carries on, and sales are sent later. Waiting to be sent: 1.').waitFor(); await u.shot('47-ojo-down');
    ojo.mode = 'up'; ojo.locked.add('T1'); await again(); await foot.getByText('Ojo Sentinels needs a look: 1').waitFor(); await page.getByText('Not accepted: Register T1 is locked').waitFor();
    ojo.locked.clear(); ojo.mode = 'cut'; await sell(); await again(); ojo.mode = 'up'; await again(); await look(); await page.getByText('This may have arrived already.').waitFor(); await u.shot('48-ojo-look'); await u.wide(); await page.setViewportSize({ width: 390, height: 844 }); await page.getByRole('heading', { name: 'Needs a look' }).scrollIntoViewIfNeeded(); await u.shot('49-ojo-phone'); await u.wide(); await page.setViewportSize({ width: 1366, height: 800 });
    await u.btn('It arrived').click(); await page.getByText('This may have arrived already.').waitFor({ state: 'detached' }); await u.btn('Send again').click(); await page.getByRole('heading', { name: 'Needs a look' }).waitFor({ state: 'detached' }); await again(); assert.equal(ojo.got.length, 3);
    await u.btn('Disconnect').click(); await page.getByText('Not connected. Nothing is being sent.').waitFor(); await sell(); assert.equal(ojo.got.length, 3);
  } finally { ojo.close(); }
});
flow('phone', async (u) => {
  const { page } = u; await u.setup(); await u.wide(); await u.shot('50-phone'); await page.locator('.tile', { hasText: 'Avocado' }).click(); await page.locator('.swap').getByRole('button', { name: /Sale/ }).click(); await page.locator('.board').waitFor(); await u.shot('51-phone-sale'); await u.btn('Cash').click(); await u.openTill('0'); await u.btn('Finish sale').click(); await u.dlg().getByText('Sale done').waitFor(); await u.btn('Next customer').click();
  for (const n of ['Sales', 'Products', 'Stock', 'Customers', 'Cash-up', 'Reports', 'Settings']) { await u.go(n); await page.waitForTimeout(250); await u.wide(); } await u.go('Reports'); await u.shot('52-phone-reports');
}, { width: 390, height: 844 });

const table = (page, n) => page.locator(`[data-table="${n}"]`);
flow('restaurant', async (u) => {
  const { page } = u; await page.waitForLoadState('networkidle'); await u.shot('60-first'); await u.btn('Yes, this is the shop computer').click(); await u.shot('61-kinds'); await page.reload();
  await u.setup({ type: /^Restaurant, café or bar/, shop: 'Nyama Yetu Grill' });
  await table(page, '4').click(); await u.shot('62-guests'); await u.dlg().getByRole('button', { name: '4', exact: true }).click();
  const tile = (n) => page.locator('.tile', { hasText: n });
  await tile('Cheeseburger').click(); await u.dlg().getByRole('button', { name: /Well done/ }).click(); await u.dlg().getByRole('button', { name: /Avocado/ }).click(); await u.dlg().getByRole('button', { name: 'No onions' }).click(); await u.shot('63-choose'); await u.dlg().getByRole('button', { name: /^Add to the order/ }).click(); await u.total(93000);
  await tile('Soda 300ml').click(); await u.total(103000); await tile('Soda 300ml').click(); await u.total(113000); await tile('Chicken wings').click(); await u.dlg().getByRole('button', { name: 'Hot' }).click(); await u.dlg().getByRole('button', { name: /^Add to the order/ }).click(); await u.total(168000); await u.shot('64-order');
  await page.getByRole('button', { name: /^Send to the kitchen/ }).click(); await table(page, '4').filter({ hasText: 'Cooking' }).waitFor();
  await page.getByRole('button', { name: 'New takeaway' }).click(); await u.dlg().getByLabel('Name to call').fill('Otieno'); await u.dlg().getByRole('button', { name: 'Start the order' }).click(); await tile('Margherita').click(); await u.dlg().getByRole('button', { name: /^Large/ }).click(); await u.dlg().getByRole('button', { name: /^Add to the order/ }).click(); await u.total(125000); await page.getByRole('button', { name: /^Send to the kitchen/ }).click(); await page.getByText('Sent to the kitchen').waitFor();
  await u.go('Kitchen'); await page.locator('.slip').nth(1).waitFor(); assert.match(await page.locator('.slip').first().innerText(), /Table 4[\s\S]*Cheeseburger[\s\S]*Well done[\s\S]*No onions/); await u.shot('65-kitchen'); await page.locator('.slip').first().getByRole('button', { name: 'Ready', exact: true }).click(); await page.waitForFunction(() => document.querySelectorAll('.slip').length === 1);
  await u.go('Tables'); await table(page, '4').filter({ hasText: 'Food ready' }).waitFor(); await u.shot('66-floor'); await table(page, '4').click(); await page.getByRole('button', { name: /^Food is on the table/ }).click(); await page.getByText('Served').first().waitFor();
  // One guest pays for the burger, the rest is split between two.
  await page.locator('.line', { hasText: 'Chicken wings' }).click(); await u.btn('Cancel this').click(); await u.dlg().getByRole('button', { name: 'It took too long' }).click(); await u.shot('67-cancel'); await u.dlg().getByRole('button', { name: 'Cancel this' }).click(); await u.total(113000);
  await u.btn('Split the bill').click(); await u.dlg().getByRole('button', { name: 'Choose Cheeseburger' }).click(); await u.dlg().getByRole('button', { name: /^Pay Ksh/ }).waitFor(); await u.shot('68-split'); await u.dlg().getByRole('button', { name: /^Pay Ksh/ }).click(); await page.getByText('Open the till before selling.').waitFor();
  await u.dlg().getByRole('button', { name: 'Close' }).click(); await u.go('Cash-up'); await u.btn('Open the till').click(); await u.openTill(); await u.go('Tables'); await table(page, '4').click();
  await u.btn('Split the bill').click(); await u.dlg().getByRole('button', { name: 'Choose Cheeseburger' }).click(); await u.dlg().getByRole('button', { name: /^Pay Ksh/ }).click(); await u.dlg().getByText('To pay').waitFor(); await u.dlg().getByRole('button', { name: /^10%/ }).click(); assert.equal(await u.dlg().getByLabel('Cash received').inputValue(), '1023.00', 'the box follows the tip'); await u.shot('69-pay'); await u.dlg().getByLabel('Cash received').fill('1100'); await u.btn('Finish sale').click(); await u.dlg().getByText('Sale done').waitFor(); assert.match(await u.dlg().innerText(), /77\.00/); assert.match(await u.dlg().innerText(), /Table 4/); await u.shot('70-paid'); await u.btn('Done').click(); await u.total(20000);
  await u.btn('Split the bill').click(); await u.dlg().getByRole('button', { name: 'Evenly' }).click(); await u.dlg().getByRole('group', { name: 'How many people?' }).getByRole('button', { name: /One less/ }).click(); await u.dlg().getByRole('group', { name: 'How many people?' }).getByRole('button', { name: /One less/ }).click(); await u.dlg().getByRole('button', { name: 'Start with the first person' }).click(); await u.dlg().getByRole('button', { name: 'M-Pesa' }).click(); await u.dlg().getByRole('button', { name: /^Take Ksh/ }).click(); await u.dlg().getByText('Person 2 of 2').waitFor(); await u.btn('Finish sale').click(); await u.btn('Done').click(); await table(page, '4').filter({ hasText: 'seats' }).waitFor();
  // A counter sale gets a number to call and goes to the kitchen by itself.
  await u.go('Till'); await tile('Chips').first().click(); await u.btn('Takeaway').click(); await u.shot('71-till'); await u.btn('Card').click(); await u.btn('Finish sale').click(); await u.dlg().getByText('Sale done').waitFor(); await u.shot('72-number'); await u.btn('Next customer').click();
  await u.go('Kitchen'); await page.locator('.slip', { hasText: 'Chips' }).waitFor();
  await u.go('Reports'); await page.getByText('Spent by each guest').waitFor(); await page.getByText('It took too long').waitFor(); await u.shot('73-reports');
  await u.go('Products'); await u.btn('Choices').click(); await u.dlg().getByRole('button', { name: /^Size/ }).click(); await u.shot('74-choice'); await u.dlg().getByRole('button', { name: 'Close' }).click(); await u.dlg().getByRole('button', { name: 'Close' }).click(); await page.getByLabel('Find a product').fill('cheeseburger'); await page.getByRole('button', { name: 'Cheeseburger' }).click(); await u.dlg().getByText('Burger buns').waitFor(); await u.shot('75-dish'); await u.dlg().getByRole('button', { name: 'Close' }).click();
  await u.go('Settings'); await page.getByRole('tab', { name: 'Tables and tips' }).click(); await u.btn('Add a table').click(); await page.getByLabel('Name or number').fill('Garden 1'); await u.shot('76-plan'); await u.btn('Save the floor plan').click(); await page.getByText('Saved').waitFor(); await page.getByLabel('Add a service charge').check(); await u.btn('Save changes').click(); await u.shot('77-service');
  await page.getByRole('tab', { name: 'Kitchen', exact: true }).click(); await u.shot('78-stations'); await u.wide();
});
flow('waiter-phone', async (u) => {
  const { page } = u; await u.setup({ type: /^Restaurant, café or bar/, shop: 'Nyama Yetu Grill' }); await u.shot('80-phone-tables'); await u.wide();
  await table(page, '2').click(); await u.dlg().getByRole('button', { name: '2', exact: true }).click(); await page.locator('.tile', { hasText: 'Ugali' }).first().click(); await page.getByRole('button', { name: /^Table 2 / }).click(); await u.total(10000); await u.shot('81-phone-order'); await page.getByRole('button', { name: /^Send to the kitchen/ }).click(); await u.go('Kitchen'); await page.locator('.slip').waitFor(); await u.shot('82-phone-kitchen'); await u.wide();
}, { width: 390, height: 844 });

const results = await Promise.all(flows.map(async ({ name, fn, size }) => {
  const u = await open(size); try { await fn(u); assert.deepEqual(u.problems, []); return `ok      ${name}`; } catch (e) { if (shots) await u.page.screenshot({ path: join(shots, `failed-${name}.png`) }).catch(() => {}); return `FAILED  ${name}: ${e.message.split('\n').slice(0, 6).join('\n        ')}${/run\.mjs:\d+:\d+/.exec(e.stack ?? '')?.[0].replace(/^/, '\n        at ') ?? ''}${u.problems.length ? `\n        page errors: ${u.problems.join('; ')}` : ''}`; } finally { await u.close(); }
}));
await browser.close(); console.log(results.join('\n')); process.exit(results.some((r) => r.startsWith('FAILED')) ? 1 : 0);
