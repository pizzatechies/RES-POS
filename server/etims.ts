// KRA eTIMS. Field names, codes and paths follow the OSCU and VSCU specifications v2.0 (April 2023).
import type { Row } from './db.ts';
import { type App, fail } from './app.ts';
import { getSale } from './sales.ts';
import { addJob } from './jobs.ts';
import { codesOf } from './products.ts';

const PATHS = {
  oscu: { init: '/selectInitOsdcInfo', item: '/saveItem', sale: '/saveTrnsSalesOsdc', stock: '/insertStockIO', master: '/saveStockMaster', classes: '/selectItemClsList' },
  vscu: { init: '/initializer/selectInitInfo', item: '/items/saveItems', sale: '/trnsSales/saveSales', stock: '/stock/saveStockItems', master: '/stockMaster/saveStockMaster', classes: '/itemClass/selectItemsClass' },
};
const OSCU = { production: 'https://etims-api.kra.go.ke/etims-api', sandbox: 'https://etims-api-sbx.kra.go.ke/etims-api' };
const RECEIPT = { production: 'https://etims.kra.go.ke', sandbox: 'https://etims-sbx.kra.go.ke' };

export class KraError extends Error {
  offline: boolean; code: string;
  constructor(message: string, offline: boolean, code = '') { super(message); this.offline = offline; this.code = code; }
}
/** yyyyMMddHHmmss in Kenyan time (UTC+3 all year). */
export const kraTime = (ms: number) => new Date(ms + 3 * 3600_000).toISOString().replace(/\D/g, '').slice(0, 14);
export const dashes = (s: string) => s.replace(/(.{4})(?=.)/g, '$1-');

export class Etims {
  app: App;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(app: App) { this.app = app; }
  get cfg() { return this.app.settings.etims; }
  get on() { return this.cfg.on; }

  private async call(name: keyof typeof PATHS.oscu, body: Row, cfg = this.cfg): Promise<Row> {
    const base = cfg.unit === 'vscu' ? cfg.vscuUrl.replace(/\/+$/, '') : OSCU[cfg.env];
    const key = cfg.unit === 'oscu' && name !== 'init' ? { cmcKey: this.app.db.secret('cmcKey') } : {};
    const id = { tin: cfg.pin, bhfId: cfg.branch, ...key };
    let r: Row;
    try {
      const res = await this.app.fetch(base + PATHS[cfg.unit][name], { method: 'POST', headers: { 'Content-Type': 'application/json', ...(name === 'init' ? {} : (id as Record<string, string>)) }, body: JSON.stringify({ ...id, ...body }), signal: AbortSignal.timeout(12_000) });
      if (res.status >= 500) throw new Error(`status ${res.status}`);
      r = (await res.json()) as Row;
    } catch {
      this.app.status.etims = { ok: false, at: this.app.now(), error: cfg.unit === 'vscu' ? 'The VSCU program is not answering.' : 'KRA is not answering.' };
      throw new KraError(this.app.status.etims.error, true);
    }
    this.app.status.etims = { ok: true, at: this.app.now() };
    if (r.resultCd !== '000') throw new KraError(`KRA replied: ${r.resultMsg ?? 'unknown error'} (${r.resultCd})`, r.resultCd === '894', String(r.resultCd));
    return r.data ?? {};
  }

