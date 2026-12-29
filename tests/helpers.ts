import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { start, type Running } from '../server/main.ts';

export const uid = () => randomUUID();
export async function shopServer(x: { setup?: any; port?: number; dir?: string } = {}) {
  const dir = x.dir ?? mkdtempSync(join(tmpdir(), 'pos-'));
  const run = await start({ dir, web: join(import.meta.dirname, '../dist/web'), port: x.port ?? 0, host: '127.0.0.1', quiet: true });
  const c = client(run);
  if (x.setup !== null && !x.dir) {
    await c.post('/api/setup', { shop: 'Test Mart', country: 'KE', currency: 'KES', decimals: 2, locale: 'en-KE', language: 'en', owner: 'Amina', pin: '1234', ...x.setup });
    await c.login(1, '1234');
  }
  return { ...c, run, dir, app: run.service.app, stop: async (keep = false) => { await run.close(); if (!keep) rmSync(dir, { recursive: true, force: true }); } };
}
export function client(run: Pick<Running, 'url'>) {
  let cookie = '';
  const call = async (method: string, path: string, body?: any): Promise<{ status: number; data: any; headers: Headers }> => {
    const raw = typeof body === 'string';
    const r = await fetch(run.url + path, { method, headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}) }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await r.text();
    return { status: r.status, headers: r.headers, data: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
  };
  const ok = async (method: string, path: string, body?: any) => { const r = await call(method, path, body); if (r.status !== 200) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
  return { call, get: (p: string) => ok('GET', p), post: (p: string, b: any = {}) => ok('POST', p, b), put: (p: string, b: any) => ok('PUT', p, b), del: (p: string) => ok('DELETE', p), login: (id: number, pin: string) => ok('POST', '/api/login', { id, pin }) };
}
export type Shop = Awaited<ReturnType<typeof shopServer>>;
export async function addProduct(s: Shop, x: any = {}) { return s.post('/api/products', { name: 'Fresh milk 500ml', price: 6000, stock: 100_000, codes: [], ...x }); }
export async function sell(s: Pick<Shop, 'call'>, lines: any[], total: number, x: any = {}) {
  return s.call('POST', '/api/checkout', { uid: uid(), lines, total, payments: [{ method: 'cash', amount: total }], ...x });
}
export const until = async (fn: () => any, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('Waited too long for: ' + fn); await new Promise((r) => setTimeout(r, 50)); } };

/** Sends everything that is due, and returns once it is done, whether this call or the app's own timer did it. */
export const sendDue = (s: Pick<Shop, 'run' | 'app'>) => until(async () => { await s.run.service.jobs.run(); return !s.app.db.get('SELECT 1 FROM job WHERE due<=?', s.app.now()); });

