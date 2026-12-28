import test from 'node:test';
import assert from 'node:assert/strict';
import { addProduct, client, sell, shopServer, uid } from './helpers.ts';

test('a sale, start to finish', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const milk = await addProduct(s, { tax: 'A', codes: ['0012345678905'] }), soap = await addProduct(s, { name: 'Bar soap', price: 11600, tax: 'B', stock: 5000 });
  assert.equal((await sell(s, [{ productId: milk.id, qty: 1000 }], 6000)).status, 409, 'the till must be opened first');
  await s.post('/api/shift/open', { float: 50000 });
  assert.equal((await s.get('/api/scan/012345678905')).product.id, milk.id, 'UPC without the leading zero');
  const r = await sell(s, [{ productId: milk.id, qty: 2000 }, { productId: soap.id, qty: 1000 }], 23600, { payments: [{ method: 'mobile', amount: 10000, ref: 'QWE123' }, { method: 'cash', amount: 13600, tendered: 20000 }] });
  assert.equal(r.status, 200); assert.equal(r.data.tax, 1600); assert.equal(r.data.no, 'T1-000001');
  assert.equal((await s.get(`/api/products/${milk.id}`)).stock, 98_000);
  const x = await s.get('/api/shift');
  assert.equal(x.expected, 63600); assert.equal(x.sales.n, 1);
  assert.equal((await s.get('/api/sales?q=QWE123')).length, 1, 'found by payment reference');
  await s.post('/api/shift/cash', { amount: -3600, reason: 'Bus fare' });
  const z = await s.post('/api/shift/close', { counted: 59000 });
  assert.equal(z.expected, 60000); assert.equal(z.counted, 59000); assert.equal(z.no, 1);
});
test('the same sale sent twice is recorded once', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const p = await addProduct(s, { tax: 'A' }); await s.post('/api/shift/open', { float: 0 });
  const body = { uid: uid(), lines: [{ productId: p.id, qty: 1000 }], total: 6000, payments: [{ method: 'cash', amount: 6000 }] };
  const [a, b] = await Promise.all([s.post('/api/checkout', body), s.post('/api/checkout', body)]);
  assert.equal(a.no, b.no); assert.equal((await s.get('/api/sales')).length, 1); assert.equal((await s.get(`/api/products/${p.id}`)).stock, 99_000);
});
test('the browser cannot set prices, and stale totals are caught', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const p = await addProduct(s, { tax: 'A' }); await s.post('/api/shift/open', { float: 0 });
  await s.post('/api/staff', { name: 'Musa', pin: '5678', role: 'cashier' });
  const c = client(s.run); await c.login(2, '5678');
  const cheap = await sell(c, [{ productId: p.id, qty: 1000, price: 1 }], 1);
  assert.equal(cheap.status, 403); assert.equal(cheap.data.need, 'price');
  const wrong = await sell(c, [{ productId: p.id, qty: 1000 }], 5000);
  assert.equal(wrong.status, 409); assert.equal(wrong.data.totals.total, 6000);
  assert.equal((await sell(c, [{ productId: p.id, qty: 500 }], 3000)).status, 400, 'half a carton');
  const disc = { cartDisc: { kind: 'pct', value: 10 } };
  assert.equal((await sell(c, [{ productId: p.id, qty: 1000 }], 5400, disc)).data.need, 'discount');
  const { approval } = await c.post('/api/approve', { id: 1, pin: '1234', perm: 'discount' });
  assert.equal((await sell(c, [{ productId: p.id, qty: 1000 }], 5400, { ...disc, approvals: [approval] })).status, 200);
  assert.equal((await sell(c, [{ productId: p.id, qty: 1000 }], 5400, { ...disc, approvals: [approval] })).status, 403, 'an approval works once');
  assert.equal((await c.call('GET', '/api/reports/summary')).status, 403);
  assert.equal((await c.call('PUT', '/api/settings', {})).status, 403);
});
test('partial refunds never add up to more than was paid', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const p = await addProduct(s, { tax: 'B', price: 3333 }); await s.post('/api/shift/open', { float: 100000 });
  const sale = (await sell(s, [{ productId: p.id, qty: 3000, disc: { kind: 'amt', value: 100 } }], 9899, { payments: [{ method: 'card', amount: 9899 }] })).data;
  const back = (qty: number) => s.call('POST', '/api/refund', { uid: uid(), saleUid: sale.uid, lines: [{ n: 1, qty }], method: 'card', reason: 'Broken seal' });
  const got = [await back(1000), await back(1000), await back(1000)].map((r) => r.data);
  assert.equal(got.reduce((a, r) => a + r.total, 0), 9899); assert.equal(got.reduce((a, r) => a + r.tax, 0), sale.tax);
  assert.equal((await back(1000)).status, 400); assert.equal((await s.get(`/api/products/${p.id}`)).stock, 100_000);
});
test('a price that rounds down is still refunded in full', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const p = await addProduct(s, { tax: 'B', price: 3334 }); await s.post('/api/shift/open', { float: 0 });
  const sale = (await sell(s, [{ productId: p.id, qty: 3000, disc: { kind: 'amt', value: 2 } }], 10000, { payments: [{ method: 'card', amount: 10000 }] })).data;
  let sum = 0; for (let i = 0; i < 3; i++) sum += (await s.post('/api/refund', { uid: uid(), saleUid: sale.uid, lines: [{ n: 1, qty: 1000 }], method: 'card', reason: 'x' })).total;
  assert.equal(sum, 10000);
});
test('points and customer accounts', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const p = await addProduct(s, { tax: 'A', price: 100_000 }); await s.post('/api/shift/open', { float: 0 });
  const c = await s.post('/api/customers', { name: 'Wanjiru', phone: '0712000111', card: 'C-1', credit_limit: 50_000 });
  const line = [{ productId: p.id, qty: 1000 }], find = () => s.get('/api/member/C-1');
  assert.equal((await sell(s, line, 100_000, { customerId: c.id })).data.points, 10);
  const used = await sell(s, line, 100_000, { customerId: c.id, payments: [{ method: 'points', amount: 1000 }, { method: 'cash', amount: 99_000 }] });
  assert.equal(used.data.points, 9 - 10); assert.equal((await find()).points, 9);
  assert.equal((await sell(s, line, 100_000, { customerId: c.id, payments: [{ method: 'points', amount: 2000 }, { method: 'cash', amount: 98_000 }] })).status, 409);
  assert.equal((await sell(s, line, 100_000, { customerId: c.id, payments: [{ method: 'account', amount: 100_000 }] })).status, 409, 'over the limit');
  await sell(s, line, 100_000, { customerId: c.id, payments: [{ method: 'account', amount: 50_000 }, { method: 'cash', amount: 50_000 }] });
  assert.equal((await find()).balance, 50_000);
  const cash = (await s.get('/api/shift')).expected;
  await s.post(`/api/customers/${c.id}/pay`, { amount: 20_000, method: 'cash' });
  assert.equal((await find()).balance, 30_000); assert.equal((await s.get('/api/shift')).expected, cash + 20_000);
});
test('scale labels, promotions and cash rounding', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  await s.put('/api/settings', { scale: [{ prefix: '20', kind: 'weight', itemDigits: 5, valueDigits: 5, valueDecimals: 3 }, { prefix: '21', kind: 'price', itemDigits: 5, valueDigits: 5, valueDecimals: 2 }] });
  const p = await addProduct(s, { name: 'Cheddar', tax: 'A', price: 125_000, weighed: true, codes: ['10001'] }); await s.post('/api/shift/open', { float: 0 });
  const w = await s.get('/api/scan/2010001003547'); assert.equal(w.qty, 354);
  const sold = await sell(s, [{ productId: p.id, qty: 354, code: '2010001003547' }], 44250, { payments: [{ method: 'cash', amount: 44300 }] });
  assert.equal(sold.status, 200); assert.equal(sold.data.rounding, 50);
  const m = await s.get('/api/scan/2110001009991'); assert.equal(m.amount, 999);
  assert.equal((await sell(s, [{ productId: p.id, qty: m.qty, code: '2110001009991' }], 999, { payments: [{ method: 'card', amount: 999 }] })).status, 200);
  await s.post('/api/products', { ...(await s.get(`/api/products/${p.id}`)), promo: 100_000, promo_to: Date.now() + 60_000 });
  assert.equal((await s.get('/api/scan/10001')).product.now, 100_000);
});
test('staff access cannot be widened from below, and wrong PINs lock', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  await s.put('/api/settings', { roles: [...s.app.settings.roles, { id: 'hr', name: 'HR', perms: ['staff'] }] });
  await s.post('/api/staff', { name: 'Kiprop', pin: '2222', role: 'hr' });
  const c = client(s.run); await c.login(2, '2222');
  assert.equal((await c.call('POST', '/api/staff', { name: 'Friend', pin: '3333', role: 'admin' })).status, 403);
  assert.equal((await c.call('POST', '/api/staff', { id: 1, name: 'Amina', pin: '9999', role: 'hr' })).status, 403);
  assert.equal((await s.call('POST', '/api/staff', { id: 1, name: 'Amina', role: 'cashier' })).status, 400, 'the last owner stays');
  for (let i = 0; i < 5; i++) await c.call('POST', '/api/login', { id: 1, pin: '0000' });
  assert.equal((await c.call('POST', '/api/login', { id: 1, pin: '1234' })).status, 429);
});
test('requests from other websites are refused', async (t) => {
  const s = await shopServer(); t.after(() => s.stop());
  const r = await fetch(`${s.run.url}/api/login`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{"id":1,"pin":"1234"}' });
  assert.equal(r.status, 403);
  assert.equal((await fetch(`${s.run.url}/api/setup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 409);
});
test('two taps on Finish at the same moment make one sale and use one receipt number', async (t) => {
  const s = await shopServer(); t.after(() => s.stop()); const p = await addProduct(s, { tax: 'A' }); await s.post('/api/shift/open', { float: 0 });
  const { service } = s.run, staff = service.auth.staff(1)!, one = { uid: uid(), lines: [{ productId: p.id, qty: 1000 }], total: 6000, payments: [{ method: 'cash', amount: 6000 }] };
  const [a, b] = await Promise.all([service.sell(one, staff), service.sell(one, staff)]);
  assert.equal(a.no, b.no); assert.equal((await s.get(`/api/products/${p.id}`)).stock, 99_000);
  assert.equal((await sell(s, one.lines, 6000)).data.no, 'T1-000002');
});