  /** Activates this shop's unit with KRA and stores the key KRA issues. */
  async activate(input: Partial<typeof this.cfg> & { lastInvoice?: number }) {
    const db = this.app.db, { lastInvoice, ...form } = input;
    const s = this.app.settings, cfg = { ...this.cfg, ...form, on: this.cfg.on, pin: (input.pin ?? this.cfg.pin).trim().toUpperCase() };
    if (!/^[A-Z]\d{9}[A-Z]$/.test(cfg.pin)) fail('A KRA PIN is a letter, nine digits and a letter, like A123456789Z.');
    if (!/^\d{2}$/.test(cfg.branch)) fail('The branch number is two digits. The head office is 00.');
    if (!cfg.serial.trim()) fail('Enter the device serial number registered with KRA.');
    if (s.currency !== 'KES' || s.decimals !== 2) fail('eTIMS needs the currency set to Kenyan shillings with two decimals.');
    if (!s.taxInclusive || s.taxes.some((t) => !/^[A-E]$/.test(t.code))) fail('eTIMS needs prices that include tax and the KRA tax labels A to E. Load them in Money and tax.');
    const moved = !this.cfg.ready || (['pin', 'branch', 'env'] as const).some((k) => this.cfg[k] !== cfg[k]);
    if (moved && this.cfg.ready) {
      if (db.get("SELECT 1 FROM sale WHERE sig_state='signed' AND sig NOT LIKE '%etims-sbx%'")) fail('This shop already has live tax receipts for this PIN and branch. Use a fresh installation for a new taxpayer, a new branch or testing.');
      if (db.get("SELECT 1 FROM sale WHERE sig_state='pending'")) fail('Some sales are still waiting for KRA. Change this once they are signed.', 409);
    }
    const data = await this.call('init', { dvcSrlNo: cfg.serial.trim() }, cfg).catch((e) => fail(e.message, 502));
    const info = data!.info ?? data;
    if (cfg.unit === 'oscu') {
      if (!info.cmcKey) fail('KRA answered without a communication key. Check the device serial number.', 502);
      db.setSecret('cmcKey', info.cmcKey);
    }
    // Numbering carries on from the last invoice KRA holds (TIS specification 6.3), and never goes backwards.
    const last = Math.max(Number(info.lastSaleInvcNo) || 0, Number.isSafeInteger(lastInvoice) ? lastInvoice! : 0, moved ? 0 : db.meta('kraInvoice', 0));
    db.tx(() => {
      db.setMeta('kraInvoice', last);
      if (!moved) return;
      // Nothing from testing, or from another PIN, may reach the new unit.
      db.setMeta('kraStock', 0);
      db.run("UPDATE product SET kra=json_set(kra,'$.sent',json('false')) WHERE kra IS NOT NULL");
      db.run("DELETE FROM job WHERE kind='kra-stock'");
      db.run("UPDATE sale SET sig_state='none', sig_error=NULL WHERE sig_state='rejected'");
    });
    this.app.saveSettings({ etims: { ...cfg, ready: true, cuId: info.sdcId ?? info.sdicId ?? cfg.cuId, taxpayer: info.taxprNm ?? cfg.taxpayer } });
    return this.cfg;
  }
  turnOn(on: boolean) {
    if (on && !this.cfg.ready) fail('Activate the unit with KRA first.');
    if (on && !this.cfg.itemClass) fail('Choose a default KRA item class first.');
    if (!on && this.app.db.get("SELECT 1 FROM sale WHERE sig_state='pending'")) fail('Some sales are still waiting for KRA. Turn eTIMS off once they are signed.', 409);
    this.app.saveSettings({ etims: { ...this.cfg, on } });
  }
  async loadClasses() {
    const list: Row[] = (await this.call('classes', { lastReqDt: '20180101000000' }).catch((e) => fail(e.message, 502)))!.itemClsList ?? [];
    this.app.db.tx(() => { for (const c of list) this.app.db.insert('kra_class', { code: c.itemClsCd, name: c.itemClsNm, level: c.itemClsLvl, tax: c.taxTyCd }, 'INSERT OR REPLACE'); });
    return list.length;
  }

  private async register(productId: number): Promise<Row> {
    const db = this.app.db, p = db.get('SELECT * FROM product WHERE id=?', productId);
    if (!p) throw new KraError('A product on this sale has been removed.', false);
    const k: Row = { type: '2', origin: 'KE', pkg: 'NT', unit: p.weighed ? 'KG' : 'U', cls: this.cfg.itemClass, ...(p.kra ? JSON.parse(p.kra) : {}) };
    if (k.sent) return k;
    const prefix = `${k.origin}${k.type}${k.pkg}${k.unit}`;
    if (!k.code?.startsWith(prefix)) k.code = prefix + String(db.tx(() => db.next('kraItem'))).padStart(7, '0');
    try {
      await this.call('item', {
        itemCd: k.code, itemClsCd: k.cls || this.cfg.itemClass, itemTyCd: k.type, itemNm: p.name.slice(0, 200), itemStdNm: null, orgnNatCd: k.origin, pkgUnitCd: k.pkg, qtyUnitCd: k.unit, taxTyCd: p.tax,
        btchNo: null, bcd: codesOf(this.app, p.id)[0]?.slice(0, 20) ?? null, dftPrc: p.price / 100, grpPrcL1: null, grpPrcL2: null, grpPrcL3: null, grpPrcL4: null, grpPrcL5: null, addInfo: null, sftyQty: null,
        isrcAplcbYn: 'N', useYn: 'Y', ...by('POS', 'Pizza RES-POS'),
      });
    } catch (e) {
      if (!(e instanceof KraError) || e.code !== '994') throw e; // 994: KRA already has this item.
    }
    k.sent = true;
    db.run('UPDATE product SET kra=? WHERE id=?', JSON.stringify(k), p.id);
    return k;
  }

