import { randomUUID } from 'node:crypto';
import type { Row } from './db.ts';
import { type App, type Staff, fail } from './app.ts';
import type { Auth } from './auth.ts';
import { getProduct, moveStock, tellKra } from './products.ts';
import { choose, extras, takes, type Mod } from './menu.ts';
import { printTicket } from './kitchen.ts';
import type { SaleBundle } from './sales.ts';
import { discountOf, lineGross, priceCart, type Discount, type Totals } from '../shared/calc.ts';
import { ORDER_KINDS, type Area, type OrderKind, type Table } from '../shared/settings.ts';
import { wordsFor } from '../shared/words.ts';

// Orders live on the shop computer. An item goes new, sent, ready, served; one cancelled after the kitchen got it is
// "stop" until a cook has seen that, then "void". `voided` tells the two apart from everything still wanted.

export interface OrderItemIn { uid: string; productId: number; qty: number; mods?: string[]; note?: string; price?: number }
export interface BillLine { item?: string; productId: number; name: string; price: number; qty: number; tax: string; mods: Mod[]; note?: string | null; disc?: Discount | null }
/** What is owed on an order, or on the part of it being paid. Made by the shop computer and trusted by a till. */
export interface Bill { order: Row; customerId: string | null; lines: BillLine[]; totals: Totals; all: boolean }

const isUid = (s: unknown) => typeof s === 'string' && /^[\w-]{8,64}$/.test(s);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) || null : null);
const wanted = (i: Row) => i.voided === null, left = (i: Row) => i.qty - i.paid;

/** Orders count from 1 each day, so the number a cook calls out stays short. */
export function orderNo(app: App) {
  const d = new Date(app.now()), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, last = app.db.meta('orderNo', { day: '', n: 0 }), n = last.day === day ? last.n + 1 : 1;
  app.db.setMeta('orderNo', { day, n });
  return app.device.mode === 'till' ? `${app.device.code.replace(/\D/g, '')}-${n}` : String(n);
}

// ---- The floor plan ----
export const plan = (app: App): Area[] => app.db.meta('floor', []);
const findTable = (app: App, id: unknown): Table => plan(app).flatMap((a) => a.tables).find((t) => t.id === id) ?? fail('That table is no longer on the floor plan.', 404);
const GRID = 1000;
export function savePlan(app: App, areas: Area[]) {
  const ids = new Set<string>(), between = (n: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(n)) || 0));
  const next = (Array.isArray(areas) ? areas : []).map((a) => ({
    id: String(a.id || randomUUID()), name: text(a.name, 40) ?? fail('Give every area a name.'),
    tables: (a.tables ?? []).map((t) => {
      const id = String(t.id || randomUUID()), w = between(t.w, 60, 500), h = between(t.h, 60, 500);
      if (ids.has(id)) fail('Two tables are the same table. Remove one of them.');
      ids.add(id);
      return { id, name: text(t.name, 20) ?? fail('Give every table a name or number.'), seats: between(t.seats, 1, 99), w, h, x: between(t.x, 0, GRID - w), y: between(t.y, 0, GRID - h), round: !!t.round };
    }),
  })) as Area[];
  const names = next.flatMap((a) => a.tables.map((t) => t.name.toLowerCase())), twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) fail(`Two tables are called ${twice}. Give each its own name.`);
  const busy = app.db.all("SELECT table_id,table_name FROM orders WHERE state='open' AND table_id IS NOT NULL").find((o) => !ids.has(o.table_id));
  if (busy) fail(`Table ${busy.table_name} has guests, so it cannot be removed yet.`, 409);
  app.db.setMeta('floor', next);
  return next;
}

// ---- Reading ----
const itemsOf = (app: App, uid: string) => app.db.all('SELECT * FROM order_item WHERE order_uid=? ORDER BY n', uid).map((i) => ({ ...i, mods: i.mods ? JSON.parse(i.mods) : [], disc: i.disc ? JSON.parse(i.disc) : null }) as Row);
const row = (app: App, uid: string) => { const o = app.db.get('SELECT * FROM orders WHERE uid=?', uid) ?? fail('That order no longer exists.', 404); return { ...o, disc: o!.disc ? JSON.parse(o!.disc) : null, paying: o!.paying ? JSON.parse(o!.paying) : null } as Row; };
const open = (app: App, uid: string) => { const o = row(app, uid); if (o.state !== 'open') fail('This order is already closed.', 409, { closed: true }); return o; };
const free = (app: App, o: Row) => { if (o.paying?.until > app.now()) fail(`${o.paying.till} is taking payment for this order now.`, 409); return o; };
const count = (items: Row[], state: string) => items.filter((i) => i.state === state).length;

