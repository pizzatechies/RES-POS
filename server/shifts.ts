import { randomUUID } from 'node:crypto';
import type { Row } from './db.ts';
import { type App, type Staff, fail } from './app.ts';
import { watch } from './ojo.ts';

export const openShift = (app: App) => app.db.get('SELECT * FROM shift WHERE till=? AND closed IS NULL ORDER BY opened DESC', app.device.code);

export function startShift(app: App, float: number, staff: Staff) {
  if (openShift(app)) fail('This till is already open.', 409);
  if (!Number.isSafeInteger(float) || float < 0) fail('Check the opening cash.');
  app.db.insert('shift', { uid: randomUUID(), till: app.device.code, staff_name: staff.name, opened: app.now(), float, synced: app.device.mode === 'till' ? 0 : 1 });
  return openShift(app);
}
export function moveCash(app: App, amount: number, reason: string, staff: Staff) {
  const shift = openShift(app) ?? fail('Open the till first.', 409);
  if (!Number.isSafeInteger(amount) || !amount) fail('Enter an amount.');
  if (!reason?.trim()) fail('Say what the cash is for.');
  if (amount < 0 && -amount > reportFor(app, { shift: shift!.uid }).expected) fail('There is not that much cash in the drawer.');
  const move = { uid: randomUUID(), shift_uid: shift!.uid, at: app.now(), amount, reason: reason.trim(), staff_name: staff.name, synced: app.device.mode === 'till' ? 0 : 1 };
  app.db.tx(() => { app.db.insert('cash_move', move); if (amount < 0) watch(app, move); });
}
/** The X report while a till is open; frozen as the Z report when it closes. Contents follow TIS specification 15.1 and 16.1. */
export function reportFor(app: App, by: { shift: string }): Row {
  const db = app.db, s = app.settings, shift = db.get('SELECT * FROM shift WHERE uid=?', by.shift) ?? fail('That cash-up is not on this computer.', 404);
  const kind = (k: string) => db.get('SELECT count(*) n, coalesce(sum(total),0) total, coalesce(sum(discount),0) discount, coalesce(sum(rounding),0) rounding, coalesce(sum(tax),0) tax, coalesce(sum(copies),0) copies, coalesce(sum(copies*total),0) copiesTotal FROM sale WHERE shift_uid=? AND kind=?', by.shift, k)!;
  const taxes = new Map<string, Row>();
  for (const r of db.all('SELECT kind,taxes FROM sale WHERE shift_uid=?', by.shift)) for (const t of JSON.parse(r.taxes)) {
    const g = taxes.get(t.code) ?? { code: t.code, name: t.name, rate: t.rate, taxable: 0, tax: 0, refundTaxable: 0, refundTax: 0 };
    if (r.kind === 'sale') { g.taxable += t.taxable; g.tax += t.tax; } else { g.refundTaxable += t.taxable; g.refundTax += t.tax; }
    taxes.set(t.code, g);
  }
  const payments = db.all(`SELECT p.label, p.kind, sum(CASE WHEN s.kind='sale' THEN p.amount ELSE 0 END) sales, sum(CASE WHEN s.kind='refund' THEN p.amount ELSE 0 END) refunds
    FROM payment p JOIN sale s ON s.uid=p.sale_uid WHERE s.shift_uid=? GROUP BY p.method ORDER BY 3 DESC`, by.shift);
  const tips = db.all('SELECT tip_label label, tip_kind kind, sum(tip) total FROM sale WHERE shift_uid=? AND tip>0 GROUP BY tip_label ORDER BY 3 DESC', by.shift);
  // Tips paid in cash go into the drawer with the rest, until they are taken out and shared.
  const cash = [...payments.map((p) => ({ kind: p.kind, n: p.sales - p.refunds })), ...tips.map((p) => ({ kind: p.kind, n: p.total }))].filter((p) => p.kind === 'cash').reduce((a, p) => a + p.n, 0);
  const moves = db.all('SELECT at,amount,reason,staff_name FROM cash_move WHERE shift_uid=? ORDER BY at', by.shift);
  const moved = moves.reduce((a, m) => a + m.amount, 0);
  return {
    shop: s.shop.name, taxId: s.etims.pin || s.shop.taxId, till: shift!.till, staff: shift!.staff_name, opened: shift!.opened, closed: shift!.closed, at: app.now(), float: shift!.float,
    sales: kind('sale'), refunds: kind('refund'), items: db.get(`SELECT coalesce(sum(CASE WHEN i.qty%1000=0 THEN i.qty/1000 ELSE 1 END),0) n FROM sale_item i JOIN sale s ON s.uid=i.sale_uid WHERE s.shift_uid=? AND s.kind='sale'`, by.shift)!.n,
    groups: db.all(`SELECT coalesce(c.name,'Other') name, sum(i.total) total FROM sale_item i JOIN sale s ON s.uid=i.sale_uid LEFT JOIN product p ON p.id=i.product_id LEFT JOIN category c ON c.id=p.category_id WHERE s.shift_uid=? AND s.kind='sale' GROUP BY c.id ORDER BY 2 DESC`, by.shift),
    taxes: [...taxes.values()].sort((a, b) => a.code.localeCompare(b.code)), payments, tips, moves, held: db.get('SELECT count(*) n FROM held')!.n, expected: shift!.float + cash + moved, counted: shift!.counted,
  };
}
export function closeShift(app: App, counted: number) {
  const shift = openShift(app) ?? fail('This till is not open.', 409);
  if (!Number.isSafeInteger(counted) || counted < 0) fail('Enter the cash you counted.');
  app.db.tx(() => {
    app.db.update('shift', shift!.uid, { closed: app.now(), counted, synced: app.device.mode === 'till' ? 0 : 1 }, 'uid');
    app.db.update('shift', shift!.uid, { report: { ...reportFor(app, { shift: shift!.uid }), no: app.db.next('z') } }, 'uid');
  });
  return JSON.parse(app.db.get('SELECT report FROM shift WHERE uid=?', shift!.uid)!.report);
}
export const listShifts = (app: App) => app.db.all('SELECT uid,till,staff_name,opened,closed,float,counted,report FROM shift ORDER BY opened DESC LIMIT 60').map((r) => ({ ...r, report: r.report ? JSON.parse(r.report) : reportFor(app, { shift: r.uid }) }));
