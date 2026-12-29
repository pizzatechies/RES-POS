import type { Row } from './db.ts';
import { type App, fail } from './app.ts';
import { getSale } from './sales.ts';

const METHODS: Record<string, string> = { mobile: 'mobile_money' };
/** Errors that happen before anything is sent, so trying again cannot repeat a sale. */
const UNSENT = /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ENETDOWN|CONNECT_TIMEOUT|CERT|TLS|SSL|UNABLE_TO/i;
const cut = (v: unknown, n: number) => (v ? String(v).slice(0, n) : undefined);
const named = (no: string, i: number) => (i ? `${no}/${i + 1}` : no);

/** Not now. `maybe`: it could have arrived all the same. `sick`: it was understood, but handling it failed. */
class Later extends Error { maybe: boolean; sick: boolean; constructor(message: string, x: { maybe?: boolean; sick?: boolean } = {}) { super(message); this.maybe = !!x.maybe; this.sick = !!x.sick; } }
const later = (message: string, x = {}): never => { throw new Later(message, x); };

/** Notes a sale, a refund or cash taken out, in the same step that records it. Does nothing unless Ojo Sentinels is connected. */
export function watch(app: App, r: Row) {
  if (!app.settings.ojo.on || app.device.mode === 'till') return;
  // After going back to a backup, tills hand in old sales again. Those may have been reported already.
  const back = app.db.meta('restored', 0), add = (x: Row) => app.db.insert('ojo', { uid: x.uid, state: x.at < back ? 'unsure' : 'waiting' }, 'INSERT OR IGNORE');
  // A refund whose sale is unknown looks like fraud there, so a sale made before connecting goes first.
  const sale = r.ref_uid && app.db.get('SELECT uid,at FROM sale WHERE uid=?', r.ref_uid);
  if (sale) add(sale);
  add(r);
}

/** Reports what the tills do to Ojo Sentinels, which checks it against cameras, stock and payments. Selling never waits for it. */
export class Ojo {
  app: App; error = ''; now: Promise<void> = Promise.resolve();
  private busy = false; private pause = 0; private fails = 0;
  constructor(app: App) { this.app = app; app.db.run("UPDATE ojo SET state='unsure' WHERE state='sending'"); }
  get on() { return this.app.settings.ojo.on && this.app.device.mode === 'shop'; }