export function getOrder(app: App, uid: string): Row {
  const o = row(app, uid), items = itemsOf(app, o.uid);
  return {
    ...o, items, bill: o.state === 'open' && items.some((i) => wanted(i) && left(i) > 0) ? billFor(app, o.uid) : null, sales: app.db.all("SELECT uid,no,total,at,tip FROM sale WHERE order_uid=? AND kind='sale' ORDER BY at", o.uid),
    customer: o.customer_id ? app.db.get('SELECT id,name,phone,card,points,balance,credit_limit,tax_pin FROM customer WHERE id=?', o.customer_id) ?? null : null, busy: o.paying && o.paying.until > app.now() ? o.paying : null,
  };
}
/** The whole room at a glance: the plan, every open order, and paid food that still has to be handed over. */
export function floor(app: App) {
  const orders = app.db.all("SELECT uid FROM orders WHERE state='open' UNION ALL SELECT uid FROM orders WHERE state='paid' AND handed IS NULL").map(({ uid }) => {
    const { items, bill, customer, sales, ...o } = getOrder(app, uid), live = items.filter(wanted);
    return { ...o, fresh: count(live, 'new'), cooking: count(live, 'sent'), ready: count(live, 'ready'), items: live.length, total: bill?.totals.total ?? 0, paid: sales.length, last: Math.max(o.opened, ...live.map((i: Row) => i.sent ?? 0)) };
  });
  return { areas: plan(app), orders: orders.sort((a: Row, b: Row) => a.opened - b.opened) };
}

// ---- Taking an order ----
export function openOrder(app: App, x: { uid: string; kind: OrderKind; tableId?: string; guests?: number; name?: string; phone?: string; address?: string; note?: string; customerId?: string | null }, staff: Staff): Row {
  if (!isUid(x.uid)) fail('This order has no identity. Refresh the page.');
  if (app.db.get('SELECT 1 FROM orders WHERE uid=?', x.uid)) return getOrder(app, x.uid);
  if (!(x.kind in ORDER_KINDS) || x.kind === 'counter') fail('Choose what kind of order this is.');
  const table = x.kind === 'table' ? findTable(app, x.tableId) : null;
  // Two waiters opening the same table meet on the same order.
  const taken = table && app.db.get("SELECT uid FROM orders WHERE table_id=? AND state='open'", table.id);
  if (taken) return getOrder(app, taken.uid);
  const customer = x.customerId ? app.db.get('SELECT id,name,phone FROM customer WHERE id=? AND active=1', x.customerId) : null;
  if (x.kind === 'delivery' && !text(x.address, 300)) fail('Enter where this order is going.');
  app.db.tx(() => app.db.insert('orders', {
    uid: x.uid, no: orderNo(app), kind: x.kind, table_id: table?.id, table_name: table?.name, guests: guests(x.guests), customer_id: customer?.id, name: text(x.name, 60) ?? customer?.name, phone: text(x.phone, 30) ?? customer?.phone,
    address: text(x.address, 300), note: text(x.note, 200), opened: app.now(), staff_id: staff.id, staff_name: staff.name,
  }));
  return getOrder(app, x.uid);
}
const guests = (n: unknown) => (n === undefined || n === null || n === 0 ? null : Number.isSafeInteger(n) && (n as number) > 0 && (n as number) < 1000 ? (n as number) : fail('Check the number of guests.'));
const checkQty = (p: Row, qty: number) => { if (!Number.isSafeInteger(qty) || qty <= 0 || qty > 1e9 || (!p.weighed && qty % 1000)) fail(`Check the quantity of ${p.name}.`); return qty; };

