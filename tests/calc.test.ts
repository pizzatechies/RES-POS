import test from 'node:test';
import assert from 'node:assert/strict';
import { cashRound, priceCart, share } from '../shared/calc.ts';
import { toMinor, toNumber, toQty } from '../shared/format.ts';

const taxes = [{ code: 'A', name: 'Exempt', rate: 0 }, { code: 'B', name: 'VAT', rate: 16 }, { code: 'N', name: 'NY', rate: 8.875 }];

test('tax inside the price matches KRA worked example rounding', () => {
  const t = priceCart([{ price: 11600, qty: 1000, tax: 'B' }, { price: 10000, qty: 2000, tax: 'A' }], { taxes, inclusive: true });
  assert.equal(t.total, 31600); assert.equal(t.tax, 1600);
  assert.deepEqual(t.taxes.map((x) => [x.code, x.taxable, x.tax]), [['A', 20000, 0], ['B', 10000, 1600]]);
});
test('tax added on top', () => {
  const t = priceCart([{ price: 999, qty: 3000, tax: 'N' }], { taxes, inclusive: false });
  assert.equal(t.subtotal, 2997); assert.equal(t.tax, 266); assert.equal(t.total, 3263);
});
test('weighed items', () => assert.equal(priceCart([{ price: 12999, qty: 354, tax: 'A' }], { taxes, inclusive: true }).total, 4602));
test('a whole-sale discount is split without losing a cent', () => {
  const t = priceCart([1, 2, 3].map(() => ({ price: 3333, qty: 1000, tax: 'B' })), { taxes, inclusive: true, cartDisc: { kind: 'amt', value: 1000 } });
  assert.equal(t.discount, 1000); assert.equal(t.total, 8999); assert.equal(t.lines.reduce((a, l) => a + l.total, 0), 8999);
});
test('discounts never exceed the price', () => {
  assert.equal(priceCart([{ price: 500, qty: 1000, tax: 'A', disc: { kind: 'amt', value: 9999 } }], { taxes, inclusive: true }).total, 0);
  assert.equal(priceCart([{ price: 500, qty: 1000, tax: 'A', disc: { kind: 'pct', value: 250 } }], { taxes, inclusive: true }).total, 0);
});
test('shares always add up', () => { for (let n = 0; n < 500; n++) { const w = Array.from({ length: 1 + (n % 7) }, (_, i) => ((n * 7919 + i * 104729) % 997) + 1), a = (n * 31) % 1000; assert.equal(share(a, w).reduce((x, y) => x + y, 0), a); } });
test('cash rounding', () => { assert.equal(cashRound(1249, 100), 1200); assert.equal(cashRound(1250, 100), 1300); assert.equal(cashRound(1249, 1), 1249); });
test('typed and imported numbers', () => {
  for (const [text, want] of [['1,234.50', 123450], ['1.234,50', 123450], ['KSh 60', 6000], ['12,5', 1250], ['1,234', 123400], ['0.07', 7], ['1.005', 101], ['Ksh. 60.00', 6000], ['1.234.567', 123456700]] as const) assert.equal(toMinor(text, 2), want, text);
  assert.equal(toMinor('free', 2), null); assert.equal(toMinor('', 2), null); assert.equal(toNumber('-3'), -3); assert.equal(toQty('0.354'), 354);
});
