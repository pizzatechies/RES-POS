import { randomUUID } from 'node:crypto';
import type { Row } from './db.ts';
import { type App, type Staff, fail } from './app.ts';
import { moveAccount, movePoints } from './sales.ts';

export function searchCustomers(app: App, q = '', owing = false) {
  const t = q.trim();
  if (!t) return app.db.all(`SELECT * FROM customer WHERE active=1 ${owing ? 'AND balance>0 ORDER BY balance DESC' : 'ORDER BY name COLLATE NOCASE'} LIMIT 100`);
  return app.db.all('SELECT * FROM customer WHERE active=1 AND (name LIKE ? OR phone LIKE ? OR card=?) ORDER BY name COLLATE NOCASE LIMIT 50', `%${t}%`, `%${t}%`, t);
}
export function saveCustomer(app: App, c: Row): Row {
  const name = String(c.name ?? '').trim();
  if (!name) fail('Give the customer a name.');
  const text = (k: string) => String(c[k] ?? '').trim() || null;
  const limit = c.credit_limit ?? 0;
  if (!Number.isSafeInteger(limit) || limit < 0) fail('Check the credit limit.');
  const card = text('card'), clash = card && app.db.get('SELECT id,name FROM customer WHERE card=? AND active=1', card);
  if (clash && clash.id !== c.id) fail(`${clash.name} already has card ${card}.`);
  return app.db.tx(() => {
    const row = { name, phone: text('phone'), email: text('email'), card, tax_pin: text('tax_pin')?.toUpperCase() ?? null, credit_limit: limit, active: c.active ?? true, rev: app.db.rev() };
    const id = c.id ?? randomUUID();
    if (c.id) app.db.update('customer', id, row); else app.db.insert('customer', { id, ...row, created: app.now() });
    return app.db.get('SELECT * FROM customer WHERE id=?', id)!;
  });
}
export function customerDetail(app: App, id: string) {
  const c = app.db.get('SELECT * FROM customer WHERE id=?', id) ?? fail('That customer no longer exists.', 404);
  return { ...c, account: app.db.all('SELECT at,amount,kind,ref,method,staff_name FROM account_move WHERE customer_id=? ORDER BY id DESC LIMIT 30', id), points_log: app.db.all('SELECT at,points,kind,ref FROM points_move WHERE customer_id=? ORDER BY id DESC LIMIT 30', id) };
}
export function payAccount(app: App, x: { id: string; amount: number; method: string }, staff: Staff) {
  if (!Number.isSafeInteger(x.amount) || x.amount <= 0) fail('Enter the amount paid.');
  const c = app.db.get('SELECT balance FROM customer WHERE id=?', x.id) ?? fail('That customer no longer exists.', 404);
  if (x.amount > c!.balance) fail('That is more than the customer owes.');
  const m = app.settings.payments.find((p) => p.id === x.method && p.kind !== 'account' && p.kind !== 'points') ?? fail('Choose how the customer paid.');
  app.db.tx(() => moveAccount(app, x.id, -x.amount, 'payment', { method: m!.label, staffName: staff.name }));
  return customerDetail(app, x.id);
}
export function adjustPoints(app: App, x: { id: string; points: number }) {
  if (!Number.isSafeInteger(x.points) || !x.points) fail('Enter the points to add or remove.');
  app.db.tx(() => movePoints(app, x.id, x.points, 'correction'));
  return customerDetail(app, x.id);
}