export function addItems(app: App, uid: string, items: OrderItemIn[], staff: Staff, sendNow = false): Row {
  app.db.tx(() => {
    if (items.every((i) => app.db.get('SELECT 1 FROM order_item WHERE uid=?', i.uid))) { if (sendNow) sendItems(app, uid); return; } // A retry after a lost reply.
    open(app, uid);
    let n = app.db.get('SELECT coalesce(max(n),0) n FROM order_item WHERE order_uid=?', uid)!.n;
    for (const x of items) {
      if (!isUid(x.uid)) fail('This order has no identity. Refresh the page.');
      if (app.db.get('SELECT 1 FROM order_item WHERE uid=?', x.uid)) continue;
      const p = getProduct(app, x.productId) ?? fail('A product in this order is no longer sold.', 409);
      if (!p!.active || !p!.sold) fail(`${p!.name} is no longer sold.`, 409);
      if (x.price !== undefined && (!p!.open_price || !Number.isSafeInteger(x.price) || x.price < 0)) fail(`Check the price of ${p!.name}.`);
      const mods = choose(app, p!, x.mods), price = (x.price ?? p!.now) + extras(mods);
      if (price < 0) fail(`Check the price of ${p!.name}.`);
      app.db.insert('order_item', { uid: x.uid, order_uid: uid, n: ++n, product_id: p!.id, name: p!.name, unit: p!.unit, price, qty: checkQty(p!, x.qty), tax: p!.tax, mods: mods.length ? mods : null, note: text(x.note, 200), station: p!.station, added: app.now(), staff_name: staff.name });
    }
    app.db.run('UPDATE orders SET billed=NULL WHERE uid=?', uid); // A bill printed before this is out of date.
    if (sendNow) sendItems(app, uid);
  });
  return getOrder(app, uid);
}
const onPaper = (app: App, station: string | null) => app.settings.kitchen.stations.some((s) => s.id === station && s.paper && s.printer.kind !== 'none');
/** Whether the kitchen may still be busy with it. A station that works from paper never says when it is done, so give it an hour. */
const making = (app: App) => (i: Row) => i.state === 'sent' || (i.state === 'served' && i.sent > app.now() - 3600_000 && onPaper(app, i.station));
/** Gives what is new to the kitchen. Things nobody has to make, like a bottle of water, count as served, and so does food made from paper alone. */
export function sendItems(app: App, uid: string, only?: string[]): Row {
  app.db.tx(() => {
    const o = row(app, uid), stations = app.settings.kitchen.stations, now = app.now(), ticket = randomUUID(), fresh = itemsOf(app, uid).filter((i) => i.state === 'new' && (!only || only.includes(i.uid)));
    if (o.state !== 'open' && o.state !== 'paid') fail('This order is already closed.', 409, { closed: true });
    const cook = fresh.filter((i) => stations.some((s) => s.id === i.station));
    for (const i of fresh) app.db.update('order_item', i.uid, cook.includes(i) && !onPaper(app, i.station) ? { state: 'sent', sent: now, ticket } : { state: 'served', sent: now, served: now }, 'uid');
    printTicket(app, o, cook, 'new', ticket);
  });
  return getOrder(app, uid);
}

