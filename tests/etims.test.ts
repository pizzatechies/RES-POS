import test from 'node:test';
import assert from 'node:assert/strict';
import { addProduct, etimsShop, fakeKra, sell, sendDue, uid } from './helpers.ts';
import { buildReceipt, receiptLines } from '../shared/receipt.ts';

const paper = (sale: any, s: any, copy = false) => receiptLines(buildReceipt(sale, s.app.settings, (x) => x, copy), 48).map((l) => l.block ? `[${l.block.k}${l.block.k === 'qr' ? ' ' + l.block.v : ''}]` : l.v).join('\n');

test('a signed tax receipt carries everything KRA asks for', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  const milk = await addProduct(s, { tax: 'A', codes: ['6161100100015'] }), soap = await addProduct(s, { name: 'Bar soap', price: 11600, tax: 'B' });
  const { data } = await sell(s, [{ productId: milk.id, qty: 2000 }, { productId: soap.id, qty: 1000, disc: { kind: 'pct', value: 25 } }], 20700, { buyerPin: 'a123456789z', payments: [{ method: 'mobile', amount: 20700, ref: 'QX1' }] });
  assert.equal(data.sig_state, 'signed');
  const sent = kra.sales()[0], head = kra.log.find((l) => /saveTrns/.test(l.path))!.headers;
  assert.equal(head.tin, 'P051234567X'); assert.equal(head.bhfid, '00'); assert.equal(head.cmckey, 'secret-cmc-key');
  assert.deepEqual([sent.invcNo, sent.orgInvcNo, sent.rcptTyCd, sent.salesTyCd, sent.pmtTyCd, sent.salesSttsCd, sent.custTin], [1, 0, 'S', 'N', '06', '02', 'A123456789Z']);
  assert.deepEqual([sent.taxblAmtA, sent.taxblAmtB, sent.taxRtB, sent.taxAmtB, sent.totTaxblAmt, sent.totTaxAmt, sent.totAmt], [120, 87, 16, 12, 207, 12, 207]);
  assert.deepEqual([sent.itemList[1].prc, sent.itemList[1].dcRt, sent.itemList[1].dcAmt, sent.itemList[1].taxAmt], [116, 25, 29, 12]);
  assert.match(sent.itemList[0].itemCd, /^KE2NTU\d{7}$/); assert.match(sent.cfmDt, /^\d{14}$/);
  const text = paper(data, s);
  for (const must of ['PIN: P051234567X', 'Tax invoice', 'Buyer PIN', 'SCU INFORMATION', 'Date: 28/12/2026', 'Time: 15:04:05', 'CU INVOICE NO: KRACU0100000001/1', 'EAHS-AV6E-CUUX-SY6P-CCJY-AUP6-MI', 'QUII-27MA-TATS-HFRB', 'VAT 16%', 'VAT 8%', 'TIS INFORMATION',
    '[qr https://etims-sbx.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=P051234567X00QUII27MATATSHFRB]']) assert.ok(text.includes(must), `missing: ${must}\n${text}`);
  assert.ok(!text.includes('NOT AN OFFICIAL'));
  assert.match(paper(data, s, true), /COPY[\s\S]*THIS IS NOT AN OFFICIAL\s+RECEIPT/);
  await sendDue(s);
  assert.deepEqual([kra.stock()[0].sarTyCd, kra.stock()[0].totAmt], ['11', 207]);
  assert.equal(kra.log.find((l) => /saveStockMaster/.test(l.path))!.body.rsdQty, 98);
});
test('no signature, no receipt: sales stop until KRA answers', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'A' }), line = [{ productId: p.id, qty: 1000 }];
  kra.dropReply = true;
  const first = (await sell(s, line, 6000)).data;
  assert.equal(first.sig_state, 'pending'); assert.equal(first.sig, null);
  assert.equal((await s.call('POST', '/api/print', { uid: first.uid })).status, 409);
  kra.down = true;
  const blocked = await sell(s, line, 6000);
  assert.equal(blocked.status, 503); assert.equal((await s.get('/api/sales')).length, 1, 'the blocked sale left nothing behind');
  kra.down = false;
  const next = (await sell(s, line, 6000)).data;
  assert.equal(next.sig.rcptNo, 2); assert.equal((await s.get(`/api/sales/${first.uid}`)).sig.rcptNo, 1);
  assert.deepEqual(kra.sales().map((x) => x.invcNo), [1, 1, 2], 'the lost reply is retried with the same number');
});
test('"sign later" prints an order slip, then signs in order', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra, { offline: 'later' }); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'A' }); kra.down = true;
  const made = []; for (let i = 0; i < 3; i++) made.push((await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data);
  const slip = paper(made[0], s);
  assert.match(slip, /Order slip/); assert.match(slip, /NOT AN OFFICIAL/); assert.ok(!/SCU INFORMATION|\[qr/.test(slip));
  kra.down = false; await s.run.service.etims.flush();
  for (const [i, m] of made.entries()) assert.equal((await s.get(`/api/sales/${m.uid}`)).sig.rcptNo, i + 1);
});
test('a refused sale does not use up a number or block the next one', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'A' }), line = [{ productId: p.id, qty: 1000 }];
  kra.refuse = 'Request parameter error';
  const bad = (await sell(s, line, 6000)).data;
  assert.equal(bad.sig_state, 'rejected'); assert.match(bad.sig_error, /Request parameter error/);
  assert.equal((await sell(s, line, 6000)).data.sig.rcptNo, 1);
  assert.equal((await s.post(`/api/etims/sign/${bad.uid}`)).sig.rcptNo, 2);
});
test('credit notes: refer to the original, once only', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'B', price: 11600 }), sale = (await sell(s, [{ productId: p.id, qty: 2000 }], 23200)).data;
  const back = () => s.call('POST', '/api/refund', { uid: uid(), saleUid: sale.uid, lines: [{ n: 1, qty: 1000 }], method: 'cash', reason: 'Leaking', kraReason: '03' });
  const r = (await back()).data, sent = kra.sales()[1];
  assert.deepEqual([sent.rcptTyCd, sent.orgInvcNo, sent.invcNo, sent.rfdRsnCd, sent.totAmt], ['R', 1, 2, '03', 116]);
  const text = paper(r, s); assert.match(text, /Credit note/); assert.match(text, /ORIGINAL CU INVOICE NO: KRACU0100000001\/1/); assert.match(text, /-116\.00/);
  assert.equal((await back()).status, 409);
});
test('goods cannot be sold beyond recorded stock', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'A', stock: 1000 });
  assert.equal((await sell(s, [{ productId: p.id, qty: 1000 }, { productId: p.id, qty: 1000 }], 12000)).status, 409);
});
test('VSCU, the unit that runs in the shop', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra, { unit: 'vscu', taxable: 'net' }); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'B', price: 11600 }), sale = (await sell(s, [{ productId: p.id, qty: 1000 }], 11600)).data;
  assert.ok(kra.log.some((l) => l.path === '/trnsSales/saveSales')); assert.equal(sale.sig.cuId, 'KRACU0400000009'); assert.equal(sale.sig.sign, 'TQZMKL57AGBMSTPO');
  assert.deepEqual([kra.sales()[0].taxblAmtB, kra.sales()[0].taxAmtB, kra.sales()[0].totAmt], [100, 16, 116]); assert.equal(kra.sales()[0].cmcKey, undefined);
});
test('activation checks and secrets', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  assert.ok(!JSON.stringify(await s.get('/api/boot')).includes('secret-cmc-key'));
  assert.equal((await s.call('POST', '/api/etims/activate', { pin: '123' })).status, 400);
  assert.equal((await s.call('PUT', '/api/settings', { taxInclusive: false })).status, 400);
  await s.put('/api/settings', { etims: { ...s.app.settings.etims, on: false, pin: 'X' } });
  assert.equal(s.app.settings.etims.on, true); assert.equal(s.app.settings.etims.pin, 'P051234567X');
});
test('a reinstalled shop carries on from the last invoice KRA has', async (t) => {
  const kra = await fakeKra(); kra.last = 40; kra.tellsLast = true;
  const s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'A' }); assert.equal((await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data.sig.rcptNo, 41);
});
test('when KRA does not say the last number, the owner can enter it', async (t) => {
  const kra = await fakeKra(); kra.last = 40;
  const s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  const p = await addProduct(s, { tax: 'A' }), bad = (await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data;
  assert.equal(bad.sig_state, 'rejected'); assert.match(bad.sig_error, /last invoice number/i);
  await s.post('/api/etims/activate', { ...s.app.settings.etims, lastInvoice: 40 });
  assert.equal((await s.post(`/api/etims/sign/${bad.uid}`)).sig.rcptNo, 41);
  await s.post('/api/etims/activate', { ...s.app.settings.etims, lastInvoice: 3 });
  assert.equal((await sell(s, [{ productId: p.id, qty: 1000 }], 6000)).data.sig.rcptNo, 42, 'the count never goes backwards');
});
test('moving from the KRA test server to the live one starts clean', async (t) => {
  const test1 = await fakeKra(), live = await fakeKra(), s = await etimsShop(test1); t.after(async () => { await s.stop(); test1.close(); live.close(); });
  const p = await addProduct(s, { tax: 'A' }), line = [{ productId: p.id, qty: 1000 }], old = (await sell(s, line, 6000)).data; await sell(s, line, 6000);
  assert.match(paper(old, s), /KRA TEST SERVER/);
  const s2 = { app: s.app } as any; s2.app.fetch = ((u: any, o: any) => fetch(String(u).replace('https://etims-api.kra.go.ke/etims-api', live.url), o)) as any;
  await s.post('/api/etims/activate', { ...s.app.settings.etims, env: 'production', pin: 'P059999999Z' });
  const first = (await sell(s, line, 6000)).data;
  assert.equal(first.sig.rcptNo, 1); assert.doesNotMatch(paper(first, s), /TEST SERVER/); assert.match(first.sig.qr, /^https:\/\/etims\.kra\.go\.ke/);
  await sendDue(s); assert.equal(live.stock().length, 1, 'stock changes from testing are not sent to the live server');
  const back = (await s.post('/api/refund', { uid: uid(), saleUid: old.uid, lines: [{ n: 1, qty: 1000 }], method: 'cash', reason: 'x' })); assert.equal(back.sig_state, 'none', 'a test receipt gets no live credit note');
  assert.equal((await s.call('POST', '/api/etims/activate', { ...s.app.settings.etims, env: 'sandbox' })).status, 400, 'no going back once live');
});
test('stock numbers used by an earlier installation are stepped over', async (t) => {
  const kra = await fakeKra(), s = await etimsShop(kra); t.after(async () => { await s.stop(); kra.close(); });
  kra.stockLast = 25; const p = await addProduct(s, { tax: 'A' }); await sell(s, [{ productId: p.id, qty: 1000 }], 6000); await sendDue(s);
  assert.ok(kra.stock().at(-1).sarNo > 25); assert.equal(s.app.db.get("SELECT count(*) n FROM job WHERE kind='kra-stock'")!.n, 0);
});
