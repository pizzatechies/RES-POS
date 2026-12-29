import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const SCHEMA = `
CREATE TABLE meta(k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;
CREATE TABLE secret(k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;
CREATE TABLE category(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, color TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, rev INTEGER NOT NULL);
CREATE TABLE product(
  id INTEGER PRIMARY KEY, sku TEXT, name TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL DEFAULT 0, tax TEXT NOT NULL DEFAULT 'A',
  category_id INTEGER, unit TEXT NOT NULL DEFAULT '', weighed INTEGER NOT NULL DEFAULT 0, open_price INTEGER NOT NULL DEFAULT 0,
  track INTEGER NOT NULL DEFAULT 1, stock INTEGER NOT NULL DEFAULT 0, low INTEGER NOT NULL DEFAULT 0,
  promo INTEGER, promo_from INTEGER, promo_to INTEGER, active INTEGER NOT NULL DEFAULT 1, extra TEXT, kra TEXT, rev INTEGER NOT NULL);
CREATE UNIQUE INDEX product_sku ON product(sku) WHERE sku IS NOT NULL;
CREATE INDEX product_rev ON product(rev, id);
CREATE INDEX product_cat ON product(category_id, id) WHERE active = 1;
CREATE INDEX product_low ON product(id) WHERE active = 1 AND track = 1 AND low > 0 AND stock <= low;
CREATE TABLE barcode(code TEXT PRIMARY KEY, product_id INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX barcode_product ON barcode(product_id);
CREATE VIRTUAL TABLE product_fts USING fts5(name, sku, content='product', content_rowid='id', prefix='2 3', detail=none, tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER product_ai AFTER INSERT ON product WHEN new.active = 1 BEGIN INSERT INTO product_fts(rowid, name, sku) VALUES (new.id, new.name, new.sku); END;
CREATE TRIGGER product_au AFTER UPDATE OF name, sku, active ON product WHEN old.name IS NOT new.name OR old.sku IS NOT new.sku OR old.active <> new.active BEGIN
  INSERT INTO product_fts(product_fts, rowid, name, sku) SELECT 'delete', old.id, old.name, old.sku WHERE old.active = 1;
  INSERT INTO product_fts(rowid, name, sku) SELECT new.id, new.name, new.sku WHERE new.active = 1;
END;
CREATE TABLE customer(id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT, email TEXT, card TEXT, tax_pin TEXT, points INTEGER NOT NULL DEFAULT 0,
  balance INTEGER NOT NULL DEFAULT 0, credit_limit INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, rev INTEGER NOT NULL);
CREATE INDEX customer_rev ON customer(rev, id);
CREATE INDEX customer_phone ON customer(phone);
CREATE UNIQUE INDEX customer_card ON customer(card) WHERE card IS NOT NULL AND active = 1;
CREATE INDEX customer_name ON customer(name COLLATE NOCASE);
CREATE TABLE staff(id INTEGER PRIMARY KEY, name TEXT NOT NULL, pin TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, rev INTEGER NOT NULL);
CREATE TABLE sale(
  uid TEXT PRIMARY KEY, no TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, ref_uid TEXT, at INTEGER NOT NULL, till TEXT NOT NULL, staff_id INTEGER, staff_name TEXT,
  customer_id TEXT, customer_name TEXT, buyer_pin TEXT, subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, tax INTEGER NOT NULL, rounding INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL, cost INTEGER NOT NULL DEFAULT 0, taxes TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, shift_uid TEXT, reason TEXT, restock INTEGER NOT NULL DEFAULT 1, copies INTEGER NOT NULL DEFAULT 0,
  synced INTEGER NOT NULL DEFAULT 0, sig TEXT, sig_state TEXT NOT NULL DEFAULT 'none', sig_error TEXT, invc_no INTEGER);
CREATE INDEX sale_at ON sale(at);
CREATE INDEX sale_customer ON sale(customer_id, at) WHERE customer_id IS NOT NULL;
CREATE INDEX sale_shift ON sale(shift_uid);
CREATE INDEX sale_ref ON sale(ref_uid) WHERE ref_uid IS NOT NULL;
CREATE INDEX sale_unsynced ON sale(at) WHERE synced = 0;
CREATE INDEX sale_unsigned ON sale(at) WHERE sig_state IN ('pending', 'rejected');
CREATE TABLE sale_item(sale_uid TEXT NOT NULL, n INTEGER NOT NULL, product_id INTEGER, name TEXT NOT NULL, unit TEXT, price INTEGER NOT NULL, qty INTEGER NOT NULL, gross INTEGER NOT NULL,
  discount INTEGER NOT NULL, tax_code TEXT NOT NULL, tax INTEGER NOT NULL, total INTEGER NOT NULL, cost INTEGER NOT NULL DEFAULT 0, r_qty INTEGER NOT NULL DEFAULT 0, r_total INTEGER NOT NULL DEFAULT 0,
  r_tax INTEGER NOT NULL DEFAULT 0, r_gross INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(sale_uid, n)) WITHOUT ROWID;
CREATE TABLE payment(sale_uid TEXT NOT NULL, n INTEGER NOT NULL, method TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, tendered INTEGER, ref TEXT, PRIMARY KEY(sale_uid, n)) WITHOUT ROWID;
CREATE TABLE held(id TEXT PRIMARY KEY, label TEXT NOT NULL, at INTEGER NOT NULL, staff_name TEXT, cart TEXT NOT NULL);
CREATE TABLE shift(uid TEXT PRIMARY KEY, till TEXT NOT NULL, staff_name TEXT, opened INTEGER NOT NULL, closed INTEGER, float INTEGER NOT NULL, counted INTEGER, report TEXT, synced INTEGER NOT NULL DEFAULT 0);
CREATE TABLE cash_move(uid TEXT PRIMARY KEY, shift_uid TEXT NOT NULL, at INTEGER NOT NULL, amount INTEGER NOT NULL, reason TEXT, staff_name TEXT, synced INTEGER NOT NULL DEFAULT 0);
CREATE TABLE stock_move(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT, cost INTEGER, supplier TEXT, note TEXT, staff_name TEXT);
CREATE INDEX stock_move_product ON stock_move(product_id, id);
CREATE TABLE points_move(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, customer_id TEXT NOT NULL, points INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT);
CREATE TABLE account_move(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, customer_id TEXT NOT NULL, amount INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT, method TEXT, staff_name TEXT);
CREATE INDEX account_move_customer ON account_move(customer_id, id);
CREATE TABLE expense(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, category TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT, staff_name TEXT);
CREATE INDEX expense_at ON expense(at);
CREATE TABLE job(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, uid TEXT NOT NULL, payload TEXT NOT NULL, due INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, error TEXT, UNIQUE(kind, uid));
CREATE TABLE till(id INTEGER PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, token TEXT NOT NULL, seen INTEGER, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE kra_class(code TEXT PRIMARY KEY, name TEXT NOT NULL, level INTEGER, tax TEXT) WITHOUT ROWID;
`;