  async connect(address: unknown) {
    const url = String(address ?? '').trim();
    if (!url) fail('Paste the address Ojo Sentinels gave you.');
    if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(url)) fail('The address must start with https.');
    if (!/\/api\/hooks\/[^/?#\s]+\/pos\/?$/.test(url)) fail('That address is not for a till. In Ojo Sentinels, make one for a Till system.');
    // It looks for the store first and refuses this made-up kind second, so the check records nothing.
    const [r] = await this.post(url, [{ kind: 'check', amount: 0, cashier: 'Pizza RES-POS' }]).catch((e) => fail(e.message, 502));
    if (/validation error|store/i.test(r?.detail)) fail('That address belongs to no store. In Ojo Sentinels, make a new one and choose the store.');
    await this.post(url, []).catch(() => {}); // Clears the error the check left beside the address there.
    const { db } = this.app, host = new URL(url).host, account = `${host}/${/hooks\/(?:([^/.]*)\.)?/.exec(url)?.[1] ?? ''}`;
    db.tx(() => {
      // Another account knows none of these sales, and its numbers mean other sales.
      if (db.meta('ojoAccount', account) !== account) { db.run("DELETE FROM ojo WHERE state='sent'"); db.run('UPDATE ojo SET got=NULL'); }
      db.setMeta('ojoAccount', account); db.setSecret('ojoUrl', url);
    });
    this.app.saveSettings({ ojo: { ...this.app.settings.ojo, on: true, host } });
    this.error = ''; this.fails = 0; this.hurry(); this.kick();
    return this.view();
  }
  disconnect() {
    this.app.db.setSecret('ojoUrl', '');
    this.app.saveSettings({ ojo: { ...this.app.settings.ojo, on: false, host: '' } });
    this.error = '';
    return this.view();
  }
  view() {
    const { db } = this.app, n = (w: string) => db.get(`SELECT count(*) n FROM ojo WHERE ${w}`)!.n;
    return {
      on: this.on, host: this.app.settings.ojo.host, error: this.error, waiting: n("state IN ('waiting','sending')"), stuck: n("state IN ('unsure','refused')"),
      last: db.get("SELECT at FROM ojo WHERE state='sent' AND at IS NOT NULL ORDER BY id DESC LIMIT 1")?.at ?? 0,
      list: db.all(`SELECT o.uid, o.state, o.note, s.no, coalesce(s.kind,'cash') kind, coalesce(s.at,m.at) at, coalesce(s.total,-m.amount) total, coalesce(s.staff_name,m.staff_name) staff, m.reason
        FROM ojo o LEFT JOIN sale s ON s.uid=o.uid LEFT JOIN cash_move m ON m.uid=o.uid WHERE o.state IN ('unsure','refused') ORDER BY o.id LIMIT 100`),
    };
  }
  /** What the owner decided about the ones that need a look: all of them, or those named. */
  private settle(set: string, uids?: string[]) { this.app.db.run(`UPDATE ojo SET ${set} WHERE state IN ('unsure','refused') AND (? OR uid IN (SELECT value FROM json_each(?)))`, uids ? 0 : 1, JSON.stringify(uids ?? [])); }
  again(uids?: string[]) { this.settle("state='waiting', tries=0, note=NULL", uids); this.hurry(); this.kick(); return this.view(); }
  leave(uids?: string[]) { this.settle("state='sent'", uids); return this.view(); }

  hurry() { this.pause = 0; }
  kick() { void this.run().catch((e) => { if (this.app.db.raw.isOpen) console.error(e); }); }
  run(): Promise<void> { return this.busy ? this.now : (this.now = this.send()); }
  private async send() {
    const { db } = this.app, url = db.secret('ojoUrl');
    if (!this.on || !url || this.app.now() < this.pause) return;
    this.busy = true;
    try {
      // After a failure, ask with nothing in hand first. A sale is only sent to a server that answers.
      if (this.fails) await this.post(url, []);
      this.fails = 0; this.error = '';
      for (let r; this.on && (r = db.get("SELECT * FROM ojo WHERE state='waiting' ORDER BY id LIMIT 1"));) await this.one(url, r);
    } catch (e) {
      if (!(e instanceof Later)) throw e;
      this.error = e.message; this.pause = this.app.now() + Math.min(15_000 * 2 ** this.fails++, 300_000);
    } finally { this.busy = false; }
  }
  private async one(url: string, r: Row) {
    const list = this.entries(r.uid), got: Record<number, number> = JSON.parse(r.got ?? '{}'), rest = list.map((_, i) => i).filter((i) => !(i in got)), save = (x: Row) => this.app.db.update('ojo', r.id, x);
    if (!rest.length) return save({ state: 'sent' });
    save({ state: 'sending' }); // If the power goes now, the next start knows this one may have arrived.
    let answers: Row[];
    try { answers = await this.post(url, rest.map((i) => list[i])); } catch (e: any) {
      const enough = e.sick && r.tries >= 4;
      save({ state: e.maybe ? 'unsure' : enough ? 'refused' : 'waiting', tries: r.tries + (e.sick ? 1 : 0), note: enough ? e.message : null });
      if (enough) return;
      throw e;
    }
    // 202 is held for the owner and 409 is stopped as expired stock: both are on record there. Its own number for each part is kept for refunds.
    let no: Row | undefined;
    rest.forEach((i, k) => { const a = answers[k]; if ([201, 202, 409].includes(a?.status)) got[i] = a.id ?? 0; else no ??= a ?? {}; });
    save({ got, ...(no ? { state: 'refused', note: cut(no.detail, 300) } : { state: 'sent', note: null, at: this.app.now() }) });
  }
  private async post(url: string, list: Row[]): Promise<Row[]> {
    let status = 0, body: any;
    try {
      const res = await this.app.fetch(url, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(list) });
      status = res.status;
      const text = await res.text();
      try { body = JSON.parse(text); } catch { /* not Ojo Sentinels: a login page, or a proxy's own error */ }
    } catch (e: any) {
      return later('Ojo Sentinels is not answering.', { maybe: list.length > 0 && !e.cause?.errors && !UNSENT.test(`${e.cause?.code} ${e.cause?.message}`) });
    }
    if (Array.isArray(body?.results)) return body.results;
    if ([400, 413, 422].includes(status)) return list.map(() => ({ status, detail: String(body?.detail ?? status) }));
    if ([401, 403, 404, 405, 410].includes(status)) later('Ojo Sentinels does not know this address. Make a new one there and connect again.');
    if (status === 500) later('Ojo Sentinels could not handle this one.', { sick: true });
    return later('Ojo Sentinels is not answering.', { maybe: list.length > 0 && (status === 502 || status === 504) });
  }

