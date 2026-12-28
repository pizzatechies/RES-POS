import { createReadStream, createWriteStream, openSync, readSync, closeSync, rmSync, mkdirSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Row } from './db.ts';
import { type App, type Staff, fail } from './app.ts';
import { readXlsx } from './xlsx.ts';
import { toMinor, toNumber, toQty } from '../shared/format.ts';

const FIELDS: Record<string, string[]> = {
  name: ['name', 'product', 'productname', 'item', 'itemname', 'description', 'title', 'jina', 'nom', 'nombre'], price: ['price', 'sellingprice', 'retail', 'retailprice', 'saleprice', 'unitprice', 'bei', 'prix', 'precio'],
  cost: ['cost', 'costprice', 'buyingprice', 'purchaseprice', 'wholesale'], codes: ['barcode', 'barcodes', 'ean', 'upc', 'gtin', 'ean13', 'plu'], sku: ['sku', 'code', 'itemcode', 'productcode', 'ref', 'reference'],
  category: ['category', 'department', 'group', 'section', 'dept'], tax: ['tax', 'taxcode', 'vat', 'taxtype'], unit: ['unit', 'uom', 'measure'], stock: ['stock', 'quantity', 'qty', 'onhand', 'stockonhand', 'balance'],
  low: ['low', 'lowstock', 'reorder', 'reorderlevel', 'minimum', 'min'], weighed: ['weighed', 'byweight', 'scale'], kraClass: ['kraclass', 'itemclass', 'itemclassification', 'unspsc', 'hscode'],
};
interface Upload { file: string; kind: 'csv' | 'xlsx'; sep: string }
export interface Progress { state: 'running' | 'done' | 'failed'; read: number; added: number; updated: number; skipped: number; errors: { row: number; message: string }[]; error?: string; seconds?: number }

export class Importer {
  app: App; progress: Progress | null = null;
  private uploads = new Map<string, Upload>();
  constructor(app: App) { this.app = app; }

  async upload(body: Readable) {
    const dir = join(this.app.dir, 'imports'), id = randomUUID(), file = join(dir, id);
    mkdirSync(dir, { recursive: true });
    await pipeline(body, createWriteStream(file));
    const fd = openSync(file, 'r'), head = Buffer.alloc(65536), n = readSync(fd, head, 0, 65536, 0);
    closeSync(fd);
    if (head.readUInt32LE(0) === 0xe011cfd0) { rmSync(file); fail('This is the old .xls format. Save it as .xlsx or CSV and try again.'); }
    const kind = head[0] === 0x50 && head[1] === 0x4b ? 'xlsx' : 'csv', first = head.toString('utf8', 0, n).split(/\r?\n/)[0];
    const sep = [',', ';', '\t', '|'].map((s) => [first.split(s).length, s] as const).sort((a, b) => b[0] - a[0])[0][1];
    const up: Upload = { file, kind, sep }, sample: string[][] = [];
    for await (const r of rowsOf(up)) { sample.push(r); if (sample.length > 6) break; }
    if (sample.length < 2) { rmSync(file); fail('This file has no products in it. The first row should be column names.'); }
    this.uploads.set(id, up);
    const header = sample[0].map((h) => h.trim()), key = (h: string) => h.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
    const map: Record<string, number> = {};
    for (const [field, names] of Object.entries(FIELDS)) { const i = header.findIndex((h, c) => names.includes(key(h)) && !Object.values(map).includes(c)); if (i >= 0) map[field] = i; }
    this.app.settings.productFields.forEach((f) => { const i = header.findIndex((h) => key(h) === key(f.label)); if (i >= 0) map[`x:${f.key}`] = i; });
    return { id, header, sample: sample.slice(1), map };
  }

  start(id: string, map: Record<string, number>, staff: Staff) {
    const up = this.uploads.get(id) ?? fail('Choose the file again.', 404);
    if (this.progress?.state === 'running') fail('Another import is still running.', 409);
    if (map.name === undefined || map.price === undefined) fail('Say which columns hold the name and the price.');
    const p: Progress = (this.progress = { state: 'running', read: 0, added: 0, updated: 0, skipped: 0, errors: [] }), began = this.app.now();
    this.uploads.delete(id);
    const done = this.run(up!, map, p, staff).then(() => { p.state = 'done'; }, (e) => { p.state = 'failed'; p.error = e.message; }).finally(() => { p.seconds = Math.round((this.app.now() - began) / 1000); rmSync(up!.file, { force: true }); });
    return { progress: p, done };
  }

