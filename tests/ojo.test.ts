import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { addProduct, fakeOjo, sell, sendOjo, shopServer, uid, until, type Shop } from './helpers.ts';

const states = (s: Shop) => s.app.db.all('SELECT state FROM ojo ORDER BY id').map((r) => r.state);
const open = async (x: any = {}) => { const o = await fakeOjo(x), s = await shopServer(); await s.post('/api/shift/open', { float: 100_000 }); return { o, s, p: await addProduct(s, { sku: 'MILK', codes: ['6161100100015'], price: 6000 }) }; };
const joined = async (shop: Shop) => {
  const { code } = await shop.post('/api/tills/code'), till = await shopServer({ setup: null });
  await till.post('/api/join', { url: shop.run.url, code, name: 'Front till' }); await until(() => till.login(1, '1234').catch(() => null)); await until(async () => (await till.get('/api/boot')).products);
  await till.post('/api/shift/open', { float: 100_000 }); return till;
};

test('without Ojo Sentinels nothing changes: no queue, no calls', async (t) => {
  const { o, s, p } = await open(); t.after(async () => { await s.stop(); o.close(); });
  assert.equal((await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).status, 200);
  await sendOjo(s);
  assert.deepEqual([o.calls, states(s), (await s.get('/api/ojo')).on], [0, [], false]);
});
test('the address is checked before anything is switched on, and never shown again', async (t) => {
  const o = await fakeOjo(), other = await fakeOjo({ store: false }), s = await shopServer(); t.after(async () => { await s.stop(); o.close(); other.close(); });
  const tryIt = async (url: string) => { const r = await s.call('POST', '/api/ojo', { url }); assert.equal(s.app.settings.ojo.on, false); assert.notEqual(r.status, 200); return r.data.error; };
  assert.match(await tryIt(''), /Paste the address/);
  assert.match(await tryIt('http://example.com/api/hooks/acme.k3secret/pos'), /https/);
  assert.match(await tryIt(o.url.replace('/pos', '/bank')), /Till system/);
  assert.match(await tryIt(o.url.replace('k3secret', 'k3wrong')), /does not know this address/);
  assert.match(await tryIt(other.url), /choose the store/);
  assert.match(await tryIt('http://127.0.0.1:9/api/hooks/acme.k3secret/pos'), /not answering/);
  await s.post('/api/ojo', { url: ` ${o.url}\n` });
  assert.equal(s.app.settings.ojo.on, true); assert.equal(o.got.length, 0, 'the check records nothing');
  for (const at of ['/api/ojo', '/api/boot', '/api/status']) assert.ok(!JSON.stringify(await s.get(at)).includes('k3secret'), at);
  await s.put('/api/settings', { ojo: { on: false, items: true, host: 'x' } }); assert.deepEqual([s.app.settings.ojo.on, s.app.settings.ojo.items, s.app.settings.ojo.host], [true, true, `127.0.0.1:${o.port}`]);
});
test('a sale arrives with who, where and how it was paid', async (t) => {
  const { o, s, p } = await open(); t.after(async () => { await s.stop(); o.close(); });
  await s.post('/api/ojo', { url: o.url });
  const a = (await sell(s, [{ productId: p.id, qty: 2000 }], 12_000, { payments: [{ method: 'mobile', amount: 12_000, ref: 'QX12ABC' }] })).data;
  const b = (await sell(s, [{ productId: p.id, qty: 5000 }], 30_000, { payments: [{ method: 'cash', amount: 10_000, tendered: 10_000 }, { method: 'card', amount: 20_000 }] })).data;
  await sendOjo(s);
  assert.deepEqual(o.got, [
    { kind: 'sale', amount: 120, cashier: 'Amina', register_id: 'T1', method: 'mobile_money', payment_ref: 'QX12ABC', receipt_no: a.no, occurred_at: new Date(a.at).toISOString() },
    { kind: 'sale', amount: 100, cashier: 'Amina', register_id: 'T1', method: 'cash', receipt_no: b.no, occurred_at: new Date(b.at).toISOString() },
    { kind: 'sale', amount: 200, cashier: 'Amina', register_id: 'T1', method: 'card', receipt_no: `${b.no}/2`, occurred_at: new Date(b.at).toISOString() },
  ]);
  const v = await s.get('/api/ojo'); assert.deepEqual([v.waiting, v.list, v.last > 0], [0, [], true]);
});
test('a tip counts as money taken, and products are sent only when asked for', async (t) => {
  const { o, s, p } = await open({ known: ['MILK'] }); t.after(async () => { await s.stop(); o.close(); });
  await s.put('/api/settings', { business: { type: 'both' }, service: { ...s.app.settings.service, on: true, rate: 10, kinds: ['table'], tax: 'A' }, tips: { on: true, quick: [5] } });
  await s.post('/api/ojo', { url: o.url }); await s.put('/api/settings', { ojo: { items: true } });
  await sell(s, [{ productId: p.id, qty: 2000, disc: { kind: 'pct', value: 50 } }], 6000, { payments: [{ method: 'mobile', amount: 6000, ref: 'QT1' }], tip: { amount: 1000, method: 'mobile' } });
  await sell(s, [{ productId: p.id, qty: 1000 }], 6000, { payments: [{ method: 'card', amount: 6000 }], tip: { amount: 500, method: 'cash' } });
  const rice = await addProduct(s, { name: 'Rice', price: 20_000, weighed: true, unit: 'kg', codes: ['00012'] });
  await sell(s, [{ productId: rice.id, qty: 350 }], 7000);
  const loose = await addProduct(s, { name: 'Loose tea', price: 5000 }); await sell(s, [{ productId: loose.id, qty: 1000 }], 5000);
  await sendOjo(s);
  assert.deepEqual(o.got.map((g) => [g.method, g.amount]), [['mobile_money', 70], ['card', 60], ['cash', 5], ['cash', 70], ['cash', 50]]);
  assert.deepEqual(o.got[0].items, [{ sku: 'MILK', barcode: '6161100100015', name: 'Fresh milk 500ml', quantity: 2, price: 30 }]); assert.equal(o.got[2].items, undefined);
  assert.deepEqual(o.got[3].items, [{ sku: '00012', barcode: '00012', name: 'Rice', quantity: 0.35, price: 200 }]);
  assert.deepEqual(o.got[4].items, [{ name: 'Loose tea', quantity: 1, price: 50 }], 'a product with no code goes by its name');
  assert.deepEqual(states(s), ['sent', 'sent', 'sent', 'sent'], 'a held sale did arrive');
  // The service charge is not goods, so it is in the amount but not among the products.
  await s.put('/api/floor', { areas: [{ id: 'a', name: 'Room', tables: [{ id: 't1', name: '1', seats: 2, x: 0, y: 0, w: 2, h: 2, round: false }] }] }); const order = await s.post('/api/orders', { uid: uid(), kind: 'table', tableId: 't1', guests: 2 });
  await s.post(`/api/orders/${order.uid}/items`, { items: [{ uid: uid(), productId: p.id, qty: 1000 }], send: true });
  const bill = await s.post(`/api/orders/${order.uid}/bill`), total = bill.totals.total; assert.equal(total, 6600);
  assert.equal((await sell(s, [], total, { order: order.uid })).status, 200); await sendOjo(s);
  assert.deepEqual([o.got.at(-1).amount, o.got.at(-1).items.map((i: any) => i.sku)], [66, ['MILK']]);
});
test('a refund points at its sale, part by part, by the number Ojo Sentinels gave it, and never comes to more than was paid', async (t) => {
  const { o, s, p } = await open(); t.after(async () => { await s.stop(); o.close(); });
  const early = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data;
  await s.post('/api/ojo', { url: o.url });
  const b = (await sell(s, [{ productId: p.id, qty: 5000 }], 30_000, { payments: [{ method: 'cash', amount: 10_000 }, { method: 'card', amount: 20_000 }] })).data;
  const back = (sale: any, qty: number, x: any = {}) => s.post('/api/refund', { uid: uid(), saleUid: sale.uid, lines: [{ n: 1, qty }], method: 'cash', reason: 'Sour milk', ...x });
  const r1 = await back(b, 1000), r2 = await back(b, 4000, { restock: false }), r3 = await back(early, 1000);
  await sendOjo(s);
  const refunds = o.got.filter((g) => g.kind === 'refund').map((g) => [g.receipt_no, g.reference, g.amount, g.method, g.goods_returned, g.reason]);
  assert.deepEqual(refunds, [[r1.no, b.no, 60, 'cash', true, 'Sour milk'], [r2.no, b.no, 40, 'cash', false, 'Sour milk'], [`${r2.no}/2`, `${b.no}/2`, 200, 'cash', false, 'Sour milk'], [r3.no, early.no, 60, 'cash', true, 'Sour milk']]);
  const id = (no: string) => o.got.findIndex((g) => g.receipt_no === no) + 1; assert.deepEqual(o.got.filter((g) => g.kind === 'refund').map((g) => g.original_id), [id(b.no), id(b.no), id(`${b.no}/2`), id(early.no)], 'two branches can have the same receipt number');
  assert.deepEqual(o.sales().filter((g) => g.kind === 'sale').map((g) => g.receipt_no), [b.no, `${b.no}/2`, early.no], 'the sale made before connecting goes ahead of its refund, or the refund would look like fraud');
});
test('cash taken out of the drawer is reported, cash put in is not', async (t) => {
  const { o, s } = await open(); t.after(async () => { await s.stop(); o.close(); });
  await s.post('/api/ojo', { url: o.url });
  await s.post('/api/shift/cash', { amount: 5000, reason: 'Change' }); await s.post('/api/shift/cash', { amount: -20_000, reason: 'To the bank' }); await sendOjo(s);
  assert.deepEqual(o.got.map(({ occurred_at, ...g }) => g), [{ kind: 'cash_drop', amount: 200, cashier: 'Amina', register_id: 'T1', method: 'cash', reason: 'To the bank' }]);
});
test('selling goes on while Ojo Sentinels is down, and everything arrives once, in order', async (t) => {
  const { o, s, p } = await open(); t.after(async () => { await s.stop(); o.close(); });
  await s.post('/api/ojo', { url: o.url }); const real = s.app.fetch, nos: string[] = [];
  s.app.fetch = (async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); }) as any;
  for (let i = 0; i < 3; i++) { const began = Date.now(), r = await sell(s, [{ productId: p.id, qty: 1000 }], 6000); assert.equal(r.status, 200); assert.ok(Date.now() - began < 2000); nos.push(r.data.no); await sendOjo(s); }
  let v = await s.get('/api/ojo'); assert.deepEqual([v.waiting, v.list.length], [3, 0]); assert.match(v.error, /not answering/);
  assert.equal((await s.get('/api/status')).ojo.ok, false); const cashier = await (await fetch(`${s.run.url}/api/status`)).json(); assert.equal(cashier.ojo, undefined, 'only the owner is told');
  s.app.fetch = real; for (const mode of ['busy', 'page', 'gone'] as const) { o.mode = mode; await sendOjo(s); assert.equal((await s.get('/api/ojo')).waiting, 3, mode); }
  o.mode = 'up'; await sendOjo(s); await sendOjo(s);
  assert.deepEqual(o.got.map((g) => g.receipt_no), nos); v = await s.get('/api/ojo'); assert.deepEqual([v.waiting, v.error], [0, '']);
});
test('a sale cut off halfway is never repeated on its own', async (t) => {
  const { o, s, p } = await open(); t.after(async () => { await s.stop(); o.close(); });
  await s.post('/api/ojo', { url: o.url }); o.mode = 'cut';
  const a = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data; await sendOjo(s);
  const b = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data; await sendOjo(s); o.mode = 'up'; await sendOjo(s);
  assert.deepEqual(o.got.map((g) => g.receipt_no), [a.no, b.no], 'both had arrived, and neither was sent twice');
  let { list } = await s.get('/api/ojo'); assert.deepEqual(list.map((x: any) => [x.no, x.state, x.total]), [[a.no, 'unsure', 6000], [b.no, 'unsure', 6000]]);
  await s.post('/api/ojo/leave', { uids: [a.uid] }); await s.post('/api/ojo/again', { uids: [b.uid] }); await sendOjo(s);
  assert.deepEqual(o.got.map((g) => g.receipt_no), [a.no, b.no, b.no], 'only when the owner says so'); ({ list } = await s.get('/api/ojo')); assert.deepEqual(list, []);
});
test('a sale it refuses is listed and does not hold up the next one', async (t) => {
  const { o, s, p } = await open(); t.after(async () => { await s.stop(); o.close(); });
  await s.post('/api/ojo', { url: o.url }); o.locked.add('T1'); const a = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data; await sendOjo(s);
  o.locked.clear(); const b = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data; await sendOjo(s);
  const { list } = await s.get('/api/ojo'); assert.deepEqual([list[0].no, list[0].state, list[0].note], [a.no, 'refused', 'Register T1 is locked']); assert.deepEqual(o.got.map((g) => g.receipt_no), [b.no]);
  await s.post('/api/ojo/again', {}); await sendOjo(s); assert.deepEqual(o.got.map((g) => g.receipt_no), [b.no, a.no]);
  // One it cannot handle at all is set aside after a few tries.
  o.mode = 'broken'; await sell(s, [{ productId: p.id, qty: 1000 }], 6000); for (let i = 0; i < 6; i++) await sendOjo(s); assert.deepEqual(states(s), ['sent', 'sent', 'refused']);
});
test('a power cut while sending, and going back to a backup, do not cause repeats', async (t) => {
  const { o, s: first, p } = await open(); let s = first; t.after(async () => { await s.stop(); o.close(); });
  await s.post('/api/ojo', { url: o.url }); const [copy] = (await s.post('/api/backups')).files;
  const a = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data; await sendOjo(s);
  s.app.db.run("UPDATE ojo SET state='sending'"); await s.stop(true);
  s = await shopServer({ dir: s.dir }); await until(() => s.login(1, '1234').catch(() => null)); await sendOjo(s); assert.deepEqual([states(s), o.got.length], [['unsure'], 1]);
  await s.post('/api/ojo/leave', { uids: [a.uid] });
  const till = await joined(s); t.after(() => till.stop());
  const mine = (await sell(till, [{ productId: p.id, qty: 1000 }], 6000)).data; await until(() => o.got.length === 2); await s.run.service.ojo.now;
  assert.deepEqual([o.got[1].receipt_no, o.got[1].register_id, till.app.settings.ojo.on, till.app.db.all('SELECT * FROM ojo').length], [mine.no, 'T2', true, 0], 'the shop computer reports for every till');
  const port = s.run.port; await s.post('/api/backups/restore', { name: copy.name }); await s.stop(true);
  s = await shopServer({ dir: s.dir, port }); await until(() => s.login(1, '1234').catch(() => null)); assert.equal(s.app.settings.ojo.on, true);
  await sendOjo(s); assert.equal(o.got.length, 2); assert.deepEqual(states(s).filter((x) => x === 'waiting'), []);
});
test('switched off, it stops at once, and what was waiting goes out when it is connected again', async (t) => {
  const { o, s, p } = await open(); t.after(async () => { await s.stop(); o.close(); });
  await s.post('/api/ojo', { url: o.url }); o.mode = 'gone'; const a = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data; await sendOjo(s);
  assert.match((await s.get('/api/ojo')).error, /does not know this address/);
  await s.del('/api/ojo'); const calls = o.calls; await sell(s, [{ productId: p.id, qty: 1000 }], 6000); await sendOjo(s); assert.deepEqual([o.calls, states(s)], [calls, ['waiting']]);
  assert.equal(s.app.db.secret('ojoUrl'), ''); o.mode = 'up'; await s.post('/api/ojo', { url: o.url }); await sendOjo(s); assert.deepEqual(o.got.map((g) => g.receipt_no), [a.no]);
});
test('moving to another Ojo Sentinels account does not mix up the two', async (t) => {
  const { o, s, p } = await open(), next = await fakeOjo(); t.after(async () => { await s.stop(); o.close(); next.close(); });
  await s.post('/api/ojo', { url: o.url }); const a = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data; await sendOjo(s);
  // The same account again keeps what it knows.
  await s.del('/api/ojo'); await s.post('/api/ojo', { url: o.url }); await sendOjo(s); assert.deepEqual([states(s), o.got.length], [['sent'], 1]);
  await s.del('/api/ojo'); await s.post('/api/ojo', { url: next.url }); await sell(s, [{ productId: p.id, qty: 1000 }], 6000); await sendOjo(s);
  const r = await s.post('/api/refund', { uid: uid(), saleUid: a.uid, lines: [{ n: 1, qty: 1000 }], method: 'cash', reason: 'Sour milk' }); await sendOjo(s);
  assert.deepEqual(next.got.slice(1).map((g) => [g.receipt_no, g.original_id]), [[a.no, undefined], [r.no, 2]], 'the new account is told about the sale before its refund'); assert.equal(o.got.length, 1);
});
test('data from version 1.0.0 opens unchanged and can then be connected', async (t) => {
  let s = await shopServer(); const p = await addProduct(s, {}); await s.stop(true);
  const old = new DatabaseSync(join(s.dir, 'pos.db')); old.exec('DROP TABLE ojo; PRAGMA user_version=2;'); old.close();
  s = await shopServer({ dir: s.dir }); const o = await fakeOjo(); t.after(async () => { await s.stop(); o.close(); }); await s.login(1, '1234');
  await s.post('/api/shift/open', { float: 0 }); await s.post('/api/ojo', { url: o.url }); await sell(s, [{ productId: p.id, qty: 1000 }], 6000); await sendOjo(s); assert.equal(o.got.length, 1);
});