  private async payload(sale: Row, invcNo: number): Promise<Row> {
    const amt = (minor: number) => Number((minor / 100).toFixed(2)), base = (t: { total: number; tax: number }) => (this.cfg.taxable === 'net' ? t.total - t.tax : t.total);
    const items: Row[] = [];
    for (const i of sale.items) {
      const k = await this.register(i.product_id), qty = Math.max(0.01, Number((i.qty / 1000).toFixed(2)));
      items.push({
        itemSeq: items.length + 1, itemCd: k.code, itemClsCd: k.cls, itemNm: i.name.slice(0, 200), bcd: codesOf(this.app, i.product_id)[0]?.slice(0, 20) ?? null, pkgUnitCd: k.pkg, pkg: qty, qtyUnitCd: k.unit, qty,
        prc: amt(i.price), splyAmt: amt(i.gross), dcRt: i.gross ? Number(((i.discount / i.gross) * 100).toFixed(2)) : 0, dcAmt: amt(i.discount), isrccCd: null, isrccNm: null, isrcRt: null, isrcAmt: null,
        taxTyCd: i.tax_code, taxblAmt: amt(base(i)), taxAmt: amt(i.tax), totAmt: amt(i.total),
      });
    }
    const at = kraTime(sale.at), refund = sale.kind === 'refund', by5: Row = {};
    for (const c of ['A', 'B', 'C', 'D', 'E']) {
      const t = sale.taxes.find((x: Row) => x.code === c);
      by5[`taxblAmt${c}`] = t ? amt(this.cfg.taxable === 'net' ? t.taxable : t.taxable + t.tax) : 0;
      by5[`taxRt${c}`] = t?.rate ?? this.app.settings.taxes.find((x) => x.code === c)?.rate ?? 0;
      by5[`taxAmt${c}`] = t ? amt(t.tax) : 0;
    }
    return {
      trdInvcNo: sale.no, invcNo, orgInvcNo: refund ? sale.original?.invc_no ?? 0 : 0, custTin: sale.buyer_pin, custNm: sale.customer_name?.slice(0, 60) ?? null, salesTyCd: 'N', rcptTyCd: refund ? 'R' : 'S',
      pmtTyCd: payCode(sale.payments), salesSttsCd: '02', cfmDt: at, salesDt: at.slice(0, 8), stockRlsDt: at, cnclReqDt: null, cnclDt: null, rfdDt: refund ? at : null, rfdRsnCd: refund ? sale.reason.split('|')[0] : null,
      totItemCnt: items.length, ...by5, totTaxblAmt: amt(base(sale as any)), totTaxAmt: amt(sale.tax), totAmt: amt(sale.total), prchrAcptcYn: 'N', remark: refund ? sale.reason.split('|')[1]?.slice(0, 400) : null,
      ...by(String(sale.staff_id ?? 0), sale.staff_name ?? 'POS'),
      receipt: {
        custTin: sale.buyer_pin, custMblNo: sale.customer?.phone?.slice(0, 20) ?? null, ...(this.cfg.unit === 'vscu' ? { rptNo: this.app.db.meta('z', 0) + 1 } : {}), rcptPbctDt: at, trdeNm: this.app.settings.shop.name.slice(0, 20),
        adrs: this.app.settings.shop.address.slice(0, 200) || null, topMsg: this.app.settings.receipt.header.slice(0, 20) || null, btmMsg: this.app.settings.receipt.footer.slice(0, 20) || null, prchrAcptcYn: 'N',
      },
      itemList: items,
    };
  }