/** What the restaurant side adds. Runs on new data and on data from Pizza POS, whose sales and products stay as they are. */
const RESTAURANT = `
ALTER TABLE product ADD COLUMN sold INTEGER NOT NULL DEFAULT 1;
ALTER TABLE product ADD COLUMN station TEXT;
ALTER TABLE product ADD COLUMN choices TEXT;
ALTER TABLE product ADD COLUMN recipe TEXT;
CREATE INDEX product_station ON product(station) WHERE station IS NOT NULL;
CREATE INDEX product_recipe ON product(id) WHERE recipe IS NOT NULL;
CREATE TABLE choice(id INTEGER PRIMARY KEY, name TEXT NOT NULL, min INTEGER NOT NULL DEFAULT 0, max INTEGER NOT NULL DEFAULT 1, options TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, rev INTEGER NOT NULL);
ALTER TABLE sale ADD COLUMN order_uid TEXT;
ALTER TABLE sale ADD COLUMN dining TEXT;
ALTER TABLE sale ADD COLUMN tip INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sale ADD COLUMN tip_kind TEXT;
ALTER TABLE sale ADD COLUMN tip_label TEXT;
CREATE INDEX sale_order ON sale(order_uid) WHERE order_uid IS NOT NULL;
ALTER TABLE sale_item ADD COLUMN mods TEXT;
ALTER TABLE sale_item ADD COLUMN note TEXT;
ALTER TABLE sale_item ADD COLUMN uses TEXT;
ALTER TABLE sale_item ADD COLUMN order_item TEXT;
CREATE TABLE orders(uid TEXT PRIMARY KEY, no TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', table_id TEXT, table_name TEXT, guests INTEGER, customer_id TEXT, name TEXT, phone TEXT, address TEXT, note TEXT,
  opened INTEGER NOT NULL, billed INTEGER, closed INTEGER, handed INTEGER, staff_id INTEGER, staff_name TEXT, disc TEXT, service INTEGER, cut_paid INTEGER NOT NULL DEFAULT 0, service_paid INTEGER NOT NULL DEFAULT 0, paying TEXT, reason TEXT);
CREATE UNIQUE INDEX orders_table ON orders(table_id) WHERE state = 'open' AND table_id IS NOT NULL;
CREATE INDEX orders_state ON orders(state, handed);
CREATE INDEX orders_opened ON orders(opened);
CREATE TABLE order_item(uid TEXT PRIMARY KEY, order_uid TEXT NOT NULL, n INTEGER NOT NULL, product_id INTEGER NOT NULL, name TEXT NOT NULL, unit TEXT, price INTEGER NOT NULL, qty INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, tax TEXT NOT NULL, disc TEXT,
  mods TEXT, note TEXT, station TEXT, ticket TEXT, state TEXT NOT NULL DEFAULT 'new', added INTEGER NOT NULL, sent INTEGER, ready INTEGER, served INTEGER, voided INTEGER, reason TEXT, void_by TEXT, staff_name TEXT);
CREATE INDEX order_item_order ON order_item(order_uid, n);
CREATE INDEX order_item_state ON order_item(state, sent);
CREATE INDEX order_item_ready ON order_item(ready) WHERE ready IS NOT NULL;
CREATE INDEX order_item_voided ON order_item(voided) WHERE voided IS NOT NULL;
`;

