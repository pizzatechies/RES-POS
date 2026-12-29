import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { hostname, networkInterfaces } from 'node:os';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import type { Row } from './db.ts';
import { ApiError, fail, type Staff } from './app.ts';
import { hashPin } from './auth.ts';
import type { Service } from './service.ts';
import * as P from './products.ts';
import * as S from './sales.ts';
import * as C from './customers.ts';
import * as H from './shifts.ts';
import * as R from './reports.ts';
import * as M from './menu.ts';
import * as O from './orders.ts';
import * as K from './kitchen.ts';
import { backupNow, listBackups, restore } from './backup.ts';
import { canPrintDirect, escpos, kickDrawer, send } from './printer.ts';
import { restaurantStart, setup } from './setup.ts';
import { waitingJobs } from './jobs.ts';
import { buildReceipt } from '../shared/receipt.ts';
import { buildBill } from '../shared/ticket.ts';
import { permsOf, serves, type Perm, type Settings } from '../shared/settings.ts';
import { wordsFor } from '../shared/words.ts';

interface Ctx { p: Record<string, string>; q: URLSearchParams; body: any; staff: Staff; till: Row | null; req: IncomingMessage; res: ServerResponse; token?: string }
interface Route { method: string; re: RegExp; keys: string[]; perm?: Perm | Perm[]; open?: boolean; shop?: boolean; fallback?: boolean; till?: boolean; raw?: boolean; run: (c: Ctx) => any }
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

