import test from 'node:test';
import assert from 'node:assert/strict';
import { codesFrom, gtinOk, KeyReader, LineReader, type Scan } from '../shared/scanner.ts';
import { scan, saveProduct } from '../server/products.ts';
import { shopServer } from './helpers.ts';

const CODES: Record<string, string> = { '-': 'Minus', '*': 'Digit8', '/': 'Slash', '.': 'Period', ' ': 'Space' };
const code = (c: string) => CODES[c] ?? (/\d/.test(c) ? `Digit${c}` : `Key${c.toUpperCase()}`);
/** Presses keys the way a scanner or a person would: `gap` milliseconds apart, then `end`. */
function press(r: KeyReader, text: string, x: { gap?: number | number[]; end?: string; from?: number; repeat?: boolean; keys?: (c: string) => string } = {}) {
  let at = x.from ?? 1000; const got: unknown[] = [];
  [...text].forEach((c, i) => { if (i) at += Array.isArray(x.gap) ? x.gap[i - 1] : x.gap ?? 8; got.push(r.feed({ key: x.keys?.(c) ?? c, code: code(c), at, repeat: x.repeat && i > 0 })); });
  const last = at;
  if (x.end !== '') { at += 8; got.push(r.feed({ key: x.end ?? 'Enter', code: x.end ?? 'Enter', at })); }
  return { got, at, last, scan: got.find((g): g is Scan => typeof g === 'object') };
}
const MILK = '6161100100015', GOUDA = '6009876543219';

