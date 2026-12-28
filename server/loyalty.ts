import type { Row } from './db.ts';
import { type App, fail } from './app.ts';
import type { HttpCall } from '../shared/settings.ts';
import { saveCustomer } from './customers.ts';

/** Reads "data.member.points" out of a reply. */
const dig = (o: any, path: string) => path.split('.').filter(Boolean).reduce((a, k) => a?.[k], o);
const fill = (text: string, v: Row, how: (x: string) => string) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => how(String(v[k] ?? '')));

/** Connects the till to a supermarket's own points system, as described in Settings. */
export class Loyalty {
  app: App;
  constructor(app: App) { this.app = app; }
  get cfg() { return this.app.settings.loyalty; }
  get external() { return this.app.settings.points.on && this.app.settings.points.mode === 'external'; }

  private async call(c: HttpCall, v: Row, key?: string) {
    if (!/^https?:\/\//.test(this.cfg.url)) fail('Enter the web address of the points system in Settings.');
    const secret = this.app.db.secret('loyaltyKey');
    const res = await this.app.fetch(this.cfg.url.replace(/\/+$/, '') + fill(c.path, v, encodeURIComponent), {
      method: c.method, signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json', ...(c.method === 'GET' ? {} : { 'Content-Type': 'application/json' }), ...(secret ? { [this.cfg.headerName || 'Authorization']: secret } : {}), ...(key ? { 'Idempotency-Key': key } : {}) },
      body: c.method === 'GET' ? undefined : fill(c.body, v, (x) => JSON.stringify(x).slice(1, -1)),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body?.message || body?.error || `The points system answered ${res.status}.`), { status: res.status });
    return body;
  }
  async member(card: string) {
    try {
      const r = await this.call({ method: 'GET', path: this.cfg.memberPath, body: '' }, { card });
      const points = Number(dig(r, this.cfg.memberPoints));
      if (!Number.isFinite(points)) fail(`The points system answered, but there is no number at "${this.cfg.memberPoints}".`, 502);
      this.app.status.loyalty = { ok: true, at: this.app.now() };
      return { card, points: Math.floor(points), name: String(dig(r, this.cfg.memberName) ?? card) };
    } catch (e: any) {
      if (e.status === 404) return null;
      this.app.status.loyalty = { ok: false, at: this.app.now(), error: e.message };
      return fail(e.name === 'TimeoutError' || e.name === 'TypeError' ? 'The points system is not answering.' : e.message, 502);
    }
  }
  /** Finds a customer by the card or phone number they present, asking the outside system when there is one. */
  async find(card: string) {
    const db = this.app.db, row = db.get('SELECT * FROM customer WHERE active=1 AND (card=? OR phone=?)', card, card);
    if (!this.external) return row ?? null;
    const m = await this.member(row?.card ?? card);
    if (!m) return row ?? null;
    const id = row?.id ?? saveCustomer(this.app, { name: m.name, card }).id;
    db.run('UPDATE customer SET points=?, name=CASE WHEN ? THEN ? ELSE name END, rev=? WHERE id=?', m.points, row ? 0 : 1, m.name, db.rev(), id);
    return db.get('SELECT * FROM customer WHERE id=?', id)!;
  }
  async redeem(v: { card: string; points: number; receipt: string; amount: number }) {
    try { await this.call(this.cfg.redeem, { ...v, amount: this.major(v.amount) }, `${v.receipt}-redeem`); }
    catch (e: any) { fail(e.status ? e.message : 'The points system is not answering, so points cannot be used right now.', 502); }
  }
  /** Sent from the queue, so it is retried until it lands. The key lets the other system ignore repeats. */
  async earn(v: Row) { await this.call(this.cfg.earn, { ...v, amount: this.major(v.amount) }, `${v.receipt}-${v.kind}`); }
  private major(minor: number) { return (minor / 10 ** this.app.settings.decimals).toFixed(this.app.settings.decimals); }
}
