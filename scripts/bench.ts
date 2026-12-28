// Fills a throwaway shop through the real importer and times what a cashier feels.
// npm run bench            200,000 products, about a quarter of a minute
// npm run bench 10000000   the full ten million
import { createWriteStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Service } from '../server/service.ts';
import { setup } from '../server/setup.ts';
import { scan, searchProducts } from '../server/products.ts';
import { addItems, billFor, floor, openOrder, served } from '../server/orders.ts';
import { done as cooked, kitchen } from '../server/kitchen.ts';
import { startShift } from '../server/shifts.ts';
import type { Staff } from '../server/app.ts';

const N = Number(process.argv[2] ?? 200_000), dir = mkdtempSync(join(process.env.BENCH_DIR ?? tmpdir(), 'pos-bench-'));
const words = (s: string) => s.split(' ');
const A = words('Fresh Whole Organic Lite Classic Family Premium Instant Golden Extra Original Spicy Sweet Frozen Dried Roasted Mild Dark White Smoked'), B = words('Milk Bread Sugar Tea Flour Rice Soap Detergent Toothpaste Juice Biscuits Pasta Coffee Cereal Oil Butter Yoghurt Cheese Beans Lentils Shampoo Tissue Water Soda Chips Sauce Salt Honey Jam Candles');
const C = words('Savanna Baraka Kilele Mavuno Tamu Jamii Soko Nyota Safi Bora Rafiki Pwani Mlima Ziwa Tembo Simba Duma Twiga Kifaru Chui'), U = words('100g 250g 500g 1kg 2kg 5kg 250ml 500ml 1L 2L 5L');
let seed = 7; const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, of = (a: string[]) => a[rnd(a.length)];
const log = (...a: unknown[]) => console.log(...a);
try {
  const file = join(dir, 'products.csv'), out = createWriteStream(file); let t = Date.now();
  let chunk = 'Name,Barcode,Price,Cost,Category,Stock\n';
  for (let i = 1; i <= N; i++) {
    chunk += `${of(C)} ${of(A)} ${of(B)} ${of(U)} ${i % 50000},${6160000000000 + i},${(rnd(200000) + 100) / 100},${rnd(100)},Aisle ${i % 400},${rnd(300)}\n`;
    if (chunk.length > 1e6) { if (!out.write(chunk)) await once(out, 'drain'); chunk = ''; }
  }
  out.end(chunk); await once(out, 'close');
  const v = new Service(join(dir, 'shop')), staff = { id: 1, name: 'Bench', role: 'admin', perms: ['sell'] } as Staff;
  setup(v, { type: 'both', demo: true, shop: 'Bench', country: 'KE', currency: 'KES', decimals: 2, locale: 'en-KE', language: 'en', owner: 'Bench', pin: '1234' });
  startShift(v.app, 0, staff);
  t = Date.now();
  const up = await v.importer.upload(createReadStream(file)), { progress, done } = v.importer.start(up.id, up.map, staff);
  let gap = 0, last = Date.now();
  const beat = setInterval(() => { gap = Math.max(gap, Date.now() - last); last = Date.now(); }, 5), tell = setInterval(() => log(`  ${progress.read.toLocaleString('en')} read`), 60_000);
  await done; clearInterval(beat); clearInterval(tell);
  if (progress.state !== 'done') throw new Error(progress.error);
  log(`${progress.added.toLocaleString('en')} products imported in ${((Date.now() - t) / 1000).toFixed(0)} s, ${progress.skipped} skipped, longest pause for other tills ${gap} ms`);
  log(`database ${(statSync(v.app.db.file).size / 1e9).toFixed(2)} GB`);
  const time = async (name: string, n: number, fn: (i: number) => unknown) => { const x: number[] = []; for (let i = 0; i < n; i++) { const s = performance.now(); await fn(i); x.push(performance.now() - s); } x.sort((a, b) => a - b); log(`${name.padEnd(28)} typical ${x[n >> 1].toFixed(2)} ms   slowest 1% ${x[Math.floor(n * 0.99)].toFixed(2)} ms`); };
  await time('scan a barcode', 3000, () => { if (!scan(v.app, String(6160000000000 + 1 + rnd(N)))) throw new Error('not found'); });
  await time('search, first letters', 100, () => searchProducts(v.app, { q: of(C).slice(0, 3) }));
  await time('search, two words', 100, () => searchProducts(v.app, { q: `${of(C)} ${of(B).slice(0, 4)}` }));
  await time('search, three words', 100, () => searchProducts(v.app, { q: `${of(C)} ${of(B)} ${of(U)}` }));
  await time('search, nothing found', 100, () => searchProducts(v.app, { q: `${of(C)} zzqx` }));
  await time('open a category', 100, () => searchProducts(v.app, { cat: 1 + rnd(400) }));
  await time('low stock list', 20, () => searchProducts(v.app, { low: true }));
  await time('finish a 20-item sale', 60, (i) => {
    const items = Array.from({ length: 20 }, () => scan(v.app, String(6160000000000 + 1 + rnd(N)))!.product), total = items.reduce((a, p) => a + p.now, 0);
    return v.sell({ uid: `bench-sale-${i}`, lines: items.map((p) => ({ productId: p.id, qty: 1000 })), total, payments: [{ method: 'card', amount: total }] }, staff);
  });
  const dish = (name: string) => v.app.db.get('SELECT id FROM product WHERE name=? AND sold=1 AND active=1', name)!.id as number, dishes = ['Ugali', 'Chips', 'Sukuma wiki', 'Soda 300ml'].map(dish);
  let order = '', at = 0; const bills = new Map<string, number>();
  await time('send 4 dishes to the kitchen', 150, (i) => { order = `bench-order-${i}`; openOrder(v.app, { uid: order, kind: 'takeaway', name: 'Bench' }, staff); addItems(v.app, order, dishes.map((productId, n) => ({ uid: `${order}-${n}`, productId, qty: 1000 })), staff, true); bills.set(order, billFor(v.app, order).totals.total); });
  await time('kitchen screen, 150 orders', 60, () => { if (kitchen(v.app).tickets.length !== 150) throw new Error('kitchen'); });
  await time('tables screen, 150 orders', 60, () => { if (floor(v.app).orders.length !== 150) throw new Error('floor'); });
  await time('pay for a kitchen order', 100, () => { order = `bench-order-${at++}`; const total = bills.get(order)!; cooked(v.app, dishes.map((_, n) => `${order}-${n}`)); served(v.app, order); return v.sell({ uid: `bench-paid-${order}`, order, lines: [], total, payments: [{ method: 'card', amount: total }] }, staff); });
  log(`memory ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`);
  v.app.db.close();
} finally { rmSync(dir, { recursive: true, force: true }); }
