import type { Row } from './db.ts';
import { type App, type Staff, fail } from './app.ts';
import { addJob } from './jobs.ts';
import { checkRecipe, type Use, named } from './menu.ts';
import { codesFrom } from '../shared/scanner.ts';
import type { ScaleRule } from '../shared/settings.ts';

const COLS = 'p.id,p.sku,p.name,p.price,p.cost,p.tax,p.category_id,p.unit,p.weighed,p.open_price,p.track,p.stock,p.low,p.promo,p.promo_from,p.promo_to,p.active,p.extra,p.kra,p.sold,p.station,p.choices,p.recipe';
export const PAGE = 60;

/** The price that applies right now, with a promotion if one is running. */
export function priceNow(p: Row, at: number) {
  return p.promo !== null && p.promo !== undefined && (!p.promo_from || p.promo_from <= at) && (!p.promo_to || p.promo_to >= at) ? p.promo : p.price;
}
export function shape(app: App, p: Row) {
  return { ...p, extra: p.extra ? JSON.parse(p.extra) : {}, kra: p.kra ? JSON.parse(p.kra) : {}, choices: p.choices ? JSON.parse(p.choices) : [], recipe: p.recipe ? JSON.parse(p.recipe) : [], now: priceNow(p, app.now()) } as Row;
}
export function getProduct(app: App, id: number, full = false) {
  const p = app.db.get(`SELECT ${COLS} FROM product p WHERE p.id=?`, id);
  if (!p) return null;
  const out = shape(app, p);
  if (full) {
    out.codes = codesOf(app, id);
    out.recipe = named(app, out.recipe);
    out.moves = app.db.all('SELECT at,qty,kind,ref,supplier,note,staff_name FROM stock_move WHERE product_id=? ORDER BY id DESC LIMIT 20', id);
  }
  return out;
}
export const codesOf = (app: App, id: number) => app.db.all('SELECT code FROM barcode WHERE product_id=? ORDER BY code', id).map((r) => r.code as string);

export function readScaleLabel(code: string, rules: ScaleRule[]) {
  for (const r of rules) {
    const len = r.prefix.length + r.itemDigits + r.valueDigits;
    if (!/^\d+$/.test(code) || !code.startsWith(r.prefix) || (code.length !== len && code.length !== len + 1)) continue;
    const item = code.slice(r.prefix.length, r.prefix.length + r.itemDigits);
    return { rule: r, item, value: Number(code.slice(r.prefix.length + r.itemDigits, len)) };
  }
  return null;
}
export function scan(app: App, raw: string): { product: Row; qty: number; amount?: number; code?: string } | null {
  const { codes, plain, qty } = codesFrom(raw), named = (sql: string, c: string) => { const id = app.db.get(sql, c)?.id, p = id && getProduct(app, id); return p?.active ? p : null; };
  const byCode = (c: string) => named('SELECT product_id AS id FROM barcode WHERE code=?', c), bySku = (c: string) => named('SELECT id FROM product WHERE sku=?', c);
  for (const c of codes) {
    const p = byCode(c);
    if (p) return qty && p.weighed && !plain.includes(c) ? { product: p, qty, code: plain.at(-1) } : { product: p, qty: 1000 };
  }
  for (const code of plain) {
    const label = readScaleLabel(code, app.settings.scale);
    if (!label) continue;
    const item = label.item.replace(/^0+/, ''), p = byCode(label.item) ?? byCode(item) ?? bySku(label.item) ?? bySku(item);
    if (!p) continue;
    if (label.rule.kind === 'weight') return { product: p, qty: Math.round(label.value * 10 ** (3 - label.rule.valueDecimals)), code };
    const amount = Math.round(label.value * 10 ** (app.settings.decimals - label.rule.valueDecimals));
    return { product: p, qty: p.now > 0 ? Math.max(1, Math.round((amount * 1000) / p.now)) : 1000, amount, code };
  }
  for (const c of plain) { const p = bySku(c); if (p) return { product: p, qty: 1000 }; }
  return null;
}

/**
 * Turns the start of a word into something the index can walk in order and stop early. Short starts have their own index.
 * Longer ones become the few whole words that begin that way, because a plain prefix search would first gather every match.
 */
