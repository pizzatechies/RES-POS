import type { Row } from './db.ts';
import { type App, type Staff, fail } from './app.ts';
import type { Auth } from './auth.ts';
import { getProduct, moveStock, readScaleLabel, scan, tellKra } from './products.ts';
import { choose, extras, takes, type Mod, type Use } from './menu.ts';
import { applySale, orderNo, type Bill } from './orders.ts';
import { openShift } from './shifts.ts';
import { watch } from './ojo.ts';
import { cashRound, priceCart, type Discount, type Totals } from '../shared/calc.ts';
import { serves, type OrderKind, type PayMethod } from '../shared/settings.ts';

export interface CartLine { productId: number; qty: number; price?: number; disc?: Discount | null; code?: string; mods?: string[]; note?: string }
export interface PayIn { method: string; amount: number; tendered?: number; ref?: string }
export interface CheckoutIn { uid: string; lines: CartLine[]; cartDisc?: Discount | null; customerId?: string | null; buyerPin?: string; payments: PayIn[]; total: number; approvals?: string[];
  tip?: { amount: number; method: string } | null;
  /** Paying an order: the lines come from the order, never from the browser. `items` pays for part of it. */
  order?: string; items?: { uid: string; qty: number }[];
  /** A counter sale with food in it gets an order number and goes to the kitchen. */
  dining?: { kind?: OrderKind; name?: string } }
export interface RefundIn { uid: string; saleUid: string; lines: { n: number; qty: number }[]; method: string; reason: string; kraReason?: string; restock?: boolean; approvals?: string[] }
/** A finished sale or refund with everything needed to record it on another computer. */
export interface SaleBundle { sale: Row; items: Row[]; payments: Row[] }

const isUid = (s: unknown) => typeof s === 'string' && /^[\w-]{8,64}$/.test(s);

export function getSale(app: App, uid: string): Row | null {
  const s = app.db.get('SELECT * FROM sale WHERE uid=? OR no=?', uid, uid);
  if (!s) return null;
  return {
    ...s, taxes: JSON.parse(s.taxes), sig: s.sig ? JSON.parse(s.sig) : null, dining: s.dining ? JSON.parse(s.dining) : null,
    items: app.db.all('SELECT * FROM sale_item WHERE sale_uid=? ORDER BY n', s.uid).map((i) => ({ ...i, mods: i.mods ? JSON.parse(i.mods) : null, uses: i.uses ? JSON.parse(i.uses) : null })), payments: app.db.all('SELECT * FROM payment WHERE sale_uid=? ORDER BY n', s.uid),
    customer: s.customer_id ? app.db.get('SELECT id,name,phone,card,points,balance FROM customer WHERE id=?', s.customer_id) ?? null : null,
    refunds: app.db.all('SELECT uid,no,at,total FROM sale WHERE ref_uid=? ORDER BY at', s.uid),
    original: s.ref_uid ? originalOf(app, s.ref_uid) : null,
  };
}
function originalOf(app: App, uid: string) {
  const o = app.db.get('SELECT uid,no,sig,invc_no FROM sale WHERE uid=?', uid);
  return o ? { uid: o.uid, no: o.no, invc_no: o.invc_no, sig: o.sig ? JSON.parse(o.sig) : null } : null;
}