/** What Ojo Sentinels has been told, and what it still has to be told. */
const OJO = `
CREATE TABLE ojo(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, state TEXT NOT NULL, got TEXT, note TEXT, tries INTEGER NOT NULL DEFAULT 0, at INTEGER);
CREATE INDEX ojo_open ON ojo(state, id) WHERE state <> 'sent';
`;

export type Row = Record<string, any>;

export class Db {
  raw: DatabaseSync;
  file: string;
  private cache = new Map<string, StatementSync>();
  private depth = 0;

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'pos.db');
    const restore = join(dir, 'restore.db');
    let kept = '';
    if (existsSync(restore)) {
      // A restore chosen in Settings is swapped in before the database opens. The old file is kept beside it.
      kept = join(dir, `before-restore-${Date.now()}.db`);
      for (const x of ['', '-wal']) if (existsSync(this.file + x)) renameSync(this.file + x, kept + x);
      rmSync(`${this.file}-shm`, { force: true });
      renameSync(restore, this.file);
    }
    this.raw = new DatabaseSync(this.file);
    // FULL: a finished sale survives a power cut.
    this.raw.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA cache_size=-65536; PRAGMA temp_store=MEMORY; PRAGMA busy_timeout=5000;');
    const version = (this.raw.prepare('PRAGMA user_version').get() as Row).user_version;
    if (version < 3) this.raw.exec(`BEGIN; ${version ? '' : SCHEMA} ${version < 2 ? RESTAURANT : ''} ${OJO} PRAGMA user_version=3; COMMIT;`);
    else if (version > 3) throw new Error('This data was saved by a newer version of Pizza RES-POS. Update the app to open it.');
    this.raw.exec("CREATE VIRTUAL TABLE temp.product_words USING fts5vocab('main', 'product_fts', 'row')");
    if (kept) this.wentBack(kept);
  }
  /** After a restore: numbers already printed or sent to KRA are never used again, nothing is reported to Ojo Sentinels twice, and tills are told to compare everything. */
  private wentBack(kept: string) {
    const old: Row = {}, told: Row[] = [];
    try {
      const db = new DatabaseSync(kept);
      for (const r of db.prepare("SELECT k,v FROM meta WHERE k IN ('receipt','till','kraInvoice','kraStock','settings')").all() as Row[]) old[r.k] = JSON.parse(r.v);
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='ojo'").get()) told.push(...db.prepare("SELECT uid,state,got,note,at FROM ojo WHERE state<>'waiting' ORDER BY id").all() as Row[]);
      db.close();
    } catch { /* A missing or damaged old file is a good reason to restore. */ }
    const unit = (s: any) => JSON.stringify([s?.etims?.pin, s?.etims?.branch, s?.etims?.env]), same = unit(old.settings) === unit(this.meta('settings'));
    this.tx(() => {
      for (const k of ['receipt', 'till', ...(same ? ['kraInvoice', 'kraStock'] : [])]) if (old[k] > this.meta(k, 0)) this.setMeta(k, old[k]);
      for (const r of told) this.insert('ojo', { ...r, state: r.state === 'sending' ? 'unsure' : r.state }, 'INSERT OR REPLACE');
      this.setMeta('restored', Date.now());
      this.setMeta('epoch', randomUUID());
    });
  }
  private st(sql: string) {
    let s = this.cache.get(sql);
    if (!s) this.cache.set(sql, (s = this.raw.prepare(sql)));
    return s;
  }
  all(sql: string, ...p: any[]): Row[] { return this.st(sql).all(...p) as Row[]; }
  get(sql: string, ...p: any[]): Row | undefined { return this.st(sql).get(...p) as Row | undefined; }
  run(sql: string, ...p: any[]) { return this.st(sql).run(...p); }
  insert(table: string, row: Row, mode = 'INSERT') {
    const keys = Object.keys(row);
    return this.run(`${mode} INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, ...keys.map((k) => plain(row[k])));
  }
  update(table: string, id: any, row: Row, key = 'id') {
    const keys = Object.keys(row);
    if (keys.length) this.run(`UPDATE ${table} SET ${keys.map((k) => `${k}=?`).join(',')} WHERE ${key}=?`, ...keys.map((k) => plain(row[k])), id);
  }
  tx<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.raw.exec('BEGIN IMMEDIATE');
    this.depth++;
    try {
      const out = fn();
      this.raw.exec('COMMIT');
      return out;
    } catch (e) {
      this.raw.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }
  meta<T = any>(k: string, fallback?: T): T { const r = this.get('SELECT v FROM meta WHERE k=?', k); return r ? JSON.parse(r.v) : (fallback as T); }
  setMeta(k: string, v: unknown) { this.run('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); }
  /** Next value of a named counter. Call inside a transaction with the row that uses it. */
  next(k: string): number { const n = (this.meta<number>(k, 0) ?? 0) + 1; this.setMeta(k, n); return n; }
  rev() { return this.next('rev'); }
  secret(k: string): string { return this.get('SELECT v FROM secret WHERE k=?', k)?.v ?? ''; }
  setSecret(k: string, v: string) { this.run('INSERT INTO secret(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); }
  close() { this.cache.clear(); this.raw.close(); }
}
const plain = (v: any) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