// ---- Changing an order ----
export function editItem(app: App, auth: Auth, uid: string, item: string, x: { qty?: number; note?: string; mods?: string[]; disc?: Discount | null; approvals?: string[] }, staff: Staff): Row {
  app.db.tx(() => {
    free(app, open(app, uid));
    const i = itemsOf(app, uid).find((r) => r.uid === item && wanted(r)) ?? fail('That item is no longer on the order.', 404), set: Row = {};
    if (x.disc !== undefined) {
      if (i!.paid) fail('Part of this item is already paid.', 409);
      if (x.disc && (!(x.disc.value > 0) || !['pct', 'amt'].includes(x.disc.kind))) fail('Check the discount.');
      auth.allow(staff, 'discount', x.approvals);
      set.disc = x.disc;
    }
    if (x.qty !== undefined || x.note !== undefined || x.mods !== undefined) {
      if (i!.state !== 'new') fail('The kitchen already has this item. Cancel it and add a new one.', 409);
      const p = getProduct(app, i!.product_id)!;
      if (x.qty !== undefined) set.qty = checkQty(p, x.qty);
      if (x.note !== undefined) set.note = text(x.note, 200);
      if (x.mods !== undefined) { const mods = choose(app, p, x.mods); set.mods = mods.length ? mods : null; set.price = i!.price - extras(i!.mods) + extras(mods); }
    }
    app.db.update('order_item', item, set, 'uid');
    app.db.run('UPDATE orders SET billed=NULL WHERE uid=?', uid);
  });
  auth.spend(x.approvals);
  return getOrder(app, uid);
}
/** Takes an item off. Once the kitchen has it, that needs permission and a reason, and the kitchen is told. */
export function voidItem(app: App, auth: Auth, uid: string, x: { uid: string; item: string; qty?: number; reason?: string; made?: boolean; approvals?: string[] }, staff: Staff): Row {
  if (!isUid(x.uid)) fail('This order has no identity. Refresh the page.');
  if (app.db.get('SELECT 1 FROM order_item WHERE uid=? AND voided IS NOT NULL', x.uid)) return getOrder(app, uid);
  app.db.tx(() => {
    const o = free(app, open(app, uid)), i = itemsOf(app, uid).find((r) => r.uid === x.item && wanted(r)) ?? fail('That item is no longer on the order.', 404), n = x.qty ?? left(i!);
    if (!Number.isSafeInteger(n) || n <= 0 || n > left(i!)) fail(`Only ${left(i!) / 1000} of ${i!.name} can be cancelled.`);
    if (i!.state === 'new') { if (n === i!.qty) app.db.run('DELETE FROM order_item WHERE uid=?', i!.uid); else app.db.update('order_item', i!.uid, { qty: i!.qty - n }, 'uid'); return; }
    const by = auth.allow(staff, 'void', x.approvals);
    if (!x.reason?.trim()) fail('Say why this is being cancelled.');
    drop(app, o, i!, n, x.uid, { reason: x.reason!, by: by ? `${staff.name}, ${by}` : staff.name, made: x.made });
    finish(app, uid);
  });
  auth.spend(x.approvals);
  return getOrder(app, uid);
}
function drop(app: App, o: Row, i: Row, n: number, uid: string, x: { reason: string; by: string; made?: boolean }) {
  const now = app.now(), gone = { state: i.state === 'sent' ? 'stop' : 'void', voided: now, reason: x.reason.trim().slice(0, 200), void_by: x.by };
  const { order_uid, product_id, name, unit, price, tax, mods, note, station, ticket, added, sent, ready, served, staff_name } = i;
  app.db.update('order_item', i.uid, { qty: i.qty - n }, 'uid');
  // The cancelled part becomes its own line, so the order shows what was cancelled, by whom and why.
  app.db.insert('order_item', { uid, order_uid, n: i.n, product_id, name, unit, price, qty: n, tax, mods, note, station, ticket, added, sent, ready, served, staff_name, ...gone });
  if (i.qty === n) app.db.run('DELETE FROM order_item WHERE uid=?', i.uid);
  if (making(app)(i)) printTicket(app, o, [{ ...i, qty: n }], 'stop', uid);
  if (!x.made) return;
  // Food that was made and thrown away has still used up its ingredients.
  const p = getProduct(app, product_id)!, used = [...takes(app, p, mods, n).uses.map((u) => ({ productId: u.id, qty: -u.qty })), ...(p.track ? [{ productId: p.id, qty: -n }] : [])];
  for (const u of used) moveStock(app, u.productId, u.qty, 'damage', { note: `${name}: ${gone.reason}`, staffName: x.by });
  if (used.length) tellKra(app, `V${uid}`, '15', used, { name: x.by });
}
export function served(app: App, uid: string, only?: string[]): Row {
  app.db.tx(() => {
    const now = app.now();
    for (const i of itemsOf(app, uid)) if (wanted(i) && (only ? only.includes(i.uid) && ['sent', 'ready'].includes(i.state) : i.state === 'ready')) app.db.update('order_item', i.uid, { state: 'served', ready: i.ready ?? now, served: now }, 'uid');
    finish(app, uid);
  });
  return getOrder(app, uid);
}
export function editOrder(app: App, auth: Auth, uid: string, x: Row, staff: Staff): Row {
  const o = open(app, uid), set: Row = {};
  if ('guests' in x) set.guests = guests(x.guests);
  for (const [k, max] of [['name', 60], ['phone', 30], ['address', 300], ['note', 200]] as const) if (k in x) set[k] = text(x[k], max);
  if ('customerId' in x) { const c = x.customerId && app.db.get('SELECT id,name,phone FROM customer WHERE id=? AND active=1', x.customerId); set.customer_id = c?.id ?? null; if (c) { set.name = o.name ?? c.name; set.phone = o.phone ?? c.phone; } }
  if ('disc' in x || 'service' in x) free(app, o), auth.allow(staff, 'discount', x.approvals);
  if ('disc' in x) { if (x.disc && (!(x.disc.value > 0) || !['pct', 'amt'].includes(x.disc.kind))) fail('Check the discount.'); set.disc = x.disc ?? null; set.billed = null; }
  if ('service' in x) { set.service = x.service === null ? null : x.service ? 1 : 0; set.billed = null; }
  app.db.update('orders', uid, set, 'uid');
  auth.spend(x.approvals);
  return getOrder(app, uid);
}
export function moveOrder(app: App, uid: string, tableId: string): Row {
  app.db.tx(() => {
    const o = open(app, uid), table = findTable(app, tableId), other = app.db.get("SELECT uid,table_name FROM orders WHERE table_id=? AND state='open'", table.id);
    if (other?.uid === uid) return;
    if (other) fail(`Table ${table.name} has guests already.`, 409, { order: other.uid });
    const was = title(app, o);
    app.db.update('orders', uid, { kind: 'table', table_id: table.id, table_name: table.name }, 'uid');
    printTicket(app, row(app, uid), itemsOf(app, uid).filter(making(app)), 'move', randomUUID(), was);
  });
  return getOrder(app, uid);
}
/** Puts everything on one table's order onto another's. */
export function mergeOrder(app: App, uid: string, into: string): Row {
  app.db.tx(() => {
    const o = open(app, uid), to = open(app, into), was = title(app, o), items = itemsOf(app, uid);
    if (uid === into) fail('Choose another order.');
    free(app, o); free(app, to);
    if (o.cut_paid || o.service_paid || items.some((i) => i.paid)) fail('Part of this order is paid. Finish paying it instead.', 409);
    if (o.disc) fail('Remove the discount on this order first, then put the orders together.', 409);
    const n = app.db.get('SELECT coalesce(max(n),0) n FROM order_item WHERE order_uid=?', into)!.n;
    app.db.run('UPDATE order_item SET order_uid=?, n=n+? WHERE order_uid=?', into, n, uid);
    app.db.update('orders', into, { guests: (o.guests ?? 0) + (to.guests ?? 0) || null, billed: null, customer_id: to.customer_id ?? o.customer_id }, 'uid');
    app.db.update('orders', uid, { state: 'merged', closed: app.now(), handed: app.now(), reason: `Joined order ${to.no}` }, 'uid');
    printTicket(app, to, items.filter(making(app)), 'move', randomUUID(), was);
  });
  return getOrder(app, into);
}
export function cancelOrder(app: App, auth: Auth, uid: string, x: { reason?: string; made?: boolean; approvals?: string[] }, staff: Staff): Row {
  app.db.tx(() => {
    const o = open(app, uid), items = itemsOf(app, uid).filter(wanted), started = items.filter((i) => i.state !== 'new');
    free(app, o);
    if (items.some((i) => i.paid)) fail('Part of this order is paid, so it cannot be cancelled. Refund the receipt first, or cancel what is left item by item.', 409);
    if (started.length) {
      const by = auth.allow(staff, 'void', x.approvals);
      if (!x.reason?.trim()) fail('Say why this is being cancelled.');
      for (const i of started) drop(app, o, i, i.qty, randomUUID(), { reason: x.reason!, by: by ? `${staff.name}, ${by}` : staff.name, made: x.made });
    }
    app.db.run("DELETE FROM order_item WHERE order_uid=? AND state='new'", uid);
    app.db.update('orders', uid, { state: 'cancelled', closed: app.now(), handed: app.now(), reason: text(x.reason, 200) }, 'uid');
  });
  auth.spend(x.approvals);
  return getOrder(app, uid);
}
/** The guest or the rider has the food. A delivery paid at the door stays open until the money is in. */
export function handOver(app: App, uid: string): Row {
  app.db.tx(() => {
    const now = app.now();
    app.db.run("UPDATE order_item SET state='served', ready=coalesce(ready,?), served=? WHERE order_uid=? AND state IN ('sent','ready')", now, now, uid);
    app.db.update('orders', uid, { handed: now }, 'uid');
  });
  return getOrder(app, uid);
}