/** A line ready to be sold: its product, its price with extras, and what the guest asked for. */
interface Ready { product: Row; name: string; price: number; qty: number; tax: string; mods: Mod[]; note?: string | null; item?: string }
/** Prices a cart from this computer's own records. The browser never decides a price. */
export function priceLines(app: App, input: Pick<CheckoutIn, 'lines' | 'cartDisc'>): { totals: Totals; ready: Ready[] } {
  if (!Array.isArray(input.lines) || !input.lines.length) fail('The sale is empty.');
  const ready: Ready[] = [];
  const lines = input.lines.map((l) => {
    const p = getProduct(app, l.productId);
    if (!p?.active) return fail('A product in this sale is no longer sold. Remove it to continue.', 409);
    if (!p.sold) fail(`${p.name} is not sold on its own.`);
    if (!Number.isSafeInteger(l.qty) || l.qty <= 0 || l.qty > 1e9) fail(`Check the quantity of ${p.name}.`);
    if (!p.weighed && l.qty % 1000 && !l.code) fail(`${p.name} is sold in whole units.`);
    if (l.price !== undefined && (!Number.isSafeInteger(l.price) || l.price < 0)) fail(`Check the price of ${p.name}.`);
    const mods = choose(app, p, l.mods), price = (l.price ?? p.now) + extras(mods);
    if (price < 0) fail(`Check the price of ${p.name}.`);
    let amount: number | undefined;
    if (l.code && readScaleLabel(l.code, app.settings.scale)) {
      const label = scan(app, l.code);
      if (label && label.product.id === p.id && label.qty === l.qty && l.price === undefined) amount = label.amount;
    }
    ready.push({ product: p, name: p.name, price, qty: l.qty, tax: p.tax, mods, note: l.note?.trim().slice(0, 200) || null });
    return { price, qty: l.qty, tax: p.tax, disc: l.disc, amount };
  });
  return { totals: priceCart(lines, { taxes: app.settings.taxes, inclusive: app.settings.taxInclusive, cartDisc: input.cartDisc }), ready };
}

const method = (app: App, id: string): PayMethod => app.settings.payments.find((m) => m.id === id && m.on) ?? fail('That payment type is turned off.');
export const pointsWorth = (app: App, points: number) => points * app.settings.points.value;

function receiptNo(app: App) {
  const d = app.device;
  return `${d.code}-${String(app.db.next('receipt')).padStart(6, '0')}`;
}

