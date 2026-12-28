import type { Row } from './db.ts';
import type { App } from './app.ts';
import { fail } from './app.ts';
import { qtyText } from '../shared/format.ts';
import { serves } from '../shared/settings.ts';

const net = (col: string) => `sum(CASE WHEN s.kind='sale' THEN ${col} ELSE -${col} END)`;
export function summary(app: App, from: number, to: number) {
  const db = app.db, one = (a: number, b: number) => db.get(`SELECT coalesce(${net('s.total')},0) total, coalesce(${net('s.tax')},0) tax, coalesce(${net('s.cost')},0) cost, coalesce(sum(CASE WHEN s.kind='sale' THEN s.discount END),0) discount,
    coalesce(sum(s.kind='sale'),0) sales, coalesce(sum(s.kind='refund'),0) refunds, coalesce(sum(CASE WHEN s.kind='refund' THEN s.total END),0) refunded FROM sale s WHERE s.at>=? AND s.at<?`, a, b)!;
  const now = one(from, to), expenses = db.get('SELECT coalesce(sum(amount),0) n FROM expense WHERE at>=? AND at<?', from, to)!.n;
  const byDay = to - from > 36 * 3600_000;
  return {
    ...now, before: one(from - (to - from), from), expenses, profit: now.total - now.tax - now.cost - expenses, step: byDay ? 'day' : 'hour',
    series: db.all(`SELECT strftime('${byDay ? '%Y-%m-%d' : '%Y-%m-%dT%H'}', s.at/1000, 'unixepoch', 'localtime') t, ${net('s.total')} total, sum(s.kind='sale') sales FROM sale s WHERE s.at>=? AND s.at<? GROUP BY 1 ORDER BY 1`, from, to),
    payments: db.all(`SELECT p.label, ${net('p.amount')} total, count(*) n FROM payment p JOIN sale s ON s.uid=p.sale_uid WHERE s.at>=? AND s.at<? GROUP BY p.method ORDER BY 2 DESC`, from, to),
    products: db.all(`SELECT i.product_id id, i.name, ${net('i.qty')} qty, ${net('i.total')} total, ${net('(i.total-i.tax-i.cost)')} profit FROM sale_item i JOIN sale s ON s.uid=i.sale_uid WHERE s.at>=? AND s.at<? GROUP BY i.product_id ORDER BY 4 DESC LIMIT 20`, from, to),
    categories: db.all(`SELECT coalesce(c.name,'Other') name, ${net('i.total')} total FROM sale_item i JOIN sale s ON s.uid=i.sale_uid LEFT JOIN product p ON p.id=i.product_id LEFT JOIN category c ON c.id=p.category_id WHERE s.at>=? AND s.at<? GROUP BY c.id ORDER BY 2 DESC LIMIT 12`, from, to),
    staff: db.all(`SELECT s.staff_name name, ${net('s.total')} total, sum(s.kind='sale') sales FROM sale s WHERE s.at>=? AND s.at<? GROUP BY s.staff_id ORDER BY 2 DESC`, from, to),
    tills: db.all(`SELECT s.till name, ${net('s.total')} total, sum(s.kind='sale') sales FROM sale s WHERE s.at>=? AND s.at<? GROUP BY s.till ORDER BY 1`, from, to),
    low: db.get('SELECT count(*) n FROM product WHERE active=1 AND track=1 AND low>0 AND stock<=low')!.n, owed: db.get('SELECT coalesce(sum(balance),0) n FROM customer WHERE balance>0')!.n,
    dining: serves(app.settings) ? dining(app, from, to) : null,
  };
}
/** What only a restaurant asks: guests, tips, how long food takes, and what was cancelled. */
function dining(app: App, from: number, to: number) {
  const db = app.db, sold = "FROM sale s WHERE s.kind='sale' AND s.at>=? AND s.at<?";
  const tables = db.get("SELECT coalesce(sum(guests),0) guests, count(*) tables, coalesce(avg(closed-opened),0) stay FROM orders WHERE kind='table' AND state='paid' AND opened>=? AND opened<?", from, to)!;
  return {
    kinds: db.all(`SELECT coalesce(s.dining->>'kind','counter') kind, sum(s.total) total, count(DISTINCT coalesce(s.order_uid,s.uid)) orders ${sold} GROUP BY 1 ORDER BY 2 DESC`, from, to), ...tables,
    spent: db.get(`SELECT coalesce(sum(s.total),0) n ${sold} AND s.dining->>'kind'='table'`, from, to)!.n,
    service: db.get(`SELECT coalesce(sum(s.dining->>'service'),0) n ${sold} AND s.dining IS NOT NULL`, from, to)!.n,
    tips: db.all(`SELECT coalesce(s.dining->>'waiter', s.staff_name) name, sum(s.tip) total ${sold} AND s.tip>0 GROUP BY 1 ORDER BY 2 DESC`, from, to),
    // Cooking time by station, from sent to ready.
    speed: db.all('SELECT station, avg(ready-sent) time, count(*) n FROM order_item WHERE ready>=? AND ready<? AND sent IS NOT NULL AND voided IS NULL GROUP BY station', from, to).map((r) => ({ ...r, name: app.settings.kitchen.stations.find((s) => s.id === r.station)?.name ?? r.station })),
    voids: db.all('SELECT i.uid, i.name, i.qty, i.price, i.reason, i.void_by, i.voided at, o.no, o.table_name FROM order_item i JOIN orders o ON o.uid=i.order_uid WHERE i.voided>=? AND i.voided<? ORDER BY i.voided DESC LIMIT 100', from, to),
  };
}