  /** How a sale was paid, tip included, because this has to match the drawer and the money that reaches M-Pesa. */
  private paid(s: Row) {
    const out: Row[] = s.payments.map((p: Row) => ({ kind: p.kind, amount: p.amount, ref: p.ref }));
    if (s.tip) { const same = out.find((p) => p.kind === s.tip_kind); if (same) same.amount += s.tip; else out.push({ kind: s.tip_kind, amount: s.tip }); }
    return out;
  }
  /** What to report: one entry for each way it was paid, with the products on the first. */
  private entries(uid: string): Row[] {
    const { db, settings } = this.app, s = getSale(this.app, uid), money = (n: number) => n / 10 ** settings.decimals;
    const base = (r: Row) => ({ kind: r.kind, cashier: cut(r.staff_name, 120) ?? 'Till', register_id: cut(r.till, 40) ?? '', occurred_at: new Date(r.at).toISOString() });
    if (!s) {
      const m = db.get("SELECT m.*, s.till, 'cash_drop' kind FROM cash_move m LEFT JOIN shift s ON s.uid=m.shift_uid WHERE m.uid=?", uid);
      return m ? [{ ...base(m), amount: money(-m.amount), method: 'cash', reason: cut(m.reason, 200) }] : [];
    }
    const goods = settings.ojo.items ? s.items.filter((i: Row) => i.product_id !== settings.service.productId).map((i: Row) => {
      const p = db.get('SELECT sku, (SELECT min(code) FROM barcode WHERE product_id=product.id) code FROM product WHERE id=?', i.product_id);
      return { sku: p?.sku || p?.code || undefined, barcode: p?.code ?? undefined, name: i.name, quantity: i.qty / 1000, price: Math.round((money(i.total) * 1e7) / i.qty) / 1e4 };
    }) : [];
    const entry = (i: number, kind: string, amount: number, x: Row) => ({ ...base(s), receipt_no: named(s.no, i), method: METHODS[kind] ?? kind, amount: money(amount), items: i || !goods.length ? undefined : goods, ...x });
    if (s.kind === 'sale') return this.paid(s).map((p, i) => entry(i, p.kind, p.amount, { payment_ref: cut(p.ref, 80) }));
    // A refund is set against the parts of its sale in turn. Going over what a part was paid would look like fraud there.
    const [out] = s.payments, x = { reason: cut(s.reason?.replace(/^\d*\|/, ''), 200), goods_returned: s.restock !== 0 }, sale = getSale(this.app, s.ref_uid), list: Row[] = [];
    if (!sale) return [entry(0, out.kind, out.amount, x)];
    let before = db.get('SELECT coalesce(sum(p.amount),0) n FROM sale r JOIN payment p ON p.sale_uid=r.uid WHERE r.ref_uid=? AND (r.at,r.uid)<(?,?)', sale.uid, s.at, s.uid)!.n, left = out.amount;
    // By its number there where we have it: another branch can have a receipt with the same number.
    const ids = JSON.parse(db.get('SELECT got FROM ojo WHERE uid=?', sale.uid)?.got ?? '{}');
    this.paid(sale).forEach((p, i) => {
      const room = p.amount - Math.min(before, p.amount), take = Math.min(room, left);
      before -= p.amount - room; left -= take;
      if (take) list.push(entry(list.length, out.kind, take, { ...x, reference: named(sale.no, i), original_id: ids[i] || undefined }));
    });
    return list.length ? list : [entry(0, out.kind, 0, { ...x, reference: sale.no, original_id: ids[0] || undefined })];
  }
}