/** Everything checkout can refuse, checked before any money or stock changes. */
export function checkout(app: App, auth: Auth, input: CheckoutIn, staff: Staff, checkOnly = false, bill?: Bill): Row {
  if (!isUid(input.uid)) fail('This sale has no identity. Refresh the till.');
  const done = getSale(app, input.uid);
  if (done) return done; // The same sale sent twice (a double tap or a retry) is recorded once.
  const s = app.settings;
  auth.allow(staff, 'sell');
  const shift = openShift(app);
  if (s.till.requireShift && !shift) fail('Open the till before selling.', 409, { shift: true });
  let totals: Totals, ready: Ready[];
  if (bill) {
    // Discounts on an order were approved when they were given, and its prices are the ones the guest ordered at.
    totals = bill.totals;
    ready = bill.lines.map((l) => ({ ...l, product: getProduct(app, l.productId) ?? fail('A product on this order is not on this till yet. Try again in a moment.', 409) }));
  } else {
    ({ totals, ready } = priceLines(app, input));
    if (input.lines.some((l, i) => l.price !== undefined && l.price !== ready[i].product.now && !ready[i].product.open_price)) auth.allow(staff, 'price', input.approvals);
    if (input.cartDisc?.value || input.lines.some((l) => l.disc?.value)) auth.allow(staff, 'discount', input.approvals);
  }
  const took = ready.map((l) => takes(app, l.product, l.mods, l.qty));

  const goods = new Map<number, number>(), parts = new Map<number, number>(), add = (m: Map<number, number>, id: number, qty: number) => m.set(id, (m.get(id) ?? 0) + qty);
  ready.forEach((l, i) => { add(goods, l.product.id, l.qty); add(parts, l.product.id, l.qty); for (const u of took[i].uses) add(parts, u.id, u.qty); });
  // KRA does not allow a receipt for goods beyond recorded stock (TIS specification 6.29). Ingredients are not on the receipt.
  if (!s.till.allowNegativeStock || s.etims.on) for (const [id, qty] of s.till.allowNegativeStock ? goods : parts) {
    const p = getProduct(app, id);
    if (p?.track && qty > p.stock) fail(`Only ${Math.max(0, p.stock) / 1000} ${p.unit} of ${p.name} in stock.`.replace('  ', ' '), 409, { stock: p.id });
  }

  const customer = input.customerId ? app.db.get('SELECT * FROM customer WHERE id=? AND active=1', input.customerId) ?? fail('That customer no longer exists.', 409) : null;
  const buyerPin = (input.buyerPin || customer?.tax_pin || '').trim().toUpperCase();
  if (s.etims.on && buyerPin && !/^[A-Z]\d{9}[A-Z]$/.test(buyerPin)) fail('A KRA PIN is a letter, nine digits and a letter, like A123456789Z.');

  const pays = (input.payments ?? []).map((p) => ({ ...p, m: method(app, p.method) }));
  if (pays.some((p) => !Number.isSafeInteger(p.amount) || p.amount < 0)) fail('Check the payment amounts.');
  const notCash = pays.filter((p) => p.m.kind !== 'cash').reduce((a, p) => a + p.amount, 0);
  if (notCash > totals.total) fail('The payments come to more than the total.');
  const cashDue = pays.some((p) => p.m.kind === 'cash') ? cashRound(totals.total - notCash, s.cashRounding) : totals.total - notCash;
  const rounding = notCash + cashDue - totals.total;
  if (input.total !== totals.total) fail('A price changed while this sale was open. Check the new total.', 409, { totals });
  if (pays.reduce((a, p) => a + p.amount, 0) !== totals.total + rounding) fail('The payments do not add up to the total.');
  const tip = input.tip?.amount ? { amount: input.tip.amount, m: method(app, input.tip.method) } : null;
  if (tip && (!Number.isSafeInteger(tip.amount) || tip.amount < 0 || tip.amount > 1e12)) fail('Check the tip.');
  if (tip && (tip.m.kind === 'account' || tip.m.kind === 'points')) fail('A tip cannot be paid this way.');
  for (const p of pays) if (p.m.kind === 'cash' && p.tendered !== undefined && p.tendered < p.amount + (tip?.m.kind === 'cash' ? tip.amount : 0)) fail('The cash received is less than the amount due.');
  const spent = pays.filter((p) => p.m.kind === 'points').reduce((a, p) => a + p.amount, 0);
  let pointsUsed = 0;
  if (spent) {
    if (!customer) fail('Choose the customer whose points are being used.');
    if (!s.points.on || s.points.value <= 0) fail('Points are turned off.');
    pointsUsed = Math.ceil(spent / s.points.value);
    if (pointsUsed < s.points.minRedeem) fail(`Points can be used from ${s.points.minRedeem} upwards.`);
    if (pointsUsed > customer!.points) fail(`${customer!.name} has ${customer!.points} points.`, 409);
  }
  const owed = pays.filter((p) => p.m.kind === 'account').reduce((a, p) => a + p.amount, 0);
  if (owed) {
    if (!customer) fail('Choose the customer whose account is being used.');
    if (customer!.balance + owed > customer!.credit_limit) fail(`This is over the credit limit for ${customer!.name}.`, 409);
  }
  const earned = customer && s.points.on && s.points.earnPer > 0 ? Math.floor((totals.total - spent) / s.points.earnPer) : 0;

  if (checkOnly) return { pointsUsed, customer };
  const uid = input.uid;
  const items = ready.map((l, i) => ({
    sale_uid: uid, n: i + 1, product_id: l.product.id, name: l.name, unit: l.product.unit, price: l.price, qty: l.qty, gross: totals.lines[i].gross, discount: totals.lines[i].discount,
    tax_code: l.tax, tax: totals.lines[i].tax, total: totals.lines[i].total, cost: took[i].cost, mods: l.mods.length ? l.mods.map((m) => ({ name: m.name, price: m.price })) : null, note: l.note || null, uses: took[i].uses.length ? took[i].uses : null, order_item: l.item ?? null,
  }));
  const food = !bill && serves(s) && ready.some((l) => l.product.station);
  const payments = pays.filter((p) => p.amount > 0 || pays.length === 1).map((p, i) => ({ sale_uid: uid, n: i + 1, method: p.m.id, label: p.m.label, kind: p.m.kind, amount: p.amount, tendered: p.m.kind === 'cash' ? p.tendered ?? p.amount : null, ref: p.ref?.slice(0, 80) || null }));
  app.db.tx(() => {
    const dining = bill ? bill.order : food ? { uid, no: orderNo(app), kind: input.dining?.kind ?? 'counter', name: input.dining?.name?.trim().slice(0, 60) || null } : null;
    const sale: Row = {
      uid, no: receiptNo(app), kind: 'sale', at: app.now(), till: app.device.code, staff_id: staff.id, staff_name: staff.name, customer_id: customer?.id, customer_name: customer?.name, buyer_pin: buyerPin || null,
      subtotal: totals.subtotal, discount: totals.discount, tax: totals.tax, rounding, total: totals.total, cost: items.reduce((a, i) => a + i.cost, 0), taxes: totals.taxes,
      points: earned - pointsUsed, shift_uid: shift?.uid, synced: app.device.mode === 'till' ? 0 : 1, sig_state: s.etims.on ? 'pending' : 'none',
      order_uid: dining?.uid, dining, tip: tip?.amount ?? 0, tip_kind: tip?.m.kind, tip_label: tip?.m.label,
    };
    record(app, { sale, items, payments });
  });
  auth.spend(input.approvals);
  return getSale(app, uid)!;
}