/** Stands in for KRA in tests only. Checks what we send the way the real unit does, and refuses gaps in invoice numbers. */
export async function fakeKra() {
  const log: { path: string; body: any; headers: any }[] = [], items = new Set<string>();
  const k = { log, items, down: false, dropReply: false, refuse: '' as string, last: 0, tellsLast: false, stockLast: 0, url: '', close: () => server.close(), sales: () => log.filter((l) => /saveTrnsSalesOsdc|saveSales/.test(l.path)).map((l) => l.body), stock: () => log.filter((l) => /insertStockIO|saveStockItems/.test(l.path)).map((l) => l.body) };
  const server = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (k.down) return void req.socket.destroy();
    const body = JSON.parse(raw), path = req.url!, send = (resultCd: string, data: any = null, resultMsg = 'It is succeeded') => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ resultCd, resultMsg, resultDt: '20261228120000', data })); };
    log.push({ path, body, headers: req.headers });
    if (/selectInit/.test(path)) return send('000', { info: { tin: body.tin, taxprNm: 'TEST MART LTD', sdcId: 'KRACU0100000001', mrcNo: 'WIS01000150', cmcKey: 'secret-cmc-key', ...(k.tellsLast ? { lastSaleInvcNo: k.last } : {}) } });
    if (/saveItems?$/.test(path)) { items.add(body.itemCd); return send('000'); }
    if (/selectItem/.test(path)) return send('000', { itemClsList: [{ itemClsCd: '5013170000', itemClsNm: 'Milk', itemClsLvl: 4, taxTyCd: 'A', useYn: 'Y' }] });
    if (/saveTrnsSalesOsdc|saveSales/.test(path)) {
      if (k.refuse) { const m = k.refuse; k.refuse = ''; return send('910', null, m); }
      if (body.itemList.some((i: any) => !items.has(i.itemCd))) return send('910', null, 'Item is not registered');
      if (body.invcNo < k.last) return send('994', null, 'Overlapped data');
      if (body.invcNo !== k.last + 1 && body.invcNo !== k.last) return send('910', null, `Expected invoice ${k.last + 1}, got ${body.invcNo}`);
      if (k.dropReply) { k.dropReply = false; return void req.socket.destroy(); }
      k.last = body.invcNo;
      return send('000', /saveSales/.test(path) ? { rcptNo: k.last, totRcptNo: k.last, intrlData: 'GZGGIZLYTJSSD7YLYLGIIG6FCY', rcptSign: 'TQZMKL57AGBMSTPO', VSCURcptPbctDate: '20261228150405', sdcId: 'KRACU0400000009', mrcNo: 'W' }
        : { 'curRcptNo ': String(k.last), 'totRcptNo ': String(k.last), intrlData: 'EAHSAV6ECUUXSY6PCCJYAUP6MI', rcptSign: 'QUII27MATATSHFRB', sdcDateTime: '20261228150405' });
    }
    if (/insertStockIO|saveStockItems/.test(path) && body.sarNo <= k.stockLast) return send('994', null, 'Overlapped data');
    send('000');
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  k.url = `http://127.0.0.1:${(server.address() as any).port}`;
  return k;
}
/** Sends the app's KRA traffic to the simulated server. Everything else goes out normally. */
export function useKra(s: Shop, kra: { url: string }) { s.app.fetch = ((u: any, o: any) => fetch(String(u).replace(/^https:\/\/etims-api(-sbx)?\.kra\.go\.ke\/etims-api/, kra.url), o)) as any; }
export async function etimsShop(kra: Awaited<ReturnType<typeof fakeKra>>, x: any = {}) {
  const s = await shopServer();
  useKra(s, kra);
  await s.put('/api/settings', { etims: { ...s.app.settings.etims, itemClass: '5013170000', offline: x.offline ?? 'stop', taxable: x.taxable ?? 'inclusive' } });
  await s.post('/api/etims/activate', { pin: 'P051234567X', branch: '00', serial: 'DVC-1', unit: x.unit ?? 'oscu', env: 'sandbox', vscuUrl: kra.url });
  await s.post('/api/etims/on', { on: true });
  await s.post('/api/shift/open', { float: 100000 });
  return s;
}

/** Stands in for Ojo Sentinels in tests only. It answers the way the real one does, and like the real one it records a repeated sale twice. */
export async function fakeOjo(x: { store?: boolean; known?: string[] } = {}) {
  const o = { got: [] as any[], calls: 0, mode: 'up' as 'up' | 'cut' | 'busy' | 'broken' | 'gone' | 'page', locked: new Set<string>(), known: x.known, url: '', port: 0, close: () => { server.closeAllConnections(); server.close(); }, sales: () => o.got.filter((t) => t.kind !== 'cash_drop') };
  const one = (b: any) => {
    if (x.store === false || typeof b.amount !== 'number' || !b.cashier || !b.kind) return { status: 422, detail: '1 validation error for TransactionIn' };
    if (!['sale', 'refund', 'void', 'discount', 'cash_drop', 'payout'].includes(b.kind)) return { status: 422, detail: "kind must be one of ['cash_drop', 'discount', 'payout', 'refund', 'sale', 'void']" };
    if (o.locked.has(b.register_id)) return { status: 423, detail: `Register ${b.register_id} is locked` };
    o.got.push(b);
    const strange = o.known && (b.items ?? []).find((i: any) => !o.known!.includes(i.sku) && !o.known!.includes(i.barcode));
    return strange ? { status: 202, id: o.got.length, tx_status: 'held', detail: `Unregistered product(s): ${strange.sku}. Sale suspended pending owner review.` } : { status: 201, id: o.got.length, tx_status: 'completed' };
  };
  const server = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    o.calls++;
    const send = (code: number, b: any) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); };
    if (o.mode === 'busy') return send(503, { detail: 'busy' });
    if (o.mode === 'page') return void res.end('<html>Welcome to the wifi</html>');
    if (o.mode === 'gone' || req.url !== '/api/hooks/acme.k3secret/pos') return send(404, { detail: 'not found' });
    const list = JSON.parse(raw);
    if (o.mode === 'broken' && list.length) return send(500, { detail: 'Internal Server Error' });
    const results = list.map(one), recorded = results.filter((r: any) => r.status < 300).length;
    if (o.mode === 'cut' && list.length) return void req.socket.destroy();
    send(recorded || !results.length ? 200 : 422, { recorded, results });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  o.port = (server.address() as any).port; o.url = `http://127.0.0.1:${o.port}/api/hooks/acme.k3secret/pos`;
  return o;
}
/** Sends what is waiting for Ojo Sentinels now, without the pause that follows a failure. */
export const sendOjo = async (s: Pick<Shop, 'run'>) => { const o = s.run.service.ojo; await o.now; o.hurry(); await o.run(); };