/** Clears paid orders nobody marked as handed over, and cancelled slips nobody tapped, so old ones never bury today's. No cooking time is recorded for them. */
export function sweep(app: App) {
  app.db.tx(() => {
    const now = app.now(), old = now - 12 * 3600_000;
    for (const { uid } of app.db.all("SELECT uid FROM orders WHERE state='paid' AND handed IS NULL AND closed<?", old)) {
      app.db.run("UPDATE order_item SET state='served', served=? WHERE order_uid=? AND state IN ('sent','ready')", now, uid);
      app.db.update('orders', uid, { handed: now }, 'uid');
    }
    app.db.run("UPDATE order_item SET state='void' WHERE state='stop' AND voided<?", old);
  });
}

// ---- Paying ----
export const title = (app: App, o: Row) => { const t = wordsFor(app.settings); return o.kind === 'table' ? `${t('Table')} ${o.table_name}` : `${t(ORDER_KINDS[o.kind as OrderKind])} ${o.no}`; };
const about = (o: Row, x: Row) => ({ uid: o.uid, no: o.no, kind: o.kind, table: o.table_name, guests: o.guests, waiter: o.staff_name, name: o.name, phone: o.phone, address: o.address, ...x });

/**
 * What is owed. Without `pick` that is everything unpaid. With it, only those items: their share of the discount and the
 * service charge is worked out so that the parts always add up to the whole, whatever order they are paid in.
 */