/** Writes a sale or refund and everything it changes. Used by the till that made it and by the shop computer that receives it. */
export function record(app: App, b: SaleBundle): boolean {
  if (app.db.get('SELECT 1 FROM sale WHERE uid=?', b.sale.uid)) return false;
  app.db.insert('sale', b.sale);
  const sign = b.sale.kind === 'refund' ? -1 : 1, at = b.sale.at, ref = b.sale.no, used: { productId: number; qty: number }[] = [];
  for (const i of b.items) {
    app.db.insert('sale_item', i);
    if (b.sale.kind === 'refund') app.db.run('UPDATE sale_item SET r_qty=r_qty+?, r_total=r_total+?, r_tax=r_tax+?, r_gross=r_gross+? WHERE sale_uid=? AND n=?', i.qty, i.total, i.tax, i.gross, b.sale.ref_uid, i.n);
    if (sign > 0 || b.sale.restock !== 0) for (const u of read<Use[]>(i.uses) ?? []) { moveStock(app, u.id, -sign * u.qty, sign > 0 ? 'recipe' : 'return', { ref, at, staffName: b.sale.staff_name }); used.push({ productId: u.id, qty: -sign * u.qty }); }
    if (i.product_id && (sign > 0 || b.sale.restock !== 0) && app.db.get('SELECT 1 FROM product WHERE id=? AND track=1', i.product_id))
      moveStock(app, i.product_id, -sign * i.qty, sign > 0 ? 'sale' : 'return', { ref, at, staffName: b.sale.staff_name });
  }
  for (const p of b.payments) {
    app.db.insert('payment', p);
    if (p.kind === 'account' && b.sale.customer_id) moveAccount(app, b.sale.customer_id, sign * p.amount, b.sale.kind, { ref, at, staffName: b.sale.staff_name });
  }
  if (b.sale.points && b.sale.customer_id && app.settings.points.mode === 'builtin') movePoints(app, b.sale.customer_id, b.sale.points, b.sale.kind, ref, at);
  if (app.device.mode !== 'till') {
    if (used.length) tellKra(app, `U${b.sale.uid}`, sign > 0 ? '14' : '05', used, { name: b.sale.staff_name });
    if (b.sale.order_uid && sign > 0) applySale(app, b);
    watch(app, b.sale);
  }
  return true;
}
const read = <T>(v: unknown): T | null => (typeof v === 'string' ? JSON.parse(v) : (v as T) ?? null);
export function movePoints(app: App, customerId: string, points: number, kind: string, ref?: string, at = app.now()) {
  app.db.run('UPDATE customer SET points=points+?, rev=? WHERE id=?', points, app.db.rev(), customerId);
  app.db.insert('points_move', { at, customer_id: customerId, points, kind, ref });
}
export function moveAccount(app: App, customerId: string, amount: number, kind: string, x: { ref?: string; at?: number; method?: string; staffName?: string } = {}) {
  app.db.run('UPDATE customer SET balance=balance+?, rev=? WHERE id=?', amount, app.db.rev(), customerId);
  app.db.insert('account_move', { at: x.at ?? app.now(), customer_id: customerId, amount, kind, ref: x.ref, method: x.method, staff_name: x.staffName });
}