test('a scanner is told apart from a person typing', () => {
  assert.equal(press(new KeyReader(), MILK).scan?.code, MILK);
  assert.equal(press(new KeyReader(), MILK, { gap: 40 }).scan?.code, MILK, 'a slow Bluetooth scanner');
  assert.equal(press(new KeyReader(), '4011', { gap: 8 }).scan?.code, '4011', 'a short shop code');
  assert.equal(press(new KeyReader(), MILK, { gap: 90 }).scan, undefined, 'a very fast typist');
  assert.equal(press(new KeyReader(), '2000', { gap: 40 }).scan, undefined, 'cash typed quickly');
  assert.equal(press(new KeyReader(), '000000000', { gap: 30, repeat: true }).scan, undefined, 'a key held down');
});
test('a scan that stutters once is still one whole code', () => {
  assert.equal(press(new KeyReader(), MILK, { gap: [8, 8, 8, 8, 8, 200, 8, 8, 8, 8, 8, 8] }).scan?.code, MILK);
});
test('a number typed just before a scan is not part of the code', () => {
  const quick = Array(12).fill(8), all = (typed: string, gaps: number[], code = MILK) => { const s = press(new KeyReader(), typed + code, { gap: [...gaps, ...Array(code.length - 1).fill(8)] }).scan; return [s?.code, s?.typed]; };
  assert.deepEqual(all('24', [110, 180]), [MILK, 2]); assert.deepEqual(all('5', [200]), [MILK, 1]); assert.deepEqual(all('3*', [150, 240]), [MILK, 2]); assert.deepEqual(all('24', [110, 180], 'CARD-7781'), ['CARD-7781', 2]);
  assert.deepEqual([press(new KeyReader(), MILK, { gap: quick }).scan].map((s) => [s?.code, s?.typed]), [[MILK, 0]]);
  assert.equal(press(new KeyReader(), 'CARD-7781', { gap: [8, 8, 8, 150, 8, 8, 8, 8] }).scan?.code, 'CARD-7781', 'a stutter is not typing');
});
test('scanners may end with Enter, Tab or nothing', () => {
  assert.equal(press(new KeyReader(), MILK, { end: 'Tab' }).scan?.end, 'Tab');
  const r = new KeyReader(), { last } = press(r, MILK, { end: '' });
  assert.equal(r.quiet(last + 100), null, 'too early to know');
  assert.deepEqual([r.quiet(last + 260)].map((s) => [s?.code, s?.end]), [[MILK, '']]);
  assert.equal(r.feed({ key: 'Enter', code: 'Enter', at: last + 300 }), 'swallow', 'an Enter that comes late must not open the payment window');
  const half = new KeyReader(), h = press(half, '616110010', { end: '' });
  assert.equal(half.quiet(h.last + 260), null, 'half a barcode is not a barcode');
});
test('a second Enter from the scanner is ignored, and a person pressing Enter later is not', () => {
  const r = new KeyReader(), { at } = press(r, MILK);
  assert.equal(r.feed({ key: 'Enter', code: 'Enter', at: at + 10 }), 'swallow');
  assert.equal(r.feed({ key: 'Enter', code: 'Enter', at: at + 900 }), 'pass');
  const next = press(r, MILK, { from: at + 950 }); press(r, 'x', { from: next.at + 5, end: '' });
  assert.equal(press(new KeyReader(), MILK).scan?.code, MILK);
});
test('two scans straight after each other stay two scans', () => {
  const r = new KeyReader(), a = press(r, MILK), b = press(r, '6161100400025', { from: a.at + 20 });
  assert.deepEqual([a.scan?.code, b.scan?.code], [MILK, '6161100400025']);
});
test('digits come out right on French and Arabic keyboards', () => {
  const french: Record<string, string> = { 1: '&', 2: 'é', 3: '"', 4: "'", 5: '(', 6: '-', 7: 'è', 8: '_', 9: 'ç', 0: 'à' };
  assert.equal(press(new KeyReader(), MILK, { keys: (c) => french[c] }).scan?.code, MILK);
  assert.equal(press(new KeyReader(), MILK, { keys: (c) => String.fromCharCode(0x660 + Number(c)) }).scan?.code, MILK);
  assert.equal(press(new KeyReader(), 'T1-000123', { keys: (c) => (/\d/.test(c) ? french[c] : c === '-' ? ')' : c.toLowerCase()) }).scan?.code.toUpperCase(), 'T1-000123');
});
test('separators inside a 2D code are kept and never reach the shortcuts', () => {
  const r = new KeyReader(); let at = 1000; const feed = (k: object) => r.feed({ key: '', code: '', at: (at += 8), ...k } as any);
  for (const c of '010616110010001510AB') feed({ key: c, code: code(c) });
  assert.equal(feed({ key: ']', code: 'BracketRight', ctrl: true }), 'swallow'); for (const c of '17270101') feed({ key: c, code: code(c) });
  assert.equal(feed({ key: 'F8', code: 'F8' }), 'swallow'); for (const c of '21X9') feed({ key: c, code: code(c) });
  assert.equal((feed({ key: 'Enter', code: 'Enter' }) as Scan).code, '010616110010001510AB\x1d17270101\x1d21X9');
  assert.equal(new KeyReader().feed({ key: 'F8', code: 'F8', at: 1 }), 'pass', 'a person pressing F8');
});
test('a cable scanner sends lines, in any pieces, with or without an ending', () => {
  const r = new LineReader();
  assert.deepEqual(r.feed('61611001'), []); assert.deepEqual(r.feed('00015\r\n61611'), [MILK]); assert.deepEqual(r.feed('00400025\r'), ['6161100400025']); assert.deepEqual(r.feed('\n'), []);
  assert.deepEqual(r.feed(`\x02${MILK}\x03`), []); assert.equal(r.quiet(), MILK); assert.equal(r.quiet(), null);
});
test('check digits', () => { for (const c of [MILK, '96385074', '036000291452', '10614141000415']) assert.ok(gtinOk(c), c); for (const c of ['6161100100016', '123', '']) assert.ok(!gtinOk(c), c); });
test('one product number is found however the scanner writes it', () => {
  const has = (raw: string, c: string) => assert.ok(codesFrom(raw).codes.includes(c), `${JSON.stringify(raw)} should find ${c}, got ${codesFrom(raw).codes}`);
  has(`]E0${MILK}`, MILK); has(`F${MILK}`, MILK); has('036000291452', '0036000291452'); has('0036000291452', '036000291452'); has(`0${MILK}`, MILK); has('04252614', '042100005264');
  has(`01${'0' + MILK}`, MILK); has(`]d201${'0' + MILK}17270101`, MILK); has(`(01)0${MILK}(10)LOT5(17)270101`, MILK); has(`https://id.gs1.org/01/0${MILK}/10/LOT5?17=270101`, MILK);
  assert.ok(!codesFrom('10614141000415').codes.includes('0614141000418'), 'a carton is not one item');
  assert.equal(codesFrom(`01${'0' + MILK}3103001250`).qty, 1250); assert.equal(codesFrom(`01${'0' + MILK}10LOT5\x1d3102000150`).qty, 1500);
});
test('the shop finds products from every form, and exact codes always win', async () => {
  const { app, stop } = await shopServer(); try {
    const owner = { id: 1, name: 'Test' } as any, base = { price: 10000, tax: 'A' };
    const cheese = saveProduct(app, { ...base, name: 'Gouda', weighed: true, unit: 'kg', codes: [GOUDA] } as any, owner), box = saveProduct(app, { ...base, name: 'Odd code', codes: [`F${GOUDA}`] } as any, owner);
    assert.equal(scan(app, `F${GOUDA}`)?.product.id, box.id); assert.equal(scan(app, `]E0${GOUDA}`)?.product.id, cheese.id);
    const g = scan(app, `010${GOUDA}3103000750`)!; assert.equal(g.product.id, cheese.id); assert.equal(g.qty, 750);
    assert.equal(scan(app, '0201234012345'), null, 'a zero in front must not turn a code into a scale label'); assert.equal(scan(app, 'https://example.com/menu'), null);
  } finally { await stop(); }
});