function starting(app: App, w: string) {
  if (w.length <= 3) return `"${w}"*`;
  const found = app.db.all('SELECT term FROM temp.product_words WHERE term>=? AND term<=? LIMIT 41', w, `${w}\u{10FFFF}`);
  return found.length > 40 ? `"${w}"*` : found.length ? `(${found.map((r) => `"${r.term}"`).join(' OR ')})` : null;
}
export function searchProducts(app: App, q: { q?: string; cat?: number; after?: number; low?: boolean; limit?: number; off?: boolean; menu?: boolean }) {
  const limit = Math.min(q.limit ?? PAGE, 200), after = q.after ?? 0;
  const words = (q.q ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  // Ingredients are bought and counted but never sold on their own, so tills and waiters do not see them.
  let rows: Row[]; const sold = q.menu ? 'AND p.sold=1' : '';
  if (words.join('').length >= 2) {
    const hit = after ? null : scan(app, q.q!), exact = hit && (hit.product.sold || !q.menu) ? hit : null;
    const terms = words.map((w) => starting(app, w));
    if (terms.some((t) => !t)) return { rows: exact ? [exact.product] : [], next: null };
    const match = terms.join(' AND ');
    rows = app.db.all(`SELECT ${COLS} FROM product_fts f JOIN product p ON p.id=f.rowid WHERE product_fts MATCH ? AND f.rowid>? ${q.cat ? 'AND p.category_id=?' : ''} ${sold} ORDER BY f.rowid LIMIT ?`,
      ...[match, after, ...(q.cat ? [q.cat] : []), limit]);
    if (exact) rows = [exact.product, ...rows.filter((r) => r.id !== exact.product.id)];
  } else if (q.low) rows = app.db.all(`SELECT ${COLS} FROM product p WHERE p.active=1 AND p.track=1 AND p.low>0 AND p.stock<=p.low AND p.id>? ORDER BY p.id LIMIT ?`, after, limit);
  else if (q.cat) rows = app.db.all(`SELECT ${COLS} FROM product p WHERE p.active=1 AND p.category_id=? AND p.id>? ${sold} ORDER BY p.id LIMIT ?`, q.cat, after, limit);
  else rows = app.db.all(`SELECT ${COLS} FROM product p WHERE p.active=${q.off ? 0 : 1} AND p.id>? ${sold} ORDER BY p.id LIMIT ?`, after, limit);
  return { rows: rows.map((r) => ('now' in r ? r : shape(app, r))), next: rows.length >= limit ? rows[rows.length - 1].id : null };
}
export const productCount = (app: App) => app.db.meta<number>('products', 0);

export interface ProductIn {
  id?: number; sku?: string | null; name: string; price: number; cost?: number; tax?: string; category_id?: number | null; unit?: string; weighed?: boolean; open_price?: boolean;
  track?: boolean; stock?: number; low?: number; promo?: number | null; promo_from?: number | null; promo_to?: number | null; active?: boolean; extra?: Row; kra?: Row; codes?: string[];
  sold?: boolean; station?: string | null; choices?: number[]; recipe?: Use[];
}
const int = (v: unknown, name: string, min = 0) => (Number.isSafeInteger(v) && (v as number) >= min ? (v as number) : fail(`${name} is not a valid number.`));

export function saveProduct(app: App, p: ProductIn, staff?: Staff | null) {
  const name = String(p.name ?? '').trim();
  if (!name) fail('Give the product a name.');
  int(p.price, 'Price');
  if (p.station && !app.settings.kitchen.stations.some((s) => s.id === p.station)) fail('That kitchen station no longer exists.');
  const recipe = checkRecipe(app, p.recipe, p.id), choices = [...new Set(p.choices ?? [])].filter((c) => app.db.get('SELECT 1 FROM choice WHERE id=? AND active=1', c));
  if (p.tax && !app.settings.taxes.some((t) => t.code === p.tax)) fail(`There is no tax called ${p.tax}.`);
  return app.db.tx(() => {
    const old = p.id ? app.db.get('SELECT stock,active,kra FROM product WHERE id=?', p.id) : null;
    if (p.id && !old) fail('That product no longer exists.', 404);
    const sku = p.sku?.trim() || null;
    const clash = sku && app.db.get('SELECT id,name FROM product WHERE sku=?', sku);
    if (clash && clash.id !== p.id) fail(`${clash.name} already uses the code ${sku}.`);
    const kra = { ...(old?.kra ? JSON.parse(old.kra) : {}), ...p.kra };
    const row: Row = {
      sku, name, price: p.price, cost: int(p.cost ?? 0, 'Cost'), tax: p.tax ?? app.settings.defaultTax, category_id: p.category_id ?? null, unit: p.unit?.trim() ?? '',
      weighed: !!p.weighed, open_price: !!p.open_price, track: recipe.length ? false : p.track ?? true, low: int(p.low ?? 0, 'Low stock level'), promo: p.promo ?? null, promo_from: p.promo_from ?? null,
      promo_to: p.promo_to ?? null, active: p.active ?? true, extra: p.extra && Object.keys(p.extra).length ? p.extra : null, kra: Object.keys(kra).length ? { ...kra, sent: false } : null,
      sold: p.sold ?? true, station: p.station || null, choices: choices.length ? choices : null, recipe: recipe.length ? recipe : null, rev: app.db.rev(),
    };
    let id = p.id;
    if (id) app.db.update('product', id, row);
    else id = Number(app.db.insert('product', { ...row, stock: 0 }).lastInsertRowid);
    const now = row.active ? 1 : 0, was = old?.active ?? 0;
    if (now !== was) app.db.setMeta('products', productCount(app) + now - was);
    if (p.codes) {
      app.db.run('DELETE FROM barcode WHERE product_id=?', id);
      for (const code of new Set(p.codes.map((c) => String(c).trim()).filter(Boolean))) {
        const other = app.db.get('SELECT p.name FROM barcode b JOIN product p ON p.id=b.product_id WHERE b.code=?', code);
        if (other) fail(`${other.name} already uses the barcode ${code}.`);
        app.db.insert('barcode', { code, product_id: id });
      }
    }
    if (p.stock !== undefined && p.stock !== (old?.stock ?? 0)) moveStock(app, id!, p.stock - (old?.stock ?? 0), old ? 'count' : 'opening', { staff });
    return getProduct(app, id!, true)!;
  });
}

export function moveStock(app: App, productId: number, qty: number, kind: string, x: { ref?: string; cost?: number; supplier?: string; note?: string; staff?: Staff | null; staffName?: string; at?: number } = {}) {
  if (!qty) return;
  app.db.run('UPDATE product SET stock=stock+?, rev=? WHERE id=?', qty, app.db.rev(), productId);
  app.db.insert('stock_move', { at: x.at ?? app.now(), product_id: productId, qty, kind, ref: x.ref, cost: x.cost, supplier: x.supplier, note: x.note, staff_name: x.staff?.name ?? x.staffName });
}

/** A delivery from a supplier: adds stock and moves the cost price to the weighted average. */
export function receiveStock(app: App, input: { supplier?: string; note?: string; lines: { productId: number; qty: number; cost?: number }[] }, staff: Staff) {
  if (!input.lines?.length) fail('Add at least one product to the delivery.');
  const ref = `D${app.now().toString(36).toUpperCase()}`;
  app.db.tx(() => {
    for (const l of input.lines) {
      int(l.qty, 'Quantity', 1);
      const p = app.db.get('SELECT stock,cost FROM product WHERE id=?', l.productId) ?? fail('That product no longer exists.', 404);
      moveStock(app, l.productId, l.qty, 'delivery', { ref, cost: l.cost, supplier: input.supplier, note: input.note, staff });
      if (l.cost !== undefined) {
        const have = Math.max(0, p!.stock);
        app.db.run('UPDATE product SET cost=? WHERE id=?', Math.round((have * p!.cost + l.qty * int(l.cost, 'Cost')) / (have + l.qty)), l.productId);
      }
    }
    tellKra(app, ref, '02', input.lines, staff);
  });
  return { ref };
}
export function adjustStock(app: App, x: { productId: number; qty: number; kind: 'count' | 'damage' | 'expired' | 'theft' | 'other'; note?: string }, staff: Staff) {
  const p = app.db.get('SELECT stock FROM product WHERE id=?', x.productId) ?? fail('That product no longer exists.', 404);
  int(x.qty, 'Quantity');
  const change = x.kind === 'count' ? x.qty - p!.stock : -x.qty;
  app.db.tx(() => {
    moveStock(app, x.productId, change, x.kind, { note: x.note, staff });
    if (change) tellKra(app, `A${app.now()}-${x.productId}`, change > 0 ? '06' : x.kind === 'damage' || x.kind === 'expired' ? '15' : '16', [{ productId: x.productId, qty: change }], staff);
  });
  return getProduct(app, x.productId, true);
}

/** Stock movement codes are KRA's (OSCU specification 4.15). */
export function tellKra(app: App, ref: string, type: string, lines: Row[], staff: Pick<Staff, 'name'>) {
  if (app.settings.etims.on) addJob(app, 'kra-stock', ref, { type, at: app.now(), staff: staff.name, lines });
}

export const categories = (app: App) => app.db.all(`SELECT id,name,color,sort, NOT EXISTS(SELECT 1 FROM product WHERE category_id=c.id AND active=1 AND sold=1) AND EXISTS(SELECT 1 FROM product WHERE category_id=c.id AND active=1) AS hidden
  FROM category c WHERE active=1 ORDER BY sort,name`);
export function saveCategory(app: App, c: { id?: number; name: string; color?: string; sort?: number; active?: boolean }) {
  const name = String(c.name ?? '').trim();
  if (!name) fail('Give the category a name.');
  return app.db.tx(() => {
    const same = app.db.get('SELECT id,active FROM category WHERE name=?', name);
    if (same && same.id !== c.id && same.active) fail(`There is already a category called ${name}.`);
    const row = { name, color: c.color ?? '', sort: c.sort ?? 0, active: c.active ?? true, rev: app.db.rev() };
    const id = c.id ?? same?.id;
    if (id) app.db.update('category', id, row); else app.db.insert('category', row);
    return categories(app);
  });
}