const part = (whole: number, done: number, qtyDone: number, qty: number, of: number) => (qtyDone + qty === of ? whole - done : Math.min(whole - done, Math.round((whole * qty) / of)));

export function refund(app: App, auth: Auth, input: RefundIn, staff: Staff): Row {
  if (!isUid(input.uid)) fail('This refund has no identity. Refresh the till.');
  const done = getSale(app, input.uid);
  if (done) return done;
  auth.allow(staff, 'refund', input.approvals);
  const shift = openShift(app);
  if (app.settings.till.requireShift && !shift) fail('Open the till before giving a refund.', 409, { shift: true });
  const sale = getSale(app, input.saleUid) ?? fail('That sale is not on this computer.', 404);
  if (sale!.kind !== 'sale') fail('A refund cannot be refunded.');
  if (!input.reason?.trim()) fail('Say why this is being refunded.');
  // A receipt signed by KRA's test server has nothing on the live one to correct.
  const live = sale!.sig_state !== 'none' && !(app.settings.etims.env === 'production' && sale!.sig?.qr.includes('etims-sbx'));
  if (live) {
    if (sale!.sig_state !== 'signed') fail('KRA has not signed this sale yet, so it cannot be refunded.', 409);
    // An original can be corrected by credit note only once (TIS specification 6.16).
    if (sale!.refunds.length) fail('KRA allows one credit note for each sale, and this sale already has one.', 409);
  }
  const m = method(app, input.method);
  if ((m.kind === 'account' || m.kind === 'points') && !sale!.customer_id) fail('This sale has no customer, so refund it another way.');
  const items: Row[] = [];
  for (const l of input.lines ?? []) {
    if (!l.qty) continue;
    const i = sale!.items.find((x: Row) => x.n === l.n) ?? fail('That item is not on the sale.');
    if (!Number.isSafeInteger(l.qty) || l.qty < 0 || l.qty > i.qty - i.r_qty) fail(`Only ${(i.qty - i.r_qty) / 1000} of ${i.name} can still be refunded.`);
    const take = (k: 'total' | 'tax' | 'gross') => part(i[k], i[`r_${k}`], i.r_qty, l.qty, i.qty);
    const total = take('total'), tax = take('tax'), gross = take('gross');
    items.push({ sale_uid: input.uid, n: i.n, product_id: i.product_id, name: i.name, unit: i.unit, price: i.price, qty: l.qty, gross, discount: gross - (app.settings.taxInclusive ? total : total - tax), tax_code: i.tax_code, tax, total, cost: Math.round((i.cost * l.qty) / i.qty), mods: i.mods, uses: i.uses?.map((u: Use) => ({ id: u.id, qty: Math.round((u.qty * l.qty) / i.qty) })) ?? null });
  }
  if (!items.length) fail('Choose what is being returned.');
  const sum = (k: string) => items.reduce((a, i) => a + i[k], 0);
  const taxes = new Map<string, Row>();
  for (const i of items) {
    const t = sale!.taxes.find((x: Row) => x.code === i.tax_code);
    const g = taxes.get(i.tax_code) ?? { code: i.tax_code, name: t?.name ?? i.tax_code, rate: t?.rate ?? 0, taxable: 0, tax: 0 };
    g.taxable += i.total - i.tax; g.tax += i.tax; taxes.set(i.tax_code, g);
  }
  const total = sum('total');
  const paid = m.kind === 'cash' ? cashRound(total, app.settings.cashRounding) : total;
  // Points earned on returned goods go back, and points used as the refund method are returned to the customer.
  const used = sale!.payments.filter((p: Row) => p.kind === 'points').reduce((a: number, p: Row) => a + Math.ceil(p.amount / Math.max(1, app.settings.points.value)), 0);
  const back = sale!.total ? Math.round(((sale!.points + used) * total) / sale!.total) : 0;
  const points = -back + (m.kind === 'points' ? Math.floor(total / Math.max(1, app.settings.points.value)) : 0);
  app.db.tx(() => record(app, {
    sale: {
      uid: input.uid, no: receiptNo(app), kind: 'refund', ref_uid: sale!.uid, at: app.now(), till: app.device.code, staff_id: staff.id, staff_name: staff.name, customer_id: sale!.customer_id, customer_name: sale!.customer_name,
      buyer_pin: sale!.buyer_pin, subtotal: sum('gross'), discount: sum('discount'), tax: sum('tax'), rounding: paid - total, total, cost: input.restock === false ? 0 : sum('cost'), taxes: [...taxes.values()], points,
      shift_uid: shift?.uid, restock: input.restock === false ? 0 : 1, reason: `${input.kraReason ?? '06'}|${input.reason.trim().slice(0, 200)}`, synced: app.device.mode === 'till' ? 0 : 1, sig_state: live ? 'pending' : 'none',
    },
    items, payments: [{ sale_uid: input.uid, n: 1, method: m.id, label: m.label, kind: m.kind, amount: paid, tendered: null, ref: null }],
  }));
  auth.spend(input.approvals);
  return getSale(app, input.uid)!;
}

