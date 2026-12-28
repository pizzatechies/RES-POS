import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { deflateRawSync } from 'node:zlib';
import { addProduct, sell, shopServer, until } from './helpers.ts';

async function load(s: any, body: any, map = {}) {
  const r = await fetch(`${s.run.url}/api/import`, { method: 'POST', body, headers: { cookie: (await login(s)), 'Content-Type': 'application/octet-stream' } }), up: any = await r.json();
  if (r.status !== 200) return { up, status: r.status };
  await s.post(`/api/import/${up.id}`, { map: { ...up.map, ...map } });
  return { up, status: 200, p: await until(async () => { const p = await s.get('/api/import'); return p.state !== 'running' && p; }) };
}
const login = async (s: any) => { const r = await fetch(`${s.run.url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"id":1,"pin":"1234"}' }); return r.headers.get('set-cookie')!.split(';')[0]; };

test('a messy spreadsheet: good rows land, bad rows are listed', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const csv = '\uFEFFProduct Name;Barcode;Selling Price;Cost price;Department;VAT;Qty\r\n"Milk; ""long life""";0012345678905;1.234,50;900;Dairy;16;12,5\r\nNo price;1;free;;;;\r\n;2;50;;;;\r\nBread;6161100200012|999;65;40;Bakery;Exempt;3\r\n\r\nBread again;999;70;;bakery;;\r\nBad tax;5;10;;;77;\r\n';
  const { up, p } = await load(s, csv) as any;
  assert.deepEqual(up.map, { name: 0, codes: 1, price: 2, cost: 3, category: 4, tax: 5, stock: 6 });
  assert.deepEqual([p.added, p.updated, p.skipped], [2, 1, 3]); assert.deepEqual(p.errors.map((e: any) => e.row), [3, 4, 8]);
  const milk = (await s.get('/api/scan/0012345678905')).product;
  assert.deepEqual([milk.name, milk.price, milk.tax, milk.stock], ['Milk; "long life"', 123450, 'B', 12500]);
  assert.deepEqual([(await s.get('/api/scan/6161100200012')).product.name, (await s.get('/api/boot')).products], ['Bread again', 2]); assert.equal((await s.get('/api/categories')).length, 2);
});
test('an Excel file', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const { p } = await load(s, zip({ 'xl/sharedStrings.xml': '<sst><si><t>Name</t></si><si><t>Price</t></si><si><r><t>Salt &amp; </t></r><r><t xml:space="preserve">pepper</t></r></si><si><t>Barcode</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>3</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"/><c r="C2"><v>49.9</v></c><c r="D2"><v>6.161100400070E12</v></c></row></sheetData></worksheet>' })) as any;
  assert.deepEqual([p.added, p.skipped], [1, 0]); const x = (await s.get('/api/scan/6161100400070')).product; assert.deepEqual([x.name, x.price], ['Salt & pepper', 4990]);
  assert.equal((await load(s, Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3, 4]))).status, 400);
});
test('search, low stock, deliveries and corrections', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const a = await addProduct(s, { name: 'Café Crème 250g', price: 500, cost: 100, stock: 10_000, low: 20_000, sku: 'CF-1' }); await addProduct(s, { name: 'Crème fraîche' });
  assert.deepEqual((await s.get('/api/products?q=cafe%20cre')).rows.map((r: any) => r.id), [a.id]); assert.equal((await s.get('/api/products?q=CF-1')).rows[0].id, a.id); assert.equal((await s.get('/api/products?q=%22%20OR%20*')).rows.length, 0);
  const names = async (q: string) => (await s.get(`/api/products?q=${encodeURIComponent(q)}`)).rows.map((r: any) => r.name);
  assert.deepEqual(await names('fraic'), ['Crème fraîche']); assert.deepEqual(await names('CRÈM caf'), ['Café Crème 250g']); assert.deepEqual(await names('cremex'), []); assert.deepEqual(await names('creme'), ['Café Crème 250g', 'Crème fraîche']); assert.deepEqual(await names('250g'), ['Café Crème 250g']);
  assert.equal((await s.get('/api/products?low')).rows.length, 1);
  await s.post('/api/stock/receive', { supplier: 'Mzuri', lines: [{ productId: a.id, qty: 30_000, cost: 200 }] });
  const b = await s.get(`/api/products/${a.id}`); assert.deepEqual([b.stock, b.cost, b.moves[0].supplier], [40_000, 175, 'Mzuri']);
  await s.post('/api/stock/adjust', { productId: a.id, qty: 5000, kind: 'damage' }); assert.equal((await s.post('/api/stock/adjust', { productId: a.id, qty: 33_000, kind: 'count' })).stock, 33_000);
  await s.post('/api/products', { ...b, active: false }); assert.equal((await s.get('/api/products?q=cafe')).rows.length, 0); assert.equal((await s.get('/api/boot')).products, 1);
  assert.equal((await s.call('POST', '/api/products', { name: 'Dup', price: 1, sku: 'CF-1' })).status, 400);
});
test('reports, exports and backups', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const p = await addProduct(s, { name: '=HYPERLINK("x")', price: 11600, cost: 6000, tax: 'B' }); await s.post('/api/shift/open', { float: 0 });
  await sell(s, [{ productId: p.id, qty: 2000 }], 23200, { payments: [{ method: 'card', amount: 23200 }] }); await s.post('/api/expenses', { category: 'Transport', amount: 1000 });
  const r = await s.get('/api/reports/summary?from=0'); assert.deepEqual([r.total, r.tax, r.cost, r.expenses, r.profit], [23200, 3200, 12000, 1000, 7000]); assert.equal(r.products[0].qty, 2000);
  assert.match(await s.get('/api/export/items?from=0'), /"'=HYPERLINK\(""x""\)",2,116/); for (const x of ['sales', 'products', 'tax', 'expenses', 'customers', 'plu']) assert.ok((await s.get(`/api/export/${x}?from=0`)).length > 20, x);
  const b = await s.post('/api/backups'); assert.equal(b.files.length, 1); await addProduct(s, { name: 'After backup' });
  await s.post('/api/backups/restore', { name: b.files[0].name }); assert.equal((await s.call('POST', '/api/backups/restore', { name: '../pos.db' })).status, 404);
  await s.run.close(); const again = await shopServer({ dir: s.dir }); await again.login(1, '1234'); assert.equal((await again.get('/api/products')).rows.length, 1); await again.run.close();
  s.run.close = async () => {};
});
test('receipt printer and cash drawer', async (t) => {
  const s = await shopServer(); const got: Buffer[] = []; const printer = createServer((c) => { c.on('data', (d) => got.push(d)); }).listen(0); t.after(async () => { await s.stop(); printer.close(); });
  await s.put('/api/device', { printer: { kind: 'network', target: `127.0.0.1:${(printer.address() as any).port}`, name: '', cut: true, drawer: true } });
  const p = await addProduct(s, { name: 'Crème brûlée', tax: 'A' }); await s.post('/api/shift/open', { float: 0 }); const sale = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data;
  assert.deepEqual(await s.post('/api/print', { uid: sale.uid }), { copy: false, printed: true }); const bytes = await until(() => got.length && Buffer.concat(got));
  assert.ok(bytes.includes(Buffer.from([0x1b, 0x70, 0, 25, 250])), 'drawer opens'); assert.ok(bytes.includes(Buffer.from('Creme brulee'))); assert.ok(bytes.includes(Buffer.from([0x1d, 0x56, 66, 0])), 'paper cut');
  got.length = 0; assert.equal((await s.post('/api/print', { uid: sale.uid })).copy, true); const second: Buffer = await until(() => got.length && Buffer.concat(got)); assert.ok(second.includes(Buffer.from('COPY'))); assert.ok(!second.includes(Buffer.from([0x1b, 0x70, 0])));
  await s.put('/api/device', { printer: { kind: 'network', target: '127.0.0.1:1', name: '', cut: true, drawer: true } }); assert.equal((await s.call('POST', '/api/print', { uid: sale.uid })).status, 502);
});
/** The smallest zip an Excel reader accepts. */
function zip(files: Record<string, string>) {
  const parts: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(text), n = Buffer.from(name), h = Buffer.alloc(30), d = Buffer.alloc(46); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(text.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50); d.writeUInt16LE(8, 10); d.writeUInt32LE(data.length, 20); d.writeUInt32LE(text.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42); parts.push(h, n, data); dir.push(d, n); at += 30 + n.length + data.length;
  }
  const c = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(2, 8); e.writeUInt16LE(2, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...parts, c, e]);
}