  private async run(up: Upload, map: Record<string, number>, p: Progress, staff: Staff) {
    const app = this.app, db = app.db, dec = app.settings.decimals, cats = new Map<string, number>();
    const taxes = new Map(app.settings.taxes.flatMap((t) => [[t.code.toLowerCase(), t.code], [t.name.toLowerCase(), t.code]] as [string, string][]));
    const byRate = new Map([...app.settings.taxes].reverse().map((t) => [t.rate, t.code]));
    const extra = Object.keys(map).filter((k) => k.startsWith('x:'));
    let batch: [number, string[]][] = [];

    const one = (c: string[], rev: number) => {
      const get = (k: string) => (map[k] === undefined ? '' : (c[map[k]] ?? '').trim());
      const name = get('name'), price = toMinor(get('price'), dec);
      if (!name) throw new Error('No name.');
      if (price === null || price < 0) throw new Error(`"${get('price')}" is not a price.`);
      const row: Row = { name: name.slice(0, 200), price, rev };
      const cost = get('cost'), stockText = get('stock'), low = get('low'), tax = get('tax').toLowerCase();
      if (cost) row.cost = toMinor(cost, dec) ?? bad('cost', cost);
      if (low) row.low = Math.max(0, toQty(low) ?? bad('low stock level', low));
      if (tax) row.tax = taxes.get(tax) ?? byRate.get(toNumber(tax) ?? NaN) ?? bad('tax', get('tax'));
      if (get('unit')) row.unit = get('unit').slice(0, 12);
      if (get('weighed')) row.weighed = /^(1|y|yes|true|kg|ndio|oui|si)$/i.test(get('weighed')) ? 1 : 0;
      if (get('category')) row.category_id = category(get('category').slice(0, 60));
      if (get('kraClass')) row.kra = JSON.stringify({ cls: get('kraClass') });
      if (extra.length) row.extra = JSON.stringify(Object.fromEntries(extra.map((k) => [k.slice(2), get(k)]).filter(([, v]) => v)));
      const stock = stockText ? toQty(stockText) ?? bad('stock', stockText) : null, sku = get('sku') || null, codes = get('codes').split(/[|;\s]+/).filter(Boolean);
      let id: number | undefined;
      for (const code of codes) id ??= db.get('SELECT product_id id FROM barcode WHERE code=?', code)?.id;
      if (sku) id ??= db.get('SELECT id FROM product WHERE sku=?', sku)?.id;
      if (id) {
        const old = db.get('SELECT stock FROM product WHERE id=?', id)!;
        if (sku) row.sku = sku;
        db.update('product', id, { ...row, active: 1 });
        if (stock !== null && stock !== old.stock) { db.run('UPDATE product SET stock=? WHERE id=?', stock, id); db.insert('stock_move', { at: app.now(), product_id: id, qty: stock - old.stock, kind: 'count', note: 'Import', staff_name: staff.name }); }
        p.updated++;
      } else {
        id = Number(db.insert('product', { sku, tax: app.settings.defaultTax, ...row, stock: stock ?? 0 }).lastInsertRowid);
        p.added++;
      }
      for (const code of codes) db.run('INSERT INTO barcode(code,product_id) VALUES(?,?) ON CONFLICT(code) DO UPDATE SET product_id=excluded.product_id', code.slice(0, 64), id);
    };
    const bad = (what: string, v: string): never => { throw new Error(`"${v}" is not a ${what}.`); };
    const category = (name: string) => {
      let id = cats.get(name.toLowerCase());
      if (!id) {
        const old = db.get('SELECT id,active FROM category WHERE name=?', name);
        if (old && !old.active) db.update('category', old.id, { active: 1, rev: db.rev() });
        id = old?.id ?? Number(db.insert('category', { name, rev: db.rev() }).lastInsertRowid);
        cats.set(name.toLowerCase(), id!);
      }
      return id;
    };
    const flush = () => {
      if (!batch.length) return;
      db.tx(() => {
        const rev = db.rev(), before = p.added;
        for (const [n, cells] of batch) {
          db.raw.exec('SAVEPOINT r');
          const [added, updated] = [p.added, p.updated];
          try { one(cells, rev); } catch (e: any) {
            db.raw.exec('ROLLBACK TO r'); cats.clear(); p.added = added; p.updated = updated; p.skipped++;
            if (p.errors.length < 200) p.errors.push({ row: n, message: /UNIQUE/.test(e.message) ? 'Its code is already used by another product.' : e.message });
          }
          db.raw.exec('RELEASE r');
        }
        db.setMeta('products', db.meta('products', 0) + p.added - before);
      });
      batch = [];
    };
    let n = 0;
    for await (const r of rowsOf(up)) {
      if (n++ === 0 || !r.some((c) => c.trim())) continue;
      batch.push([n, r]);
      p.read++;
      // Small batches with a pause between them, so tills keep selling during a long import.
      if (batch.length >= 1000) { flush(); await new Promise((ok) => setImmediate(ok)); }
    }
    flush();
    db.setMeta('products', db.get('SELECT count(*) n FROM product WHERE active=1')!.n);
  }
}

async function* rowsOf(up: Upload): AsyncGenerator<string[]> {
  if (up.kind === 'xlsx') yield* readXlsx(up.file);
  else yield* parseCsv(createReadStream(up.file, { encoding: 'utf8', highWaterMark: 1 << 18 }), up.sep);
}
export async function* parseCsv(chunks: AsyncIterable<string>, sep: string): AsyncGenerator<string[]> {
  let row: string[] = [], cell = '', quoted = false, wasQuote = false, start = true;
  for await (let chunk of chunks) {
    if (start) { chunk = chunk.replace(/^\uFEFF/, ''); start = false; }
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (wasQuote) { wasQuote = false; if (c === '"') { cell += '"'; continue; } quoted = false; }
      if (quoted) { if (c === '"') wasQuote = true; else cell += c; }
      else if (c === '"' && !cell) quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell.endsWith('\r') ? cell.slice(0, -1) : cell); yield row; row = []; cell = ''; }
      else cell += c;
    }
  }
  if (cell || row.length) { row.push(cell); yield row; }
}
