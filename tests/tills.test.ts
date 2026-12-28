import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { addProduct, client, etimsShop, fakeKra, sell, sendDue, shopServer, uid, until, useKra } from './helpers.ts';

async function joined(shop: any) {
  const till = await shopServer({ setup: null }), { code } = await shop.post('/api/tills/code');
  await till.post('/api/join', { url: shop.run.url, code, name: 'Express lane' });
  await till.login(1, '1234');
  return till;
}
test('a till sells while the shop computer is off, then everything agrees', async (t) => {
  let shop = await shopServer(); const p = await addProduct(shop, { tax: 'A', codes: ['777'] });
  const c = await shop.post('/api/customers', { name: 'Achieng', card: 'C-9', credit_limit: 100_000 });
  assert.equal((await client(shop.run).call('POST', '/api/sync/pull', {})).status, 401);
  const till = await joined(shop); t.after(async () => { await till.stop(); await shop.stop(); });
  await till.post('/api/shift/open', { float: 1000 });
  const line = [{ productId: p.id, qty: 1000 }], port = shop.run.port;
  assert.equal((await till.get('/api/scan/777')).product.name, 'Fresh milk 500ml');
  await shop.stop(true);
  const off = await sell(till, line, 6000, { customerId: c.id, payments: [{ method: 'card', amount: 6000 }] });
  assert.equal(off.status, 200); assert.equal(off.data.no, 'T2-000001');
  assert.equal((await sell(till, line, 6000, { customerId: c.id, payments: [{ method: 'account', amount: 6000 }] })).status, 503, 'credit needs the shop computer');
  assert.equal((await till.call('GET', '/api/reports/summary')).status, 503); assert.equal((await till.get('/api/sales')).length, 1);
  shop = await shopServer({ dir: shop.dir, port }); await shop.login(1, '1234');
  await until(async () => (await shop.get('/api/sales')).length === 1);
  assert.equal((await shop.get(`/api/products/${p.id}`)).stock, 99_000); assert.equal((await shop.get('/api/member/C-9')).points, 0);
  await shop.post('/api/products', { ...(await shop.get(`/api/products/${p.id}`)), price: 7000 });
  await until(async () => (await till.get('/api/scan/777')).product.price === 7000);
  assert.equal((await till.get('/api/scan/777')).product.stock, 99_000);
  await sell(till, line, 7000, { customerId: c.id, payments: [{ method: 'account', amount: 7000 }] });
  await until(async () => (await shop.get('/api/member/C-9')).balance === 7000);
  const z = await till.post('/api/shift/close', { counted: 1000 }); assert.equal(z.sales.n, 2);
  await until(async () => (await shop.get('/api/reports/shifts')).some((x: any) => x.till === 'T2' && x.report.counted === 1000));
  await until(async () => (await till.get('/api/status')).unsent === 0);
  assert.equal((await till.get('/api/reports/summary?from=0')).total, 13000, 'back office through the till');
});
test('a sale from one till is refunded at another, once', async (t) => {
  const shop = await shopServer(), p = await addProduct(shop, { tax: 'A' }), till = await joined(shop); t.after(async () => { await till.stop(); await shop.stop(); });
  await shop.post('/api/shift/open', { float: 0 }); await till.post('/api/shift/open', { float: 50000 });
  const sale = (await sell(shop, [{ productId: p.id, qty: 2000 }], 12000)).data;
  const back = (s: any, qty: number) => s.call('POST', '/api/refund', { uid: uid(), saleUid: sale.uid, lines: [{ n: 1, qty }], method: 'cash', reason: 'Changed mind' });
  assert.equal((await back(till, 2000)).status, 200); assert.equal((await till.get('/api/shift')).expected, 38000);
  await until(async () => (await shop.get(`/api/sales/${sale.uid}`)).refunds.length === 1);
  assert.equal((await back(shop, 1000)).status, 400); assert.equal((await shop.get(`/api/products/${p.id}`)).stock, 100_000);
});
test('tills get KRA signatures through the shop computer', async (t) => {
  const kra = await fakeKra(), shop = await etimsShop(kra), p = await addProduct(shop, { tax: 'A' }), till = await joined(shop); t.after(async () => { await till.stop(); await shop.stop(); kra.close(); });
  await till.post('/api/shift/open', { float: 0 });
  const a = (await sell(till, [{ productId: p.id, qty: 1000 }], 6000)).data; assert.equal(a.sig?.rcptNo, 1);
  assert.equal((await sell(shop, [{ productId: p.id, qty: 1000 }], 6000)).data.sig.rcptNo, 2);
  kra.down = true; assert.equal((await sell(till, [{ productId: p.id, qty: 1000 }], 6000)).data.sig_state, 'pending');
  assert.equal((await sell(till, [{ productId: p.id, qty: 1000 }], 6000)).status, 503);
  kra.down = false; assert.equal((await sell(till, [{ productId: p.id, qty: 1000 }], 6000)).data.sig.rcptNo, 4);
  await until(async () => (await till.get('/api/status')).etims.waiting === 0);
});
test('pairing codes expire after wrong guesses, and removed tills are cut off', async (t) => {
  const shop = await shopServer(), till = await joined(shop); t.after(async () => { await till.stop(); await shop.stop(); });
  const { code } = await shop.post('/api/tills/code'); for (let i = 0; i < 5; i++) await shop.call('POST', '/api/sync/pair', { code: '000000' });
  assert.equal((await shop.call('POST', '/api/sync/pair', { code })).status, 403);
  const [x] = (await shop.get('/api/tills')).tills; await shop.del(`/api/tills/${x.id}`);
  assert.equal((await till.call('GET', '/api/reports/summary')).status, 401);
});
test("a supermarket's own points system, through an outage", async (t) => {
  const got: any[] = []; let down = false, balance = 500;
  const other = createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c;
    if (down) return void q.socket.destroy();
    if (q.headers['x-api-key'] !== 'k-123') { r.statusCode = 401; return void r.end('{"message":"bad key"}'); }
    r.setHeader('Content-Type', 'application/json');
    if (q.method === 'GET') { if (q.url !== '/v1/cards/88%2F1') { r.statusCode = 404; return void r.end('{}'); } return void r.end(JSON.stringify({ data: { holder: 'Otieno', balance } })); }
    got.push({ url: q.url, key: q.headers['idempotency-key'], ...JSON.parse(b) }); balance += got.at(-1).points * (q.url!.endsWith('/spend') ? -1 : 1); r.end('{}');
  }).listen(0); await new Promise((r) => other.once('listening', r));
  const s = await shopServer(); t.after(async () => { await s.stop(); other.close(); });
  await s.put('/api/settings', { points: { ...s.app.settings.points, mode: 'external' }, loyalty: { name: 'Smart Points', url: `http://127.0.0.1:${(other.address() as any).port}/v1`, headerName: 'X-Api-Key', memberPath: '/cards/{{card}}', memberName: 'data.holder', memberPoints: 'data.balance',
    earn: { method: 'POST', path: '/cards/{{card}}/add', body: '{"points":{{points}},"spent":{{amount}},"receipt":"{{receipt}}"}' }, redeem: { method: 'POST', path: '/cards/{{card}}/spend', body: '{"points":{{points}}}' } } });
  await s.put('/api/loyalty/key', { key: 'k-123' });
  const m = await s.get('/api/member/88%2F1'); assert.deepEqual([m.name, m.points], ['Otieno', 500]); assert.equal((await s.call('GET', '/api/member/nobody')).status, 404);
  const p = await addProduct(s, { tax: 'A', price: 100_000 }), line = [{ productId: p.id, qty: 1000 }]; await s.post('/api/shift/open', { float: 0 });
  assert.equal((await sell(s, line, 100_000, { customerId: m.id, payments: [{ method: 'points', amount: 20_000 }, { method: 'cash', amount: 80_000 }] })).status, 200);
  assert.deepEqual([got[0].url, got[0].points], ['/v1/cards/88%2F1/spend', 200]);
  down = true; assert.equal((await sell(s, line, 100_000, { customerId: m.id })).status, 200, 'selling goes on');
  assert.equal((await sell(s, line, 100_000, { customerId: m.id, payments: [{ method: 'points', amount: 20_000 }, { method: 'cash', amount: 80_000 }] })).status, 502);
  await sendDue(s); down = false; s.app.db.run('UPDATE job SET due=0'); await sendDue(s);
  assert.deepEqual(got.slice(1).map((g) => [g.points, g.spent]), [[8, 800], [10, 1000]]); assert.equal(new Set(got.map((g) => g.key)).size, 3); assert.equal(balance, 318);
});
test('a till can send a refused receipt to KRA again, its own or the shop computer\'s', async (t) => {
  const kra = await fakeKra(), shop = await etimsShop(kra), p = await addProduct(shop, { tax: 'A' }), till = await joined(shop); t.after(async () => { await till.stop(); await shop.stop(); kra.close(); });
  await till.post('/api/shift/open', { float: 0 });
  for (const from of [till, shop]) {
    kra.refuse = 'Item is not right'; const s = (await sell(from, [{ productId: p.id, qty: 1000 }], 6000)).data; assert.equal(s.sig_state, 'rejected');
    const again = await till.post(`/api/etims/sign/${s.uid}`); assert.equal(again.sig_state, 'signed'); assert.ok(again.sig.rcptNo);
    assert.equal((await from.get(`/api/receipt/${s.uid}`)).sig_state, 'signed');
  }
});
test('after the shop computer goes back to a backup, tills give it their sales again and follow its prices', async (t) => {
  const kra = await fakeKra(); let shop = await etimsShop(kra); const p = await addProduct(shop, { tax: 'A', codes: ['777'] }), till = await joined(shop); t.after(async () => { await till.stop(); await shop.stop(); kra.close(); });
  await till.post('/api/shift/open', { float: 0 });
  const [copy] = (await shop.post('/api/backups')).files, price = async () => (await till.get('/api/scan/777')).product.price, port = shop.run.port;
  await shop.post('/api/products', { ...(await shop.get(`/api/products/${p.id}`)), price: 7000 }); await until(async () => await price() === 7000);
  const extra = await addProduct(shop, { name: 'Added later', codes: ['888'] }); await until(async () => (await till.call('GET', '/api/scan/888')).status === 200);
  const mine = (await sell(till, [{ productId: p.id, qty: 1000 }], 7000)).data, its = (await sell(shop, [{ productId: p.id, qty: 1000 }], 7000)).data;
  assert.deepEqual([mine.invc_no, its.invc_no, its.no], [1, 2, 'T1-000001']);
  await shop.post('/api/backups/restore', { name: copy.name }); await shop.stop(true);
  shop = await shopServer({ dir: shop.dir, port }); useKra(shop, kra); await until(() => shop.login(1, '1234').catch(() => null));
  await until(async () => await price() === 6000);
  await until(async () => (await shop.get('/api/sales')).length === 1);
  const back = await shop.get(`/api/sales/${mine.uid}`); assert.deepEqual([back.sig_state, back.invc_no, back.total, back.sig.rcptNo], ['signed', 1, 7000, 1]); assert.equal(kra.sales().length, 2, 'not sent to KRA twice');
  assert.equal((await shop.get(`/api/products/${p.id}`)).stock, 99_000);
  assert.equal((await till.call('GET', '/api/scan/888')).status, 404, 'a product the shop no longer has');
  const next = (await sell(shop, [{ productId: p.id, qty: 1000 }], 6000)).data; assert.deepEqual([next.no, next.invc_no, next.sig_state], ['T1-000002', 3, 'signed'], 'numbers never repeat');
  await shop.post('/api/products', { ...(await shop.get(`/api/products/${p.id}`)), price: 6500 }); await until(async () => await price() === 6500);
  assert.ok(extra.id);
});
test('a till that never hears back sends again, and the sale still counts once', async (t) => {
  const shop = await shopServer(), p = await addProduct(shop, { tax: 'A' }), till = await joined(shop); t.after(async () => { await till.stop(); await shop.stop(); });
  await till.post('/api/shift/open', { float: 0 });
  let lost = 0; till.app.fetch = (async (u: any, o: any) => { const r = await fetch(u, o); if (/push$/.test(String(u)) && lost < 2 && JSON.parse(o.body).sales.length) { lost++; await r.arrayBuffer(); throw new TypeError('connection lost'); } return r; }) as any;
  assert.equal((await sell(till, [{ productId: p.id, qty: 1000 }], 6000)).status, 200);
  await until(async () => (await till.get('/api/status')).unsent === 0);
  assert.equal(lost, 2); assert.equal((await shop.get('/api/sales')).length, 1); assert.equal((await shop.get(`/api/products/${p.id}`)).stock, 99_000);
});
