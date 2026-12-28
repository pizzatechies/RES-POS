import { useEffect, useRef, useState } from 'react';
import { qtyText, toQty } from '../../shared/format.ts';
import { buildReceipt } from '../../shared/receipt.ts';
import { api, Check, Dialog, Failed, Field, newId, useCore, useLoad, type Row } from './core.tsx';
import { Paper, printSale, shareLink } from './Receipt.tsx';
import { Finished } from './Pay.tsx';
import { useScan } from './scan.ts';

/** KRA's refund reasons (OSCU specification 4.16). */
const KRA_REASONS: [string, string][] = [['06', 'Customer returned the goods'], ['01', 'Missing quantity'], ['03', 'Damaged'], ['04', 'Wasted'], ['02', 'Missing data'], ['05', 'Raw material shortage'], ['07', 'Wrong customer PIN'], ['08', 'Wrong customer name'], ['09', 'Wrong amount or price'], ['10', 'Wrong quantity'], ['11', 'Wrong items'], ['12', 'Wrong tax type'], ['13', 'Other']];
export const State = ({ s }: { s: Row }) => { const { t } = useCore(); return s.sig_state === 'pending' ? <span className="tag bad">{t('Waiting for KRA')}</span> : s.sig_state === 'rejected' ? <span className="tag bad">{t('KRA refused')}</span> : s.sig_state === 'signed' ? <span className="tag good">{t('KRA signed')}</span> : null; };