export function listSales(app: App, q: { q?: string; from?: number; to?: number; before?: number; customer?: string }) {
  const where = ['1=1'], p: any[] = [];
  const text = q.q?.trim();
  if (text) { where.push('(no LIKE ? OR customer_name LIKE ? OR uid=? OR uid IN (SELECT sale_uid FROM payment WHERE ref=?))'); p.push(`%${text}%`, `${text}%`, text, text); }
  if (q.from) { where.push('at>=?'); p.push(q.from); }
  if (q.to) { where.push('at<?'); p.push(q.to); }
  if (q.before) { where.push('at<?'); p.push(q.before); }
  if (q.customer) { where.push('customer_id=?'); p.push(q.customer); }
  return app.db.all(`SELECT uid,no,kind,at,till,staff_name,customer_name,total,sig_state,sig_error,
    (SELECT group_concat(label, ', ') FROM payment WHERE sale_uid=uid) AS paid FROM sale WHERE ${where.join(' AND ')} ORDER BY at DESC LIMIT 50`, ...p);
}

export const listHeld = (app: App) => app.db.all('SELECT id,label,at,staff_name,cart FROM held ORDER BY at').map((h) => ({ ...h, cart: JSON.parse(h.cart) }));
export function hold(app: App, x: { id: string; label: string; cart: unknown }, staff: Staff) {
  if (!isUid(x.id)) fail('This sale has no identity. Refresh the till.');
  app.db.insert('held', { id: x.id, label: x.label?.trim().slice(0, 60) || 'Held sale', at: app.now(), staff_name: staff.name, cart: x.cart }, 'INSERT OR REPLACE');
  return listHeld(app);
}
