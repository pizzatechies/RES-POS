import type { Row } from './db.ts';
import type { App } from './app.ts';
import { addJob } from './jobs.ts';
import { title } from './orders.ts';
import { escpos, send } from './printer.ts';
import { buildTicket } from '../shared/ticket.ts';
import { wordsFor } from '../shared/words.ts';

/** Everything a station has to make, grouped the way it was sent. `done` lists what was finished lately, so a slip can be undone. */
export function kitchen(app: App, q: { station?: string | null; done?: boolean } = {}) {
  const cols = 'i.uid,i.order_uid,i.name,i.unit,i.qty,i.mods,i.note,i.station,i.ticket,i.state,i.sent,i.ready,i.staff_name,o.no,o.kind,o.table_name,o.guests,o.name AS who,o.note AS order_note', at = q.station ? 'AND i.station=?' : '', p = q.station ? [q.station] : [];
  const rows = q.done
    ? app.db.all(`SELECT ${cols} FROM order_item i JOIN orders o ON o.uid=i.order_uid WHERE i.ready>? AND i.voided IS NULL AND i.state IN ('ready','served') ${at} ORDER BY i.ready DESC LIMIT 60`, app.now() - 3 * 3600_000, ...p)
    : app.db.all(`SELECT ${cols} FROM order_item i JOIN orders o ON o.uid=i.order_uid WHERE i.state IN ('sent','stop') ${at} ORDER BY i.sent, i.n LIMIT 500`, ...p);
  const tickets = new Map<string, Row>();
  for (const { ticket, order_uid, no, kind, table_name, guests, who, order_note, ...i } of rows) {
    const t = tickets.get(ticket) ?? { id: ticket, order: order_uid, no, kind, table: table_name, guests, name: who, note: order_note, staff: i.staff_name, sent: i.sent, items: [] };
    t.items.push({ ...i, mods: i.mods ? JSON.parse(i.mods).map((m: Row) => m.name) : [] });
    tickets.set(ticket, t);
  }
  return { tickets: [...tickets.values()], now: app.now() };
}
export function done(app: App, ids: string[]) {
  app.db.tx(() => { for (const id of ids) { app.db.run("UPDATE order_item SET state='ready', ready=? WHERE uid=? AND state='sent'", app.now(), id); app.db.run("UPDATE order_item SET state='void' WHERE uid=? AND state='stop'", id); } });
}
/** Back on the stove: undoes "ready" for food that has not gone out yet. */
export function recall(app: App, ids: string[]) {
  app.db.tx(() => { for (const id of ids) app.db.run("UPDATE order_item SET state='sent', ready=NULL WHERE uid=? AND state='ready'", id); });
}

/** Queues paper for every station that has a printer. The queue keeps trying, so a printer that was off loses nothing. */
export function printTicket(app: App, order: Row, items: Row[], kind: 'new' | 'stop' | 'move', id: string, was?: string) {
  for (const s of app.settings.kitchen.stations) {
    const mine = items.filter((i) => i.station === s.id);
    if (mine.length && s.printer.kind !== 'none') addJob(app, 'kitchen', `${id}-${s.id}`, { station: s.id, title: title(app, order), order: { no: order.no, staff_name: order.staff_name, guests: order.guests, name: order.name, note: order.note }, items: mine.map(({ name, unit, qty, mods, note }) => ({ name, unit, qty, mods: typeof mods === 'string' ? JSON.parse(mods) : mods, note })), kind, was, at: app.now() });
  }
}
export async function sendTicket(app: App, job: Row) {
  const s = app.settings.kitchen.stations.find((x) => x.id === job.station);
  if (!s || s.printer.kind === 'none') return; // The station lost its printer. Its screen still has the order.
  await send({ kind: s.printer.kind, target: s.printer.target }, escpos(buildTicket({ station: s.name, title: job.title, order: job.order, items: job.items, kind: job.kind, was: job.was, at: job.at }, app.settings, wordsFor(app.settings)), s.printer.width, { cut: true, drawer: false }));
}
export const stuckPrinters = (app: App) => app.db.all("SELECT payload,error FROM job WHERE kind='kitchen' AND tries>0 ORDER BY id").reduce((a: Row[], j) => { const id = JSON.parse(j.payload).station, name = app.settings.kitchen.stations.find((s) => s.id === id)?.name; if (name && !a.some((x) => x.name === name)) a.push({ name, error: j.error }); return a; }, []);