  /** Signs waiting sales strictly in order, one at a time, so KRA invoice numbers have no gaps. */
  private async work(only?: string) {
    const db = this.app.db;
    for (;;) {
      const next = db.get("SELECT uid FROM sale WHERE sig_state='pending' ORDER BY (invc_no IS NULL), at, no LIMIT 1");
      if (!next) return;
      const sale = getSale(this.app, next.uid)!;
      let invcNo: number | null = sale.invc_no;
      const retried = invcNo !== null;
      try {
        if (invcNo === null) {
          await this.payload(sale, 0); // Registers items first, so a problem with one does not use up a number.
          invcNo = db.tx(() => { const n = db.next('kraInvoice'); db.update('sale', sale.uid, { invc_no: n }, 'uid'); return n; });
        }
        const d: Row = Object.fromEntries(Object.entries(await this.call('sale', await this.payload(sale, invcNo))).map(([k, v]) => [k.trim().toLowerCase(), v]));
        const sign = String(d.rcptsign ?? ''), cuId = d.sdcid ?? this.cfg.cuId;
        if (!sign) throw new KraError('KRA answered without a receipt signature.', false, 'nosig');
        const sig = {
          cuId, rcptNo: Number(d.currcptno ?? d.rcptno), totNo: Number(d.totrcptno), internal: String(d.intrldata ?? ''), sign, at: String(d.sdcdatetime ?? d.vscurcptpbctdate ?? d.vsdcrcptpbctdate ?? kraTime(sale.at)),
          qr: `${RECEIPT[this.cfg.env]}/common/link/etims/receipt/indexEtimsReceiptData?Data=${this.cfg.pin}${this.cfg.branch}${sign}`,
        };
        db.tx(() => {
          db.update('sale', sale.uid, { sig, sig_state: 'signed', sig_error: null }, 'uid');
          addJob(this.app, 'kra-stock', sale.uid, { saleUid: sale.uid });
        });
      } catch (e) {
        if (!(e instanceof KraError)) throw e;
        db.update('sale', sale.uid, { sig_error: e.message }, 'uid');
        if (e.offline) throw e;
        db.tx(() => {
          // A clear refusal gives the number back. 994 after a lost reply means KRA kept our invoice, so its number stays used.
          const kept = invcNo !== null && (e.code === 'nosig' || (e.code === '994' && retried));
          if (invcNo !== null && !kept) db.setMeta('kraInvoice', invcNo - 1);
          db.update('sale', sale.uid, { sig_state: 'rejected', invc_no: kept ? invcNo : null, ...(e.code !== '994' ? {} : { sig_error: kept ? `KRA already has invoice ${invcNo}, but its signature never arrived. Ask KRA eTIMS support for it.` : `KRA already has an invoice ${invcNo}. In Settings, eTIMS, enter the last invoice number KRA has, then send this sale again.` }) }, 'uid');
        });
      }
      if (sale.uid === only) return;
    }
  }
  private inOrder<T>(fn: () => Promise<T>): Promise<T> { const p = this.queue.then(fn, fn); this.queue = p.catch(() => {}); return p; }
  /** Tries to get a signature. Never throws for KRA problems: the sale simply stays waiting. */
  async sign(uid: string) {
    await this.inOrder(() => this.work(uid)).catch((e) => { if (!(e instanceof KraError)) throw e; });
    return getSale(this.app, uid);
  }
  retry(uid: string) {
    this.app.db.run("UPDATE sale SET sig_state='pending' WHERE uid=? AND sig_state='rejected' AND invc_no IS NULL", uid);
    return this.sign(uid);
  }
  async flush() { if (this.on && this.app.db.get("SELECT 1 FROM sale WHERE sig_state='pending'")) await this.inOrder(() => this.work()); }
  /** Called before a sale starts. In "stop" mode a waiting sale blocks the till until KRA signs it. */
  async ready() {
    if (!this.on || this.cfg.offline !== 'stop') return;
    await this.flush().catch((e) => fail(`${e.message} Tax receipts cannot be issued, so sales are paused. Trying again automatically.`, 503, { etims: true }));
  }

