import type { Row } from './db.ts';
import { App, type Staff } from './app.ts';
import { Auth } from './auth.ts';
import { Etims } from './etims.ts';
import { Importer } from './importer.ts';
import { addJob, Jobs } from './jobs.ts';
import { Loyalty } from './loyalty.ts';
import { Ojo } from './ojo.ts';
import { sendTicket } from './kitchen.ts';
import { claim, release, type Bill } from './orders.ts';
import { ShopSide, TillSide } from './sync.ts';
import { checkout, getSale, refund, type CheckoutIn, type RefundIn } from './sales.ts';

/** Ties a sale to everything around it: the shop computer, KRA, the points system and Ojo Sentinels. */
export class Service {
  app: App; auth: Auth; etims: Etims; loyalty: Loyalty; jobs: Jobs; tickets: Jobs; ojo: Ojo; importer: Importer; shop: ShopSide; till: TillSide;
  constructor(dir: string) {
    this.app = new App(dir);
    this.auth = new Auth(this.app); this.etims = new Etims(this.app); this.loyalty = new Loyalty(this.app);
    this.ojo = new Ojo(this.app); this.importer = new Importer(this.app); this.shop = new ShopSide(this.app); this.till = new TillSide(this.app);
    this.jobs = new Jobs(this.app, { 'kra-stock': (p) => this.etims.stock(p), points: (p) => this.loyalty.earn(p) });
    // Paper for the kitchen has its own queue: a cook waits seconds, not minutes, and one silent printer never holds up another.
    this.tickets = new Jobs(this.app, { kitchen: (p) => sendTicket(this.app, p) }, { slowest: 15_000, line: (p) => p.station });
  }

  async sell(input: CheckoutIn, staff: Staff): Promise<Row> {
    const { app } = this, before = getSale(app, input.uid);
    if (before) { if (before.sig_state === 'pending') await this.settle(before.uid); return getSale(app, before.uid)!; }
    if (!input.order) return this.finishSale(input, staff);
    // The order is held for this till while the money is taken, so nobody else can charge the same guests.
    const ask = { order: input.order, items: input.items, sale: input.uid, till: app.device.name }, letGo = () => (this.till.active ? this.till.call('POST', '/api/sync/release', ask).catch(() => {}) : release(app, ask.order, ask.sale));
    const bill: Bill = this.till.active ? await this.till.call('POST', '/api/sync/bill', ask) : claim(app, ask);
    try { return await this.finishSale({ ...input, lines: [], cartDisc: null, customerId: input.customerId ?? bill.customerId }, staff, bill); } catch (e) { if (!getSale(app, input.uid)) await letGo(); throw e; }
  }
  private async finishSale(input: CheckoutIn, staff: Staff, bill?: Bill): Promise<Row> {
    const { app } = this;
    const kinds = new Set((input.payments ?? []).map((p) => app.settings.payments.find((m) => m.id === p.method)?.kind));
    // Points and credit are only spent against a balance checked now, never against an old copy.
    if (this.till.active && input.customerId && (kinds.has('points') || kinds.has('account'))) this.till.copyCustomer(await this.till.call('GET', `/api/sync/customer/${encodeURIComponent(input.customerId)}`));
    await this.kraReady();
    if (this.loyalty.external && kinds.has('points')) {
      if (input.customerId && !this.till.active) { const c = app.db.get('SELECT card FROM customer WHERE id=?', input.customerId); if (c?.card) await this.loyalty.find(c.card); }
      const { pointsUsed, customer } = checkout(app, this.auth, input, staff, true, bill);
      const ask = { card: customer.card, points: pointsUsed, receipt: input.uid, amount: pointsUsed * app.settings.points.value };
      if (this.till.active) await this.till.call('POST', '/api/sync/redeem', ask); else await this.loyalty.redeem(ask);
    }
    const sale = checkout(app, this.auth, input, staff, false, bill);
    await this.settle(sale.uid);
    return getSale(app, sale.uid)!;
  }

  async giveBack(input: RefundIn, staff: Staff): Promise<Row> {
    const { app } = this;
    if (!getSale(app, input.uid)) {
      if (this.till.active) { await this.till.push(); this.till.copySale(await this.till.call('GET', `/api/sales/${encodeURIComponent(input.saleUid)}`, undefined, { staffId: staff.id })); }
      await this.kraReady();
      refund(app, this.auth, input, staff);
    }
    await this.settle(input.uid);
    return getSale(app, input.uid)!;
  }

  private async kraReady() {
    if (!this.etims.on || this.etims.cfg.offline !== 'stop') return;
    if (this.till.active) await this.till.call('POST', '/api/sync/ready', {}, { timeout: 20_000 }); else await this.etims.ready();
  }
  async settle(uid: string) {
    if (this.till.active) { const sent = this.till.push().catch(() => {}); if (this.etims.on) await sent; return; }
    this.points(uid); this.ojo.kick();
    if (getSale(this.app, uid)?.sig_state === 'pending') await this.etims.sign(uid);
  }
  /** Queues points for an outside system. The queue sends each one until it is accepted. */
  points(uid: string) {
    const s = getSale(this.app, uid);
    if (!this.loyalty.external || !s?.customer?.card) return;
    const spent = s.payments.filter((p: Row) => p.kind === 'points').reduce((a: number, p: Row) => a + p.amount, 0), sale = s.kind === 'sale';
    const points = sale ? s.points + Math.ceil(spent / Math.max(1, this.app.settings.points.value)) : s.points;
    if (points) addJob(this.app, 'points', uid, { card: s.customer.card, receipt: uid, points, amount: sale ? s.total - spent : -s.total, kind: s.kind });
  }
  /** What a till sent in: record it, queue its points and get its receipts signed. */
  async receive(till: Row, body: Row) {
    const uids = this.shop.take(till, body);
    for (const u of uids) this.points(u);
    this.ojo.kick();
    const waiting = this.etims.on ? this.app.db.all("SELECT uid FROM sale WHERE sig_state='pending' AND uid IN (SELECT value FROM json_each(?))", JSON.stringify(uids)) : [];
    for (const w of waiting) if ((await this.etims.sign(w.uid))?.sig_state === 'pending') break;
    return { sigs: this.shop.signatures([...(body.sales ?? []).map((b: Row) => b.sale.uid), ...(body.waiting ?? [])].slice(0, 200)) };
  }
}