export function routes(v: Service): Route[] {
  const { app, auth, etims, shop, till } = v, list: Route[] = [];
  /** shop: only the shop computer can answer, so a till passes it on. fallback: a till answers from its own copy if it must. */
  const on = (at: string, x: Partial<Route>, run: Route['run']) => {
    const [method, path] = at.split(' '), keys: string[] = [];
    list.push({ method, re: new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)'))}$`), keys, run, ...x });
  };
  const range = (c: Ctx) => [Number(c.q.get('from')) || 0, Number(c.q.get('to')) || app.now()] as const;
  const num = (s: string | null) => (s ? Number(s) || undefined : undefined);

  on('GET /api/boot', { open: true }, (c) => ({
    mode: app.device.mode, settings: app.settings, device: { name: app.device.name, code: app.device.code, shopUrl: app.device.shopUrl, share: app.device.share, direct: canPrintDirect(app), printer: app.device.printer },
    staff: app.db.all('SELECT id,name,role FROM staff WHERE active=1 ORDER BY name'), me: auth.who(c.token), version: VERSION, products: P.productCount(app),
  }));
  on('POST /api/setup', { open: true }, (c) => { local(c.req); return setup(v, c.body); });
  on('POST /api/join', { open: true }, async (c) => { local(c.req); if (app.device.mode !== 'new') fail('This computer is already set up.', 409); await till.join(c.body.url, c.body.code, c.body.name); return { ok: true }; });
  on('POST /api/login', { open: true }, (c) => { const r = auth.login(Number(c.body.id), String(c.body.pin)); c.res.setHeader('Set-Cookie', `pos=${r.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=57600`); return r.staff; });
  on('POST /api/logout', { open: true }, (c) => { auth.logout(c.token); return {}; });
  on('GET /api/status', { open: true }, (c) => status(v, c.staff));
  on('POST /api/approve', {}, (c) => auth.approve(String(c.body.pin), Number(c.body.id), c.body.perm));

  // Selling: always answered by this computer, so a till keeps working alone.
  on('GET /api/scan/:code', { perm: ['sell', 'orders'] }, (c) => { const r = P.scan(app, c.p.code); return r && (r.product.sold || c.q.has('all')) ? r : fail('No product has this code.', 404); });
  on('GET /api/products', {}, (c) => P.searchProducts(app, { q: c.q.get('q') ?? '', cat: num(c.q.get('cat')), after: num(c.q.get('after')), low: c.q.has('low'), off: c.q.has('off'), menu: c.q.has('menu'), limit: num(c.q.get('limit')) }));
  on('GET /api/categories', {}, () => P.categories(app));
  on('GET /api/choices', {}, () => M.listChoices(app));
  on('POST /api/checkout', { perm: 'sell' }, (c) => v.sell(c.body, c.staff));
  on('POST /api/refund', {}, (c) => v.giveBack(c.body, c.staff));
  on('GET /api/held', { perm: 'sell' }, () => S.listHeld(app));
  on('POST /api/held', { perm: 'sell' }, (c) => S.hold(app, c.body, c.staff));
  on('DELETE /api/held/:id', { perm: 'sell' }, (c) => { app.db.run('DELETE FROM held WHERE id=?', c.p.id); return S.listHeld(app); });
  on('GET /api/shift', {}, () => { const s = H.openShift(app); return s ? H.reportFor(app, { shift: s.uid }) : null; });
  on('POST /api/shift/open', { perm: 'cash' }, (c) => H.startShift(app, c.body.float, c.staff));
  on('POST /api/shift/cash', { perm: 'cash' }, (c) => { H.moveCash(app, c.body.amount, c.body.reason, c.staff); return {}; });
  on('POST /api/shift/close', { perm: 'cash' }, (c) => H.closeShift(app, c.body.counted));
  on('POST /api/drawer', {}, async (c) => { auth.allow(c.staff, 'drawer', c.body.approvals); if (!canPrintDirect(app)) fail('The cash drawer opens through a network or cable receipt printer. Set one up in Settings, Printer.'); await kickDrawer(app); auth.spend(c.body.approvals); return {}; });
  on('POST /api/print', {}, async (c) => {
    const s = S.getSale(app, c.body.uid) ?? fail('That receipt is not on this computer.', 404), t = wordsFor(app.settings);
    if (s!.sig_state !== 'none' && s!.sig_state !== 'signed' && app.settings.etims.offline === 'stop') fail('KRA has not signed this receipt yet, so it cannot be printed.', 409);
    const copy = s!.copies > 0;
    if (canPrintDirect(app)) await send(app.device.printer, escpos(buildReceipt(s!, app.settings, t, copy), app.settings.receipt.width, { cut: app.device.printer.cut, drawer: !copy && app.device.printer.drawer && s!.payments.some((p: Row) => p.kind === 'cash') }));
    app.db.run('UPDATE sale SET copies=copies+1 WHERE uid=?', s!.uid);
    return { copy, printed: canPrintDirect(app) };
  });
  on('PUT /api/device', { perm: 'settings' }, async (c) => {
    const { name, printer, share } = c.body;
    app.saveDevice({ ...(name ? { name: String(name).slice(0, 40) } : {}), ...(printer ? { printer } : {}), ...(share !== undefined && app.device.mode === 'shop' ? { share: !!share } : {}) });
    if (share !== undefined) setTimeout(() => v.app.status.relisten?.(), 100);
    return app.device.printer;
  });
  on('POST /api/print/test', { perm: 'settings' }, async () => { await send(app.device.printer, escpos([{ k: 'text', v: app.settings.shop.name, align: 'center', bold: true, size: 'big' }, { k: 'text', v: 'Printer test', align: 'center' }], app.settings.receipt.width, app.device.printer)); return {}; });

  on('GET /api/sales', { fallback: true }, (c) => S.listSales(app, { q: c.q.get('q') ?? '', from: num(c.q.get('from')), to: num(c.q.get('to')), before: num(c.q.get('before')), customer: c.q.get('customer') ?? undefined }));
  on('GET /api/sales/:uid', { fallback: true }, (c) => S.getSale(app, c.p.uid) ?? fail('There is no sale with that number.', 404));
  on('GET /api/receipt/:uid', {}, (c) => S.getSale(app, c.p.uid) ?? (till.active ? till.call('GET', `/api/sales/${c.p.uid}`, undefined, { staffId: c.staff.id }) : fail('There is no sale with that number.', 404)));
  on('GET /api/customers', { fallback: true }, (c) => C.searchCustomers(app, c.q.get('q') ?? '', c.q.has('owing')));
  on('GET /api/member/:card', { fallback: true }, async (c) => (await v.loyalty.find(c.p.card)) ?? fail('No customer has that card or phone number.', 404));

  // Printed by the device the guest is standing at, from the order on the shop computer.
  on('POST /api/orders/:uid/print', { perm: ['orders', 'sell'] }, async (c) => {
    const { order, bill } = till.active ? await till.call('POST', '/api/sync/order', { uid: c.p.uid, items: c.body.items }) : O.billPaper(app, c.p.uid, c.body.items);
    const blocks = buildBill(O.title(app, order), bill, app.now(), app.settings, wordsFor(app.settings));
    if (canPrintDirect(app)) await send(app.device.printer, escpos(blocks, app.settings.receipt.width, { cut: app.device.printer.cut, drawer: false }));
    if (till.active) await till.call('POST', '/api/sync/billed', { uid: c.p.uid }); else O.billed(app, c.p.uid);
    return { printed: canPrintDirect(app), blocks };
  });

  // Back office: kept on the shop computer.
  const office = (at: string, perm: Perm | Perm[] | undefined, run: Route['run'], x: Partial<Route> = {}) => on(at, { perm, shop: true, ...x }, run);
  office('GET /api/products/:id', 'products', (c) => P.getProduct(app, Number(c.p.id), true) ?? fail('That product no longer exists.', 404));
  office('POST /api/products', 'products', (c) => P.saveProduct(app, c.body, c.staff));
  office('POST /api/categories', 'products', (c) => P.saveCategory(app, c.body));
  office('POST /api/choices', 'products', (c) => M.saveChoice(app, c.body));

  // Tables, orders and the kitchen. A till or a phone passes these to the shop computer, so everyone sees the same room.
  const taking: Perm[] = ['orders', 'sell'], order = (at: string, run: (c: Ctx) => any) => office(at, taking, run);
  order('GET /api/floor', () => O.floor(app));
  order('GET /api/floor/ready', () => app.db.get("SELECT count(*) ready FROM order_item WHERE state='ready'")!);
  office('PUT /api/floor', 'settings', (c) => O.savePlan(app, c.body.areas));
  order('POST /api/orders', (c) => O.openOrder(app, c.body, c.staff));
  order('GET /api/orders/:uid', (c) => O.getOrder(app, c.p.uid));
  order('PUT /api/orders/:uid', (c) => O.editOrder(app, auth, c.p.uid, c.body, c.staff));
  order('POST /api/orders/:uid/items', (c) => { const r = O.addItems(app, c.p.uid, c.body.items ?? [], c.staff, !!c.body.send); void v.tickets.run(); return r; });
  order('PUT /api/orders/:uid/items/:item', (c) => O.editItem(app, auth, c.p.uid, c.p.item, c.body, c.staff));
  order('POST /api/orders/:uid/send', (c) => { const r = O.sendItems(app, c.p.uid, c.body.items); void v.tickets.run(); return r; });
  order('POST /api/orders/:uid/void', (c) => { const r = O.voidItem(app, auth, c.p.uid, c.body, c.staff); void v.tickets.run(); return r; });
  order('POST /api/orders/:uid/served', (c) => O.served(app, c.p.uid, c.body.items));
  order('POST /api/orders/:uid/move', (c) => { const r = O.moveOrder(app, c.p.uid, c.body.tableId); void v.tickets.run(); return r; });
  order('POST /api/orders/:uid/merge', (c) => { const r = O.mergeOrder(app, c.p.uid, c.body.into); void v.tickets.run(); return r; });
  order('POST /api/orders/:uid/cancel', (c) => { const r = O.cancelOrder(app, auth, c.p.uid, c.body, c.staff); void v.tickets.run(); return r; });
  order('POST /api/orders/:uid/hand', (c) => O.handOver(app, c.p.uid));
  order('POST /api/orders/:uid/bill', (c) => O.billFor(app, c.p.uid, c.body.items));
  office('GET /api/kitchen', 'kitchen', (c) => K.kitchen(app, { station: c.q.get('station'), done: c.q.has('done') }));
  office('POST /api/kitchen/done', 'kitchen', (c) => { K.done(app, c.body.items ?? []); return K.kitchen(app, { station: c.body.station }); });
  office('POST /api/kitchen/recall', 'kitchen', (c) => { K.recall(app, c.body.items ?? []); return K.kitchen(app, { station: c.body.station }); });
  office('POST /api/kitchen/test/:id', 'settings', async (c) => {
    const s = app.settings.kitchen.stations.find((x) => x.id === c.p.id) ?? fail('That kitchen station no longer exists.', 404);
    if (s!.printer.kind === 'none') fail('This station has no printer.');
    await K.sendTicket(app, { station: s!.id, title: 'Printer test', order: { no: 0 }, items: [], kind: 'new', at: app.now() });
    return {};
  });
  office('POST /api/stock/receive', 'stock', (c) => P.receiveStock(app, c.body, c.staff));
  office('POST /api/stock/adjust', 'stock', (c) => P.adjustStock(app, c.body, c.staff));
  office('GET /api/stock/moves', 'stock', () => app.db.all('SELECT m.*, p.name FROM stock_move m JOIN product p ON p.id=m.product_id WHERE m.kind NOT IN (\'sale\', \'recipe\') ORDER BY m.id DESC LIMIT 100'));
  office('POST /api/import', 'products', (c) => v.importer.upload(c.req), { raw: true });
  office('POST /api/import/:id', 'products', (c) => v.importer.start(c.p.id, c.body.map, c.staff).progress);
  office('GET /api/import', 'products', () => v.importer.progress);
  office('POST /api/customers', undefined, (c) => {
    const old = c.body.id ? app.db.get('SELECT * FROM customer WHERE id=?', c.body.id) : null;
    // A cashier can add a customer at the till, but credit and changes need permission.
    if (old || c.body.credit_limit) auth.allow(c.staff, 'customers');
    return C.saveCustomer(app, { ...old, ...c.body });
  });
  office('GET /api/customers/:id', 'customers', (c) => C.customerDetail(app, c.p.id));
  office('POST /api/customers/:id/points', 'customers', (c) => C.adjustPoints(app, { id: c.p.id, points: c.body.points }));
  on('POST /api/customers/:id/pay', { perm: 'customers' }, async (c) => {
    const kind = app.settings.payments.find((m) => m.id === c.body.method)?.kind;
    const r = till.active ? await till.call('POST', `/api/sync/pay/${c.p.id}`, c.body, { staffId: c.staff.id }) : C.payAccount(app, { ...c.body, id: c.p.id }, c.staff);
    if (kind === 'cash' && H.openShift(app)) H.moveCash(app, c.body.amount, `Account payment: ${r.name}`, c.staff);
    return r;
  });
  office('GET /api/reports/summary', 'reports', (c) => R.summary(app, ...range(c)));
  office('GET /api/reports/shifts', 'reports', () => H.listShifts(app));
  office('GET /api/expenses', 'reports', (c) => R.listExpenses(app, ...range(c)));
  office('POST /api/expenses', 'reports', (c) => { const { amount, category, note, at } = c.body; if (!Number.isSafeInteger(amount) || amount <= 0) fail('Enter the amount spent.'); if (!category?.trim()) fail('Say what the money was spent on.'); app.db.insert('expense', { at: at || app.now(), category: category.trim(), amount, note: note?.trim() || null, staff_name: c.staff.name }); return {}; });
  office('DELETE /api/expenses/:id', 'reports', (c) => { app.db.run('DELETE FROM expense WHERE id=?', Number(c.p.id)); return {}; });
  office('GET /api/export/:what', 'reports', (c) => {
    const [a, b] = range(c), rows = R.exportCsv(app, c.p.what, a, b);
    c.res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${c.p.what}.csv"` });
    Readable.from(rows).pipe(c.res);
    return HANDLED;
  });
  office('GET /api/staff', 'staff', () => app.db.all('SELECT id,name,role,active FROM staff ORDER BY active DESC, name'));
  office('POST /api/staff', 'staff', (c) => {
    const { id, name, pin, role, active = true } = c.body, admins = () => app.db.get("SELECT count(*) n FROM staff WHERE role='admin' AND active=1")!.n;
    if (!name?.trim()) fail('Enter the name.');
    if (!app.settings.roles.some((r) => r.id === role)) fail('Choose a role.');
    const old = id && app.db.get('SELECT role FROM staff WHERE id=?', id);
    // Nobody can hand out, or take over, more access than they have.
    if ([role, old?.role].some((r) => r && permsOf(app.settings, r).some((p) => !c.staff.perms.includes(p)))) fail('You can only manage staff whose access is no wider than yours.', 403);
    if (!id && !pin) fail('Give this person a PIN.');
    app.db.tx(() => {
      const row: Row = { name: name.trim(), role, active: !!active, rev: app.db.rev(), ...(pin ? { pin: hashPin(String(pin)) } : {}) };
      if (id) app.db.update('staff', id, row); else app.db.insert('staff', row);
      if (!admins()) fail('Keep at least one owner.');
    });
    return {};
  });
  office('PUT /api/settings', 'settings', (c) => saveSettings(v, c.body, c.staff));
  office('PUT /api/loyalty/key', 'settings', (c) => { app.db.setSecret('loyaltyKey', String(c.body.key ?? '')); return {}; });
  office('POST /api/loyalty/test', 'settings', async (c) => (await v.loyalty.member(String(c.body.card))) ?? fail('The points system answered, but it does not know that card.', 404));
  office('GET /api/ojo', 'settings', () => v.ojo.view());
  office('POST /api/ojo', 'settings', (c) => v.ojo.connect(c.body.url));
  office('DELETE /api/ojo', 'settings', () => v.ojo.disconnect());
  office('POST /api/ojo/again', 'settings', (c) => v.ojo.again(c.body.uids));
  office('POST /api/ojo/leave', 'settings', (c) => v.ojo.leave(c.body.uids));
  office('GET /api/tills', 'settings', () => ({ tills: app.db.all('SELECT id,name,code,seen FROM till WHERE active=1'), share: app.device.share, addresses: addresses(app.status.port) }));
  office('POST /api/tills/code', 'settings', () => shop.newCode());
  office('DELETE /api/tills/:id', 'settings', (c) => { app.db.run('UPDATE till SET active=0 WHERE id=?', Number(c.p.id)); return {}; });
  office('GET /api/backups', 'settings', () => ({ ...listBackups(app), last: app.db.meta('lastBackup', 0) }));
  office('POST /api/backups', 'settings', () => backupNow(app));
  office('POST /api/backups/restore', 'settings', (c) => { restore(app, c.body.name); return {}; });
  office('POST /api/etims/activate', 'settings', (c) => etims.activate(c.body));
  office('POST /api/etims/on', 'settings', (c) => { etims.turnOn(!!c.body.on); return app.settings.etims; });
  office('POST /api/etims/classes', 'settings', async () => ({ count: await etims.loadClasses() }));
  office('GET /api/etims/classes', undefined, (c) => app.db.all('SELECT code,name,tax FROM kra_class WHERE name LIKE ? OR code LIKE ? ORDER BY level DESC, name LIMIT 30', `%${c.q.get('q') ?? ''}%`, `${c.q.get('q') ?? ''}%`));
  office('GET /api/etims/waiting', 'reports', () => ({ sales: app.db.all("SELECT uid,no,at,total,sig_state,sig_error,invc_no FROM sale WHERE sig_state IN ('pending','rejected') ORDER BY at LIMIT 100"), jobs: waitingJobs(app), last: app.db.meta('kraInvoice', 0) }));
  on('POST /api/etims/sign/:uid', {}, async (c) => {
    if (!till.active) { await etims.retry(c.p.uid); return S.getSale(app, c.p.uid); }
    await till.push(); // First so the shop computer has the sale, then again to bring its answer back.
    const r = await till.call('POST', `/api/etims/sign/${encodeURIComponent(c.p.uid)}`, {}, { staffId: c.staff.id, timeout: 60_000 });
    await till.push();
    return S.getSale(app, c.p.uid) ?? r;
  });

  // Spoken only between a paired till and the shop computer.
  on('POST /api/sync/pair', { open: true }, (c) => { if (app.device.mode !== 'shop') fail('That computer is not the shop computer.', 409); return shop.pair(c.body.code, c.body.name); });
  on('POST /api/sync/pull', { till: true }, (c) => shop.changes(c.body.cursors ?? {}));
  on('POST /api/sync/push', { till: true }, (c) => v.receive(c.till!, c.body));
  on('POST /api/sync/ready', { till: true }, async () => { await etims.ready(); return {}; });
  on('POST /api/sync/redeem', { till: true }, async (c) => { await v.loyalty.redeem(c.body); return {}; });
  on('POST /api/sync/bill', { till: true }, (c) => O.claim(app, { ...c.body, till: c.till!.name }));
  on('POST /api/sync/release', { till: true }, (c) => { O.release(app, c.body.order, c.body.sale); return {}; });
  on('POST /api/sync/order', { till: true }, (c) => O.billPaper(app, c.body.uid, c.body.items));
  on('POST /api/sync/billed', { till: true }, (c) => { O.billed(app, c.body.uid); return {}; });
  on('POST /api/sync/pay/:id', { till: true, perm: 'customers' }, (c) => C.payAccount(app, { ...c.body, id: c.p.id }, c.staff));
  on('GET /api/sync/customer/:id', { till: true }, async (c) => { const row = app.db.get('SELECT * FROM customer WHERE id=?', c.p.id) ?? fail('That customer no longer exists.', 404); return v.loyalty.external && row!.card ? (await v.loyalty.find(row!.card)) ?? row : row; });
  return list;
}
const HANDLED = Symbol();
let VERSION = '1.0.0';
export const setVersion = (s: string) => { VERSION = s; };

function status(v: Service, staff: Staff | null) {
  const { app } = v, n = (sql: string) => app.db.get(sql)!.n, { relisten, port, ...rest } = app.status;
  return {
    ...rest, mode: app.device.mode, unsent: n('SELECT count(*) n FROM sale WHERE synced=0'),
    etims: { on: app.settings.etims.on, ...app.status.etims, waiting: n("SELECT count(*) n FROM sale WHERE sig_state='pending'"), rejected: n("SELECT count(*) n FROM sale WHERE sig_state='rejected'") },
    kitchen: serves(app.settings) ? K.stuckPrinters(app) : [],
    // Only for the owner: a cashier has no need to know that nobody is watching.
    ...(v.ojo.on && staff?.perms.includes('settings') ? { ojo: { ok: !v.ojo.error, stuck: n("SELECT count(*) n FROM ojo WHERE state IN ('unsure','refused')") } } : {}),
    importing: v.importer.progress?.state === 'running' ? v.importer.progress : null,
  };
}
function saveSettings(v: Service, patch: Partial<Settings>, staff: Staff) {
  const s = v.app.settings, next = { ...s, ...patch };
  if ('etims' in patch) next.etims = { ...s.etims, offline: patch.etims!.offline, taxable: patch.etims!.taxable, itemClass: patch.etims!.itemClass, kraLogo: patch.etims!.kraLogo };
  if ('ojo' in patch) next.ojo = { ...s.ojo, items: !!patch.ojo!.items };
  if (!next.shop.name.trim()) fail('Give the business a name.');
  if (!['shop', 'restaurant', 'both'].includes(next.business.type)) fail('Choose what kind of business this is.');
  if (serves(next) && !serves(s)) { const x = restaurantStart(wordsFor(next), next.roles); next.roles = x.roles!; if (!next.kitchen.stations.length) next.kitchen = x.kitchen!; if (!next.dining.notes.length) next.dining = x.dining!; }
  checkFood(v, next);
  if (!next.taxes.length || next.taxes.some((t) => !t.code.trim() || !(t.rate >= 0 && t.rate <= 100)) || new Set(next.taxes.map((t) => t.code)).size !== next.taxes.length) fail('Each tax needs its own label and a rate between 0 and 100.');
  if (!next.taxes.some((t) => t.code === next.defaultTax)) next.defaultTax = next.taxes[0].code;
  const gone = s.taxes.find((t) => !next.taxes.some((x) => x.code === t.code) && v.app.db.get('SELECT 1 FROM product WHERE active=1 AND tax=?', t.code));
  if (gone) fail(`Products still use the tax ${gone.code}. Move them to another tax first.`);
  if (next.etims.on && (next.currency !== 'KES' || next.decimals !== 2 || !next.taxInclusive || next.taxes.some((t) => !/^[A-E]$/.test(t.code)))) fail('While eTIMS is on, keep Kenyan shillings, prices that include tax, and the KRA tax labels A to E.');
  if (next.decimals !== s.decimals && v.app.db.get('SELECT 1 FROM product LIMIT 1')) fail('The number of decimals cannot change once there are products, because every price would change.');
  if (!next.payments.some((p) => p.on)) fail('Keep at least one payment type on.');
  if (patch.roles && !staff.perms.includes('staff')) fail('You are not allowed to change roles.', 403);
  if (!Number.isSafeInteger(next.points.value) || next.points.value < 0 || !Number.isSafeInteger(next.points.earnPer) || next.points.earnPer < 0) fail('Check the points amounts.');
  return v.app.db.tx(() => {
    v.app.saveSettings(next);
    const { service } = next, name = wordsFor(next)('Service charge'), old = service.productId ? P.getProduct(v.app, service.productId) : null;
    if (!service.on || (old && old.name === name && old.tax === service.tax)) return v.app.settings;
    // The service charge is sold through a product of its own, so receipts, refunds, reports and KRA treat it like everything else.
    const p = P.saveProduct(v.app, { id: old?.id, name, price: 0, tax: service.tax, track: false, active: false, sold: false, kra: { type: '3' } });
    return v.app.saveSettings({ service: { ...service, productId: p.id } });
  });
}
function checkFood(v: Service, next: Settings) {
  const { app } = v, st = next.kitchen.stations;
  if (st.some((x) => !x.id || !x.name?.trim()) || new Set(st.map((x) => x.id)).size !== st.length) fail('Give every kitchen station a name.');
  if (st.some((x) => x.printer.kind !== 'none' && !x.printer.target?.trim())) fail('Enter the address of the kitchen printer, or choose no printer.');
  const gone = app.settings.kitchen.stations.find((x) => !st.some((y) => y.id === x.id) && app.db.get('SELECT 1 FROM product WHERE active=1 AND station=?', x.id));
  if (gone) fail(`Some of the menu is still made at ${gone.name}. Move it to another station first.`);
  if (!(next.service.rate >= 0 && next.service.rate <= 100)) fail('The service charge is between 0 and 100 percent.');
  next.tips = { ...next.tips, quick: next.tips.quick.filter((n) => n > 0 && n <= 100).slice(0, 5) };
  if (!next.taxes.some((t) => t.code === next.service.tax)) next.service = { ...next.service, tax: next.taxes.some((t) => t.code === next.defaultTax) ? next.defaultTax : next.taxes[0]?.code ?? '' };
}
const addresses = (port: number) => Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => `http://${i!.address}:${port}`);
const isLocal = (req: IncomingMessage) => /^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress ?? '');
const local = (req: IncomingMessage) => { if (!isLocal(req)) fail('Do this on the computer itself.', 403); };