  /** Reports stock changes to KRA: sales, returns, deliveries and corrections. */
  async stock(job: Row) {
    const db = this.app.db, amt = (m: number) => Number((m / 100).toFixed(2));
    const sale = job.saleUid ? getSale(this.app, job.saleUid) : null;
    const lines: Row[] = sale ? sale.items : job.lines.map((l: Row) => {
      const p = db.get('SELECT * FROM product WHERE id=?', l.productId)!, rate = this.app.settings.taxes.find((t) => t.code === p.tax)?.rate ?? 0;
      const total = Math.round((l.cost ?? p.cost) * Math.abs(l.qty) / 1000);
      return { product_id: p.id, name: p.name, price: l.cost ?? p.cost, qty: Math.abs(l.qty), gross: total, discount: 0, tax_code: p.tax, tax: Math.round((total * rate) / (100 + rate)), total };
    });
    const type = sale ? (sale.kind === 'refund' ? '03' : '11') : job.type, items: Row[] = [];
    for (const i of [...lines]) {
      const k = await this.register(i.product_id), qty = Math.max(0.01, Number((i.qty / 1000).toFixed(2)));
      if (k.type === '3') { lines.splice(lines.indexOf(i), 1); continue; } // A service, such as a service charge, is never in stock.
      items.push({ itemSeq: items.length + 1, itemCd: k.code, itemClsCd: k.cls, itemNm: i.name.slice(0, 200), bcd: null, pkgUnitCd: k.pkg, pkg: qty, qtyUnitCd: k.unit, qty, itemExprDt: null, prc: amt(i.price), splyAmt: amt(i.gross), totDcAmt: amt(i.discount), taxblAmt: amt(this.cfg.taxable === 'net' ? i.total - i.tax : i.total), taxTyCd: i.tax_code, taxAmt: amt(i.tax), totAmt: amt(i.total) });
    }
    if (!items.length) return;
    const sum = (k: string) => Number(items.reduce((a, i) => a + i[k], 0).toFixed(2)), who = by('POS', sale?.staff_name ?? job.staff ?? 'POS');
    for (let step = 1; ; step *= 2) {
      const again = job.sarNo !== undefined;
      if (!again) db.tx(() => { job.sarNo = db.meta('kraStock', 0) + step; db.setMeta('kraStock', job.sarNo); });
      try {
        await this.call('stock', { sarNo: job.sarNo, orgSarNo: 0, regTyCd: 'M', custTin: null, custNm: null, custBhfId: null, sarTyCd: type, ocrnDt: kraTime(sale?.at ?? job.at).slice(0, 8), totItemCnt: items.length, totTaxblAmt: sum('taxblAmt'), totTaxAmt: sum('taxAmt'), totAmt: sum('totAmt'), remark: null, ...who, itemList: items });
        break;
      } catch (e) {
        if (!(e instanceof KraError) || e.code !== '994') throw e;
        if (again) break; // KRA saved it the first time and only the reply was lost.
        if (step > 1e6) throw e;
        delete job.sarNo; // Used by an earlier installation, so step past it.
      }
    }
    for (const i of lines) {
      const p = db.get('SELECT stock,kra FROM product WHERE id=?', i.product_id)!;
      await this.call('master', { itemCd: JSON.parse(p.kra).code, rsdQty: Math.max(0, Number((p.stock / 1000).toFixed(2))), ...who });
    }
  }
}
const by = (id: string, name: string) => ({ regrId: id.slice(0, 20), regrNm: name.slice(0, 60), modrId: id.slice(0, 20), modrNm: name.slice(0, 60) });
const CODES: Record<string, string> = { cash: '01', account: '02', card: '05', mobile: '06', points: '07', other: '07' };
function payCode(pays: Row[]) {
  const kinds = new Set(pays.map((p) => p.kind));
  if (kinds.size === 2 && kinds.has('cash') && kinds.has('account')) return '03';
  return CODES[[...pays].sort((a, b) => b.amount - a.amount)[0]?.kind] ?? '07';
}
