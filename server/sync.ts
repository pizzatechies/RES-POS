import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { Row } from './db.ts';
import { type App, ApiError, fail } from './app.ts';
import { record, type SaleBundle } from './sales.ts';
import { watch } from './ojo.ts';

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const pick = (r: Row, keys: string[]) => Object.fromEntries(keys.filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
const SALE = 'uid no kind ref_uid at till staff_id staff_name customer_id customer_name buyer_pin subtotal discount tax rounding total cost taxes points shift_uid reason restock copies order_uid dining tip tip_kind tip_label'.split(' ');
const ITEM = 'sale_uid n product_id name unit price qty gross discount tax_code tax total cost mods note uses order_item'.split(' ');
const PAY = 'sale_uid n method label kind amount tendered ref'.split(' ');
const SHIFT = 'uid till staff_name opened closed float counted report'.split(' ');
const MOVE = 'uid shift_uid at amount reason staff_name'.split(' ');
const PRODUCT = 'id sku name price cost tax category_id unit weighed open_price track stock low promo promo_from promo_to active extra sold station choices recipe rev'.split(' ');
const COPIED = { staff: 'id name pin role active rev', category: 'id name color sort active rev', choice: 'id name min max options active rev', customer: 'id name phone email card tax_pin points balance credit_limit active created rev' };

/** The shop computer's half: pairing tills, handing out changes, taking in their sales. */
export class ShopSide {
  app: App; private pairing: { code: string; until: number; tries: number } | null = null;
  constructor(app: App) { this.app = app; }

  newCode() { this.pairing = { code: String(randomInt(100_000, 1_000_000)), until: this.app.now() + 600_000, tries: 0 }; return { code: this.pairing.code, until: this.pairing.until }; }
  pair(code: string, name: string) {
    const p = this.pairing;
    if (!p || p.until < this.app.now() || p.tries >= 5) { this.pairing = null; fail('That code has expired. Create a new one on the shop computer.', 403); }
    if (p!.code !== String(code).trim()) { p!.tries++; fail('That code is not right.', 403); }
    this.pairing = null;
    const token = randomBytes(32).toString('base64url');
    const till = this.app.db.tx(() => { const n = `T${this.app.db.next('till') + 1}`; this.app.db.insert('till', { name: name?.trim() || n, code: n, token: hash(token) }); return n; });
    return { token, code: till };
  }
  till(token: string | undefined): Row | null {
    const t = token ? this.app.db.get('SELECT id,name,code,seen FROM till WHERE token=? AND active=1', hash(token)) : null;
    if (t && this.app.now() - (t.seen ?? 0) > 5000) this.app.db.run('UPDATE till SET seen=? WHERE id=?', this.app.now(), t.id);
    return t ?? null;
  }
  changes(cursors: Record<string, [number, number | string]>, limit = 5000) {
    const db = this.app.db, out: Row = { cursors: {}, more: false }, rev = db.meta('settingsRev', 0);
    if ((cursors.settings?.[0] ?? -1) !== rev) out.settings = this.app.settings;
    out.cursors.settings = [rev, 0];
    const page = (name: string, cols: string, from = name) => {
      const [r, id] = cursors[name] ?? [0, name === 'customer' ? '' : 0];
      const rows = db.all(`SELECT ${cols} FROM ${from} x WHERE (x.rev, x.id) > (?, ?) ORDER BY x.rev, x.id LIMIT ?`, r, id, limit);
      const last = rows.at(-1);
      out[name] = rows; out.cursors[name] = last ? [last.rev, last.id] : [r, id];
      if (rows.length === limit) out.more = true;
    };
    for (const [t, cols] of Object.entries(COPIED)) page(t, cols.replaceAll(' ', ','));
    page('product', `${PRODUCT.join(',')}, (SELECT group_concat(code, char(31)) FROM barcode WHERE product_id=x.id) codes`);
    out.products = db.meta('products', 0);
    // Changes when this computer went back to a backup. Tills then copy everything again.
    out.epoch = db.meta('epoch', ''); out.top = db.get('SELECT max(id) n FROM product')!.n ?? 0;
    return out;
  }
  /** Records what a till sold. Repeats are ignored, so a till can safely send again after a lost reply. */
  take(till: Row, body: { sales?: SaleBundle[]; shifts?: Row[]; moves?: Row[] }) {
    const db = this.app.db, fresh: string[] = [];
    db.tx(() => {
      for (const b of body.sales ?? []) {
        const sale: Row = { ...pick(b.sale, SALE), till: till.code, synced: 1, sig_state: this.app.settings.etims.on && this.app.settings.etims.ready ? 'pending' : 'none' };
        if (b.sale.sig_state === 'signed' && b.sale.sig) {
          // Sent again after this computer went back to a backup. KRA has it already, so its signature is kept.
          Object.assign(sale, { sig: b.sale.sig, sig_state: 'signed', invc_no: b.sale.invc_no });
          if (b.sale.invc_no > db.meta('kraInvoice', 0)) db.setMeta('kraInvoice', b.sale.invc_no);
        } else if (sale.kind === 'refund' && db.get('SELECT sig_state FROM sale WHERE uid=?', sale.ref_uid)?.sig_state !== 'signed') sale.sig_state = 'none';
        if (record(this.app, { sale, items: b.items.map((i) => pick(i, ITEM)), payments: b.payments.map((p) => pick(p, PAY)) })) fresh.push(sale.uid);
      }
      for (const s of body.shifts ?? []) db.insert('shift', { ...pick(s, SHIFT), till: till.code, synced: 1 }, 'INSERT OR REPLACE');
      for (const m of body.moves ?? []) if (db.insert('cash_move', { ...pick(m, MOVE), synced: 1 }, 'INSERT OR IGNORE').changes && m.amount < 0) watch(this.app, m);
    });
    return fresh;
  }
  signatures(uids: string[]) {
    return uids.map((u) => this.app.db.get('SELECT uid,sig,sig_state,sig_error,invc_no FROM sale WHERE uid=?', u)).filter(Boolean);
  }
}

/** A till's half: sends its sales to the shop computer and copies changes back. */
export class TillSide {
  app: App; private pushing: Promise<void> | null = null; private pulling = false;
  constructor(app: App) { this.app = app; }
  get active() { return this.app.device.mode === 'till'; }

  async call(method: string, path: string, body?: unknown, x: { staffId?: number; timeout?: number; url?: string } = {}): Promise<any> {
    const d = this.app.device;
    let res: Response;
    try {
      res = await this.app.fetch((x.url ?? d.shopUrl) + path, {
        method, signal: AbortSignal.timeout(x.timeout ?? 8000), headers: { 'Content-Type': 'application/json', ...(d.token ? { 'x-till': d.token } : {}), ...(x.staffId ? { 'x-staff': String(x.staffId) } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      this.app.status.sync = { ...this.app.status.sync, ok: false };
      return fail('The shop computer is not answering. Check that it is on and on the same network.', 503, { offline: true });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.error ?? 'The shop computer refused this.', data);
    return data;
  }
  async join(url: string, code: string, name: string) {
    let base = url.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(base)) base = `http://${base}`;
    if (!/:\d+$/.test(base)) base += ':4690';
    const r = await this.call('POST', '/api/sync/pair', { code, name }, { url: base });
    this.app.saveDevice({ mode: 'till', shopUrl: base, token: r.token, code: r.code, name: name || r.code });
    await this.pull();
  }
  push(): Promise<void> { return (this.pushing ??= this.send().finally(() => { this.pushing = null; })); }
  private async send() {
    const db = this.app.db;
    for (;;) {
      const uids = db.all('SELECT uid FROM sale WHERE synced=0 ORDER BY at LIMIT 50').map((r) => r.uid), shifts = db.all('SELECT * FROM shift WHERE synced=0'), moves = db.all('SELECT * FROM cash_move WHERE synced=0');
      const waiting = db.all("SELECT uid FROM sale WHERE synced=1 AND sig_state IN ('pending','rejected') LIMIT 100").map((r) => r.uid);
      if (!uids.length && !shifts.length && !moves.length && !waiting.length) return;
      const sales = uids.map((uid) => ({ sale: db.get('SELECT * FROM sale WHERE uid=?', uid), items: db.all('SELECT * FROM sale_item WHERE sale_uid=?', uid), payments: db.all('SELECT * FROM payment WHERE sale_uid=?', uid) }));
      const r = await this.call('POST', '/api/sync/push', { sales, shifts, moves, waiting }, { timeout: 30_000 });
      db.tx(() => {
        for (const uid of uids) db.run('UPDATE sale SET synced=1 WHERE uid=?', uid);
        for (const s of shifts) db.run('UPDATE shift SET synced=1 WHERE uid=? AND closed IS ?', s.uid, s.closed);
        for (const m of moves) db.run('UPDATE cash_move SET synced=1 WHERE uid=?', m.uid);
        for (const s of r.sigs) db.run('UPDATE sale SET sig=?, sig_state=?, sig_error=?, invc_no=? WHERE uid=?', s.sig, s.sig_state, s.sig_error, s.invc_no, s.uid);
      });
      if (uids.length < 50) return;
    }
  }
  async pull() {
    if (this.pulling) return;
    this.pulling = true;
    const db = this.app.db;
    try {
      for (;;) {
        const r = await this.call('POST', '/api/sync/pull', { cursors: db.meta('cursors', {}) }, { timeout: 60_000 });
        if (r.epoch !== db.meta('epoch', '')) {
          const joined = db.meta('cursors', null) !== null;
          db.tx(() => { db.setMeta('epoch', r.epoch); if (joined) this.startOver(r.top); });
          if (joined) { await this.push(); continue; }
        }
        db.tx(() => {
          if (r.settings) this.app.replaceSettings(r.settings, r.cursors.settings[0]);
          for (const [t, cols] of Object.entries(COPIED)) for (const row of r[t]) db.insert(t, pick(row, cols.split(' ')), 'INSERT OR REPLACE');
          for (const p of r.product) this.product(p);
          db.setMeta('cursors', r.cursors); db.setMeta('products', r.products);
        });
        this.app.status.sync = { ok: true, at: this.app.now(), loading: r.more ? db.get('SELECT max(id) n FROM product')!.n : 0, of: r.products };
        if (!r.more) return;
        await new Promise((ok) => setImmediate(ok));
      }
    } finally { this.pulling = false; }
  }
  /** The shop computer went back to a backup: give it this till's own sales again and copy everything from the start. */
  private startOver(top: number) {
    const db = this.app.db, code = this.app.device.code;
    db.setMeta('cursors', {});
    db.run('UPDATE sale SET synced=0 WHERE till=?', code); db.run('UPDATE shift SET synced=0 WHERE till=?', code); db.run('UPDATE cash_move SET synced=0');
    db.run('UPDATE product SET active=0 WHERE id>?', top);
  }
  private product(p: Row) {
    const db = this.app.db, keys = PRODUCT.filter((k) => k !== 'id');
    if (p.sku) db.run('UPDATE product SET sku=NULL WHERE sku=? AND id<>?', p.sku, p.id);
    db.run(`INSERT INTO product(id,${keys.join(',')}) VALUES(?,${keys.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${keys.map((k) => `${k}=excluded.${k}`).join(',')}`, p.id, ...keys.map((k) => p[k] ?? null));
    db.run('DELETE FROM barcode WHERE product_id=?', p.id);
    for (const code of p.codes ? String(p.codes).split('\x1f') : []) db.insert('barcode', { code, product_id: p.id }, 'INSERT OR REPLACE');
  }
  copyCustomer(c: Row) { this.app.db.insert('customer', pick(c, COPIED.customer.split(' ')), 'INSERT OR REPLACE'); }
  /** Brings a sale made on another till here, so it can be refunded from this drawer. */
  copySale(s: Row) {
    const db = this.app.db;
    db.tx(() => {
      db.insert('sale', { ...pick(s, SALE), taxes: s.taxes, sig: s.sig, sig_state: s.sig_state, invc_no: s.invc_no, synced: 1 }, 'INSERT OR REPLACE');
      for (const i of s.items) db.insert('sale_item', pick(i, [...ITEM, 'r_qty', 'r_total', 'r_tax', 'r_gross']), 'INSERT OR REPLACE');
      for (const p of s.payments) db.insert('payment', pick(p, PAY), 'INSERT OR REPLACE');
      for (const f of s.refunds) db.insert('sale', { uid: f.uid, no: f.no, kind: 'refund', ref_uid: s.uid, at: f.at, till: s.till, subtotal: 0, discount: 0, tax: 0, total: f.total, taxes: [], synced: 1 }, 'INSERT OR IGNORE');
    });
  }
  async tick() { await this.push(); await this.pull(); }
}