export const listExpenses = (app: App, from: number, to: number) => app.db.all('SELECT * FROM expense WHERE at>=? AND at<? ORDER BY at DESC LIMIT 500', from, to);

/** Spreadsheets run cells that begin with = + - @, so text that starts that way is given a leading apostrophe. */
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function* exportCsv(app: App, what: string, from: number, to: number): Generator<string> {
  const db = app.db, d = app.settings.decimals, m = (n: number | null) => (n === null ? null : Number((n / 10 ** d).toFixed(d))), q = (n: number) => Number(qtyText(n)), when = (t: number) => { const x = new Date(t); return new Date(t - x.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' '); };
  const sheets: Record<string, { head: string[]; sql: string; args: any[]; row: (r: Row) => unknown[] }> = {
    sales: { head: ['Receipt', 'Type', 'Date', 'Till', 'Staff', 'Customer', 'Before discount', 'Discount', 'Tax', 'Total', 'Cost', 'Paid with', 'KRA invoice', 'Order', 'Table', 'Waiter', 'Tip'], args: [from, to],
      sql: "SELECT *, (SELECT group_concat(label,', ') FROM payment WHERE sale_uid=uid) paid FROM sale WHERE at>=? AND at<? ORDER BY at",
      row: (r) => { const s = r.kind === 'sale' ? 1 : -1, sig = r.sig && JSON.parse(r.sig); return [r.no, r.kind, when(r.at), r.till, r.staff_name, r.customer_name, m(s * r.subtotal), m(s * r.discount), m(s * r.tax), m(s * r.total), m(s * r.cost), r.paid, sig ? `${sig.cuId}/${sig.rcptNo}` : '', ...((d) => [d?.no, d?.table, d?.waiter])(r.dining && JSON.parse(r.dining)), m(r.tip)]; } },
    items: { head: ['Receipt', 'Date', 'Product', 'Quantity', 'Unit price', 'Discount', 'Tax label', 'Tax', 'Total', 'Cost'], args: [from, to],
      sql: 'SELECT i.*, s.no, s.at, s.kind FROM sale_item i JOIN sale s ON s.uid=i.sale_uid WHERE s.at>=? AND s.at<? ORDER BY s.at', row: (r) => { const s = r.kind === 'sale' ? 1 : -1; return [r.no, when(r.at), r.name, s * q(r.qty), m(r.price), m(s * r.discount), r.tax_code, m(s * r.tax), m(s * r.total), m(s * r.cost)]; } },
    products: { head: ['SKU', 'Barcode', 'Name', 'Price', 'Cost', 'Category', 'Tax', 'Unit', 'Stock', 'Low stock', 'Weighed'], args: [],
      sql: "SELECT p.*, c.name cat, (SELECT group_concat(code,'|') FROM barcode WHERE product_id=p.id) codes FROM product p LEFT JOIN category c ON c.id=p.category_id WHERE p.active=1 ORDER BY p.id", row: (r) => [r.sku, r.codes, r.name, m(r.price), m(r.cost), r.cat, r.tax, r.unit, q(r.stock), q(r.low), r.weighed ? 'yes' : 'no'] },
    tax: { head: ['Date', 'Receipt', 'Type', 'Tax label', 'Rate %', 'Before tax', 'Tax'], args: [from, to], sql: 'SELECT s.no,s.at,s.kind,t.value v FROM sale s, json_each(s.taxes) t WHERE s.at>=? AND s.at<? ORDER BY s.at',
      row: (r) => { const t = JSON.parse(r.v), s = r.kind === 'sale' ? 1 : -1; return [when(r.at), r.no, r.kind, t.code, t.rate, m(s * t.taxable), m(s * t.tax)]; } },
    cancelled: { head: ['Date', 'Order', 'Table', 'Item', 'Quantity', 'Price', 'Reason', 'Cancelled by'], args: [from, to], sql: 'SELECT i.*, o.no, o.table_name FROM order_item i JOIN orders o ON o.uid=i.order_uid WHERE i.voided>=? AND i.voided<? ORDER BY i.voided', row: (r) => [when(r.voided), r.no, r.table_name, r.name, q(r.qty), m(r.price), r.reason, r.void_by] },
    expenses: { head: ['Date', 'Category', 'Amount', 'Note', 'Staff'], args: [from, to], sql: 'SELECT * FROM expense WHERE at>=? AND at<? ORDER BY at', row: (r) => [when(r.at), r.category, m(r.amount), r.note, r.staff_name] },
    customers: { head: ['Name', 'Phone', 'Email', 'Card', 'Tax PIN', 'Points', 'Owes', 'Credit limit'], args: [], sql: 'SELECT * FROM customer WHERE active=1 ORDER BY name', row: (r) => [r.name, r.phone, r.email, r.card, r.tax_pin, r.points, m(r.balance), m(r.credit_limit)] },
    plu: { head: ['Code', 'Product', 'Unit price', 'Tax label', 'Quantity sold', 'Collected', 'Left in stock'], args: [from, to],
      sql: `SELECT coalesce(json_extract(p.kra,'$.code'), p.sku) code, i.name, p.price, i.tax_code, ${net('i.qty')} qty, ${net('i.total')} total, p.stock FROM sale_item i JOIN sale s ON s.uid=i.sale_uid LEFT JOIN product p ON p.id=i.product_id WHERE s.at>=? AND s.at<? GROUP BY i.product_id ORDER BY 6 DESC`,
      row: (r) => [r.code, r.name, m(r.price), r.tax_code, q(r.qty), m(r.total), q(r.stock ?? 0)] },
  };
  const s = sheets[what] ?? fail('There is no such export.', 404);
  yield '\uFEFF' + s!.head.map(cell).join(',') + '\r\n';
  let out = '';
  for (const r of db.raw.prepare(s!.sql).iterate(...s!.args) as Iterable<Row>) { out += s!.row(r).map(cell).join(',') + '\r\n'; if (out.length > 65536) { yield out; out = ''; } }
  if (out) yield out;
}