export function billFor(app: App, uid: string, pick?: { uid: string; qty: number }[]): Bill {
  const o = open(app, uid), s = app.settings, all = itemsOf(app, uid).filter(wanted), due = all.filter((i) => left(i) > 0);
  const chosen = pick ? pick.map((p) => ({ i: due.find((i) => i.uid === p.uid) ?? fail('One of those items is already paid or cancelled.', 409), qty: p.qty })) : due.map((i) => ({ i, qty: left(i) }));
  if (!chosen.length) fail('There is nothing to pay on this order.', 409);
  if (new Set(chosen.map((c) => c.i!.uid)).size !== chosen.length) fail('Check the items being paid.');
  for (const { i, qty } of chosen) {
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > left(i!)) fail(`Only ${left(i!) / 1000} of ${i!.name} is still to be paid.`, 409);
    if (qty !== left(i!) && (qty % 1000 || i!.disc)) fail(`${i!.name} can only be paid all together.`);
  }
  const net = (i: Row, qty: number) => { const gross = lineGross(i.price, qty); return gross - discountOf(i.disc, gross); }, add = (n: number[]) => n.reduce((a, b) => a + b, 0);
  const whole = add(all.map((i) => net(i, i.qty))), owing = add(due.map((i) => net(i, left(i)))), part = add(chosen.map((c) => net(c.i!, c.qty)));
  const rest = chosen.length === due.length && chosen.every((c) => c.qty === left(c.i!)), of = (amount: number, a: number, b: number) => (rest ? amount : b ? Math.min(amount, Math.round((amount * a) / b)) : 0);
  const discount = discountOf(o.disc, whole), cutLeft = Math.min(owing, Math.max(0, discount - o.cut_paid)), cut = of(cutLeft, part, owing);
  const charged = o.service === null ? s.service.on && s.service.kinds.includes(o.kind) : !!o.service && s.service.productId > 0;
  const chargeLeft = charged ? Math.max(0, Math.round(((whole - discount) * s.service.rate) / 100) - o.service_paid) : 0, service = of(chargeLeft, part - cut, owing - cutLeft);
  const lines: BillLine[] = chosen.map(({ i, qty }) => ({ item: i!.uid, productId: i!.product_id, name: i!.name, price: i!.price, qty, tax: i!.tax, mods: i!.mods, note: i!.note, disc: i!.disc }));
  const totals = priceCart(lines, { taxes: s.taxes, inclusive: s.taxInclusive, cartDisc: { kind: 'amt', value: cut }, service: { amount: service, tax: s.service.tax } });
  if (service) lines.push({ productId: s.service.productId, name: `${wordsFor(s)('Service charge')} ${s.service.rate}%`, price: service, qty: 1000, tax: s.service.tax, mods: [] });
  return { order: about(o, { cut, service }), customerId: o.customer_id, lines, totals, all: rest };
}
/** Keeps an order for the till that is taking the money, so two tills never charge the same guests. It lets go by itself if that till fails. */
export function claim(app: App, x: { order: string; items?: { uid: string; qty: number }[]; sale: string; till: string }): Bill {
  return app.db.tx(() => {
    const o = open(app, x.order), p = o.paying;
    if (p && p.sale !== x.sale && p.until > app.now()) fail(`${p.till} is taking payment for this order now.`, 409);
    const bill = billFor(app, x.order, x.items);
    app.db.update('orders', x.order, { paying: { sale: x.sale, till: x.till, until: app.now() + 600_000 } }, 'uid');
    return bill;
  });
}
export function release(app: App, order: string, sale: string) { const o = app.db.get('SELECT paying FROM orders WHERE uid=?', order); if (o?.paying && JSON.parse(o.paying).sale === sale) app.db.update('orders', order, { paying: null }, 'uid'); }
export const billPaper = (app: App, uid: string, items?: { uid: string; qty: number }[]) => ({ order: row(app, uid), bill: billFor(app, uid, items) });
export function billed(app: App, uid: string) { open(app, uid); app.db.update('orders', uid, { billed: app.now() }, 'uid'); }