/** Stops other websites from driving the till through the browser of someone who is signed in. */
function sameSite(req: IncomingMessage) {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!(isIP(host) || host === 'localhost' || host === hostname().toLowerCase() || host.endsWith('.local') || host.endsWith('.lan'))) fail('Open the till by its address, not by this name.', 421);
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}` && !process.env.POS_DEV) fail('This request came from another website.', 403);
}
async function readBody(req: IncomingMessage) {
  if (req.method === 'GET') return {};
  if (!/^application\/json/.test(req.headers['content-type'] ?? '')) { if (Number(req.headers['content-length'] ?? 0)) fail('Send JSON.', 415); return {}; }
  const parts: Buffer[] = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > 30e6) fail('That is too large.', 413); parts.push(c); }
  try { return n ? JSON.parse(Buffer.concat(parts).toString()) : {}; } catch { return fail('That request could not be read.'); }
}

export function serve(v: Service, web: string): Server {
  const list = routes(v), { app, auth, till } = v;
  const reply = (res: ServerResponse, code: number, data: unknown) => { const b = JSON.stringify(data ?? null); res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(b); };
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY');
      if (!url.pathname.startsWith('/api/')) return file(req, res, web, url.pathname);
      sameSite(req);
      const hit = list.find((r) => r.method === req.method && r.re.test(url.pathname)) ?? fail('There is nothing at this address.', 404);
      const r = hit as Route, m = r.re.exec(url.pathname)!;
      const c: Ctx = { p: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), q: url.searchParams, body: {}, staff: null as any, till: null, req, res, token: /(?:^|;\s*)pos=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1] };
      const key = req.headers['x-till'] as string | undefined;
      if (key && app.device.mode === 'shop') {
        c.till = v.shop.till(key) ?? fail('This till is no longer connected to the shop.', 401, { unpaired: true });
        c.staff = auth.staff(Number(req.headers['x-staff'])) as Staff;
        // A manager approved this on the till itself, which checked the PIN.
        const ok = req.headers['x-approved'] ? JSON.parse(decodeURIComponent(String(req.headers['x-approved']))) : [];
        if (c.staff && ok.length) c.staff = { ...c.staff, perms: [...c.staff.perms, ...ok.map((a: Row) => a.perm)], approved: ok };
      } else c.staff = auth.who(c.token) as Staff;
      if (r.till && !c.till) fail('Only a connected till can do this.', 401);
      if (!r.open && !r.till && !c.staff) fail('Sign in first.', 401, { login: true });
      if (r.perm && ![r.perm].flat().some((p) => c.staff?.perms.includes(p))) fail('You are not allowed to do this. Ask a manager.', 403);
      if (till.active && (r.shop || r.fallback)) {
        try { return await pass(v, c, r, url); } catch (e: any) { if (!r.fallback || !e.data?.offline) throw e; }
      }
      if (!r.raw) c.body = await readBody(req);
      const out = await r.run(c);
      if (out !== HANDLED) reply(res, 200, out);
    } catch (e: any) {
      if (!(e instanceof ApiError)) console.error(e);
      if (res.headersSent) return void res.destroy();
      req.resume();
      reply(res, e instanceof ApiError ? e.status : 500, { error: e instanceof ApiError ? e.message : 'Something went wrong on this computer. Try again.', ...(e.data ?? {}) });
    }
  });
}
/** A till hands back-office requests to the shop computer unchanged, files included. */
async function pass(v: Service, c: Ctx, r: Route, url: URL) {
  const d = v.app.device, json = r.method === 'GET' || r.raw ? null : await readBody(c.req), body = r.raw ? (Readable.toWeb(c.req) as any) : json ? JSON.stringify(json) : undefined, approved = v.auth.approved(json?.approvals);
  let res: Response;
  try {
    res = await v.app.fetch(d.shopUrl + url.pathname + url.search, { method: r.method, body, headers: { 'Content-Type': r.raw ? 'application/octet-stream' : 'application/json', 'x-till': d.token!, 'x-staff': String(c.staff.id), ...(approved.length ? { 'x-approved': encodeURIComponent(JSON.stringify(approved)) } : {}) }, signal: AbortSignal.timeout(r.raw ? 3600_000 : 60_000), duplex: 'half' } as any);
  } catch { v.app.status.sync = { ...v.app.status.sync, ok: false }; return fail('This part needs the shop computer, and it is not answering. You can keep selling.', 503, { offline: true }); }
  if (res.ok) v.auth.spend(json?.approvals);
  const heads: Record<string, string> = {};
  for (const h of ['content-type', 'content-disposition']) if (res.headers.get(h)) heads[h] = res.headers.get(h)!;
  c.res.writeHead(res.status, heads);
  if (res.body) Readable.fromWeb(res.body as any).pipe(c.res); else c.res.end();
}
function file(req: IncomingMessage, res: ServerResponse, web: string, path: string) {
  let f = join(web, normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(web) || !existsSync(f) || statSync(f).isDirectory()) f = join(web, 'index.html');
  if (!existsSync(f)) { res.writeHead(503, { 'Content-Type': 'text/plain' }); return void res.end('The screens are not built yet. Run: npm run build'); }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream', 'Cache-Control': /[\\/]assets[\\/]/.test(f) ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  });
  createReadStream(f).pipe(res);
}