export function Sales() {
  const { t, plain, s, attempt } = useCore(), [q, setQ] = useState(''), [rows, setRows] = useState<Row[] | null>(null), [more, setMore] = useState(false), [open, setOpen] = useState<string | null>(null), turn = useRef(0);
  const load = async (before = 0) => { const n = ++turn.current, r = await attempt(() => api<Row[]>('GET', `/api/sales?q=${encodeURIComponent(q)}${before ? `&before=${before}` : ''}`)); if (r && n === turn.current) { setRows((old) => (before ? [...(old ?? []), ...r] : r)); setMore(r.length === 50); } };
  useScan(({ code }) => setQ(code));
  useEffect(() => { const d = setTimeout(() => void load(), 150); return () => clearTimeout(d); }, [q]);
  return <div className="page">
    <div className="bar"><h1 className="grow">{t('Sales')}</h1><input className="bare" style={{ width: 'min(360px, 100%)' }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Receipt number, customer or payment code')} aria-label={t('Find a sale')} /></div>
    <div className="table"><table><thead><tr><th>{t('Receipt')}</th><th>{t('Time')}</th><th>{t('Served by')}</th><th>{t('Paid with')}</th><th /><th className="r">{t('Total')}</th></tr></thead>
      <tbody>{rows?.map((r) => <tr key={r.uid} className="tap" onClick={() => setOpen(r.uid)}><td><button className="name num">{r.no}</button>{r.customer_name && <div className="soft">{r.customer_name}</div>}</td><td className="num">{new Date(r.at).toLocaleString(s.locale, { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{r.staff_name}</td><td>{r.paid}</td><td>{r.kind === 'refund' && <span className="tag">{t('Refund')}</span>} <State s={r} /></td><td className="r"><b>{r.kind === 'refund' ? '−' : ''}{plain(r.total)}</b></td></tr>)}</tbody></table>
      {rows && !rows.length && <div className="empty">{q ? t('No sale matches that.') : t('Sales will be listed here.')}</div>}</div>
    {more && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => load(rows!.at(-1)!.at)}>{t('Show older sales')}</button>}
    {open && <SaleDialog uid={open} onClose={() => { setOpen(null); void load(); }} />}
  </div>;
}

function SaleDialog({ uid, onClose }: { uid: string; onClose: () => void }) {
  const core = useCore(), { t, s, attempt } = core, sale = useLoad<Row>(`/api/receipt/${encodeURIComponent(uid)}`), [back, setBack] = useState(false), x = sale.data;
  if (back && x) return <RefundDialog sale={x} onClose={onClose} />;
  const held = x && x.sig_state !== 'none' && x.sig_state !== 'signed';
  return <Dialog title={x?.no ?? ''} onClose={onClose} width={460}>
    {sale.error && <Failed error={sale.error} />}
    {x && <>
      <div className="bar">{!held && <button className="btn main" onClick={() => printSale(x, core)}>{t('Print')}</button>}{!held && <a className="btn" target="_blank" rel="noopener" href={shareLink(x, core)}>WhatsApp</a>}{x.kind === 'sale' && !held && <button className="btn" onClick={() => setBack(true)}>{t('Refund')}</button>}
        {held && <button className="btn main" onClick={() => attempt(async () => sale.setData(await api('POST', `/api/etims/sign/${x.uid}`)))}>{t('Send to KRA again')}</button>}</div>
      {x.sig_error && held && <p className="note bad">{x.sig_error}</p>}
      {x.refunds.map((r: Row) => <p className="note" key={r.uid}>{t('Refunded on receipt')} {r.no}: {core.cash(r.total)}</p>)}
      <Paper blocks={buildReceipt(x, s, t, x.copies > 0)} s={s} />
    </>}
  </Dialog>;
}

export function RefundDialog({ sale: given, onClose }: { sale?: Row; onClose: () => void }) {
  const core = useCore(), { t, s, plain, cash, attempt, miss } = core, [sale, setSale] = useState<Row | null>(given ?? null), [q, setQ] = useState(''), [qty, setQty] = useState<Record<number, string>>({}), [method, setMethod] = useState<string>(), [reason, setReason] = useState(''), [kra, setKra] = useState('06'), [put, setPut] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [done, setDone] = useState<Row | null>(null), id = useRef(newId());
  const look = async (no: string) => { const r = await attempt(() => api('GET', `/api/receipt/${encodeURIComponent(no)}`)); if (r) setSale(r); };
  // First the receipt is scanned, then each item that comes back.
  useScan(async ({ code }) => {
    if (!sale) return void look(code);
    const r = await api('GET', `/api/scan/${encodeURIComponent(code)}`).catch(() => null), n = r?.qty ?? 1000, of = (i: Row) => toQty(qty[i.n] ?? '') ?? 0, i = r && sale.items.find((i: Row) => i.product_id === r.product.id && of(i) + n <= i.qty - i.r_qty);
    if (i) setQty((q) => ({ ...q, [i.n]: qtyText((toQty(q[i.n] ?? '') ?? 0) + n) })); else miss('That item is not on this receipt, or all of it is already coming back.');
  });
  if (done) return <Finished sale={done} onDone={onClose} onSale={setDone} />;
  if (!sale) return <Dialog title={t('Refund')} onClose={onClose} width={460}><form className="form" onSubmit={(e) => { e.preventDefault(); void look(q.trim()); }}>
    <Field label={t('Receipt number')} hint={t('Scan the code on the receipt or type its number.')}><input autoFocus required value={q} placeholder="T1-000123" onChange={(e) => setQ(e.target.value)} /></Field><button className="btn main big">{t('Find the sale')}</button></form></Dialog>;
  const signed = sale.sig_state === 'signed', methods = s.payments.filter((m) => m.on && (sale.customer_id || (m.kind !== 'account' && m.kind !== 'points'))), paidBy = methods.find((m) => m.id === sale.payments[0]?.method)?.id ?? methods[0].id;
  const lines = sale.items.map((i: Row) => ({ i, left: i.qty - i.r_qty, take: toQty(qty[i.n] ?? '') ?? 0 })), total = lines.reduce((a: number, l: Row) => a + (l.take === l.left ? l.i.total - l.i.r_total : Math.round((l.i.total * l.take) / l.i.qty)), 0), wrong = lines.some((l: Row) => l.take < 0 || l.take > l.left);
  // Cooked food does not go back on the shelf, goods usually do.
  const cooked = lines.some((l: Row) => l.take && l.i.uses), restock = put ?? !cooked;
  const all = () => setQty(Object.fromEntries(lines.map((l: Row) => [l.i.n, qtyText(l.left)])));
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const why = reason.trim() || (signed ? KRA_REASONS.find((r) => r[0] === kra)![1] : '');
    const r = await core.approved((approvals) => api('POST', '/api/refund', { uid: id.current, saleUid: sale.uid, lines: lines.filter((l: Row) => l.take).map((l: Row) => ({ n: l.i.n, qty: l.take })), method: method ?? paidBy, reason: why, kraReason: signed ? kra : undefined, restock, approvals }));
    setBusy(false); if (r) setDone(r);
  };
  return <Dialog title={`${t('Refund')} ${sale.no}`} onClose={onClose} width={620}><form className="form" onSubmit={go}>
    <div className="table"><table><thead><tr><th>{t('Product')}</th><th className="r">{t('Bought')}</th><th className="r">{t('Coming back')}</th></tr></thead><tbody>{lines.map(({ i, left }: Row) => <tr key={i.n}><td>{i.name}<div className="soft num">{plain(i.total)}</div></td><td className="r">{qtyText(i.qty)}{i.r_qty > 0 && <div className="soft">{qtyText(i.r_qty)} {t('already refunded')}</div>}</td><td className="r"><input className="bare" style={{ width: 90, textAlign: 'end' }} inputMode="decimal" disabled={!left} aria-label={`${t('Coming back')}: ${i.name}`} value={qty[i.n] ?? ''} placeholder="0" onChange={(e) => setQty({ ...qty, [i.n]: e.target.value })} /></td></tr>)}</tbody></table></div>
    <button type="button" className="btn small" style={{ justifySelf: 'start' }} onClick={all}>{t('Everything is coming back')}</button>
    {signed && <p className="note">{t('KRA allows one credit note for each receipt, so include everything that is coming back.')}</p>}
    <div className="two">{signed && <Field label={t('Reason')}><select value={kra} onChange={(e) => setKra(e.target.value)}>{KRA_REASONS.map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select></Field>}<Field label={signed ? t('Note') : t('Reason')}><input required={!signed} value={reason} onChange={(e) => setReason(e.target.value)} /></Field><Field label={t('Give the money back by')}><select value={method ?? paidBy} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m.id} value={m.id}>{t(m.label)}</option>)}</select></Field></div>
    <Check label={t('Put the goods back in stock')} hint={cooked ? t('Leave this off for food that was cooked.') : t('Leave this off for damaged or spoiled goods.')} value={restock} onChange={setPut} />
    <button className="btn main big" disabled={!total || wrong || busy}>{t('Refund')} {cash(total)}</button>
  </form></Dialog>;
}