const LATE = 30 * 60_000;
/** A finished sale reached this computer: mark what it paid for, and give the kitchen anything it has not seen. */
export function applySale(app: App, b: SaleBundle) {
  const parse = (v: any) => (typeof v === 'string' ? JSON.parse(v) : v), info = parse(b.sale.dining) ?? {}, uid = b.sale.order_uid as string;
  if (!app.db.get('SELECT 1 FROM orders WHERE uid=?', uid)) {
    if (b.items.some((i) => i.order_item)) return; // An order this computer lost when it went back to a backup. The sale itself is safe.
    app.db.insert('orders', { uid, no: info.no, kind: info.kind ?? 'counter', name: info.name, opened: b.sale.at, closed: b.sale.at, state: 'paid', staff_id: b.sale.staff_id, staff_name: b.sale.staff_name });
    for (const i of b.items) app.db.insert('order_item', { uid: `${uid}-${i.n}`, order_uid: uid, n: i.n, product_id: i.product_id, name: i.name, unit: i.unit, price: i.price, qty: i.qty, paid: i.qty, tax: i.tax_code, mods: i.mods, note: i.note, station: app.db.get('SELECT station FROM product WHERE id=?', i.product_id)?.station, added: b.sale.at, staff_name: b.sale.staff_name });
    if (app.now() - b.sale.at > LATE) app.db.run("UPDATE order_item SET state='served', served=? WHERE order_uid=?", app.now(), uid); // Sold while the shop computer was off. That food was served long ago.
    else sendItems(app, uid);
    return finish(app, uid);
  }
  const touched = new Set([uid]);
  for (const i of b.items) if (i.order_item) {
    app.db.run('UPDATE order_item SET paid=min(qty, paid+?) WHERE uid=?', i.qty, i.order_item);
    const at = app.db.get('SELECT order_uid FROM order_item WHERE uid=?', i.order_item); if (at) touched.add(at.order_uid);
  }
  app.db.run('UPDATE orders SET cut_paid=cut_paid+?, service_paid=service_paid+?, paying=NULL WHERE uid=?', info.cut ?? 0, info.service ?? 0, uid);
  for (const o of touched) if (['open', 'paid'].includes(row(app, o).state)) { sendItems(app, o); finish(app, o); }
}
/** Closes an order once nothing on it is owed, and clears it away once the food is out too. */
function finish(app: App, uid: string) {
  const o = row(app, uid), items = itemsOf(app, uid).filter(wanted), now = app.now();
  if (o.state === 'open' && items.every((i) => left(i) <= 0) && app.db.get("SELECT 1 FROM sale WHERE order_uid=? AND kind='sale'", uid)) { app.db.update('orders', uid, { state: 'paid', closed: now }, 'uid'); o.state = 'paid'; }
  if (o.state === 'paid' && !o.handed && o.kind !== 'delivery' && !items.some((i) => ['new', 'sent', 'ready'].includes(i.state))) app.db.update('orders', uid, { handed: now }, 'uid');
}
