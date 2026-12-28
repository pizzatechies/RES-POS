import { useLayoutEffect, useRef, useState } from 'react';
import { qtyText, toQty } from '../../shared/format.ts';
import { api, Dialog, Field, MoneyInput, useCore, useLoad, type Row } from './core.tsx';
import { MOVES, usePaged } from './Products.tsx';
import { useScan } from './scan.ts';

export function Stock() {
  const { t, s, plain } = useCore(), moves = useLoad<Row[]>('/api/stock/moves'), low = usePaged('low&limit=60', moves.data), [box, setBox] = useState<string>(''), done = () => { setBox(''); void moves.load(); };
  return <div className="page">
    <div className="bar"><h1 className="grow">{t('Stock')}</h1><button className="btn" onClick={() => setBox('adjust')}>{t('Count or write off')}</button><button className="btn main" onClick={() => setBox('delivery')}>{t('Receive a delivery')}</button></div>
    <div className="halves">
      <section className="panel"><h2>{t('Running low')}</h2>{low.rows?.length ? <div className="table"><table><tbody>{low.rows.map((p) => <tr key={p.id}><td>{p.name}</td><td className="r badtext">{qtyText(p.stock)} {p.unit}</td><td className="r soft">{t('Warn me at')} {qtyText(p.low)}</td></tr>)}</tbody></table></div> : <p className="soft">{t('Nothing is running low.')}</p>}{low.next && <button className="btn" onClick={() => low.load(low.next!)}>{t('Show more')}</button>}</section>
      <section className="panel"><h2>{t('Recent changes')}</h2>{moves.data?.length ? <div className="table"><table><tbody>{moves.data.map((m) => <tr key={m.id}><td>{m.name}<div className="soft">{t(MOVES[m.kind] ?? m.kind)}{m.supplier && `, ${m.supplier}`}{m.cost ? `, ${t('cost')} ${plain(m.cost)}` : ''}</div></td><td className="soft num">{new Date(m.at).toLocaleDateString(s.locale)}<div>{m.staff_name}</div></td><td className="r">{m.qty > 0 ? '+' : ''}{qtyText(m.qty)}</td></tr>)}</tbody></table></div> : <p className="soft">{t('Deliveries, counts and write-offs will be listed here.')}</p>}</section>
    </div>
    {box === 'delivery' && <Delivery onClose={() => setBox('')} onDone={done} />}{box === 'adjust' && <Adjust onClose={() => setBox('')} onDone={done} />}
  </div>;
}
export function PickProduct({ onPick, label, quiet }: { onPick: (p: Row) => void; label: string; quiet?: boolean }) {
  const { t, attempt, say } = useCore(), [q, setQ] = useState(''), list = usePaged(`limit=8&q=${encodeURIComponent(q)}`);
  const pick = (p: Row) => { onPick(p); setQ(''); };
  return <div className="field"><Field label={label}><input autoFocus={!quiet} value={q} placeholder={t('Scan a barcode or type a name')} onChange={(e) => setQ(e.target.value)} onKeyDown={async (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (!q.trim()) return; const r = await api('GET', `/api/products?limit=2&q=${encodeURIComponent(q.trim())}`).catch(() => null); if (r?.rows.length) pick(r.rows[0]); else say('No product matches that.', true); }} /></Field>
    {q.trim().length > 1 && list.rows?.map((p) => <button type="button" key={p.id} className="btn small" style={{ justifyContent: 'space-between' }} onClick={() => pick(p)}><span>{p.name}</span><span className="soft num">{qtyText(p.stock)}</span></button>)}</div>;
}
function Delivery({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t, attempt, say, miss, s } = useCore(), [supplier, setSupplier] = useState(''), [note, setNote] = useState(''), [lines, setLines] = useState<{ p: Row; qty: string; cost: number | null }[]>([]);
  const set = (i: number, x: object) => setLines(lines.map((l, n) => (n === i ? { ...l, ...x } : l)));
  // Each scan counts one. The count is selected, so typing the number that arrived replaces it.
  const at = useRef(0), table = useRef<HTMLDivElement>(null), queue = useRef(Promise.resolve());
  useScan(({ code }) => { queue.current = queue.current.then(async () => {
    const r = await api('GET', `/api/scan/${encodeURIComponent(code)}?all=1`).catch((e) => { miss(e.status === 404 ? `${t('Nothing found for')} ${code}` : e.message); });
    if (!r) return;
    at.current = r.product.id; setLines((l) => (l.some((x) => x.p.id === r.product.id) ? l.map((x) => (x.p.id === r.product.id ? { ...x, qty: qtyText((toQty(x.qty) ?? 0) + r.qty) } : x)) : [...l, { p: r.product, qty: qtyText(r.qty), cost: r.product.cost }]));
  }); });
  // In the same step that shows the count, so the first digit typed is never lost on a slow computer.
  useLayoutEffect(() => { if (!at.current) return; const box = table.current?.querySelector<HTMLInputElement>(`[data-p="${at.current}"]`); at.current = 0; box?.focus(); box?.select(); }, [lines]);
  const save = async () => { const out = lines.map((l) => ({ productId: l.p.id, qty: toQty(l.qty) ?? 0, cost: l.cost ?? undefined })); if (out.some((l) => l.qty <= 0)) return say('Enter how many arrived for each product.', true); if (await attempt(() => api('POST', '/api/stock/receive', { supplier, note, lines: out }))) { say('Delivery added to stock'); onDone(); } };
  return <Dialog title={t('Receive a delivery')} onClose={onClose} width={760}><div className="form">
    <div className="two"><Field label={t('Supplier')}><input value={supplier} onChange={(e) => setSupplier(e.target.value)} /></Field><Field label={t('Invoice number or note')}><input value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
    <PickProduct label={t('Add a product')} onPick={(p) => setLines((l) => (l.some((x) => x.p.id === p.id) ? l : [...l, { p, qty: '', cost: p.cost }]))} />
    {lines.length > 0 && <div className="table" ref={table}><table><thead><tr><th>{t('Product')}</th><th>{t('Arrived')}</th><th>{t('Cost each')} ({s.currency})</th><th /></tr></thead><tbody>{lines.map((l, i) => <tr key={l.p.id}><td>{l.p.name}</td><td><input className="bare" style={{ width: 100 }} inputMode="decimal" data-p={l.p.id} aria-label={`${t('Arrived')}: ${l.p.name}`} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} /></td><td className="field" style={{ width: 130 }}><MoneyInput value={l.cost} onChange={(cost) => set(i, { cost })} /></td><td><button className="btn small" onClick={() => setLines(lines.filter((_, n) => n !== i))}>{t('Remove')}</button></td></tr>)}</tbody></table></div>}
    <button className="btn main big" disabled={!lines.length} onClick={save}>{t('Add to stock')}</button></div></Dialog>;
}
function Adjust({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t, attempt, say, miss } = useCore(), [p, setP] = useState<Row | null>(null), [kind, setKind] = useState('count'), [qty, setQty] = useState(''), [note, setNote] = useState(''), n = toQty(qty);
  useScan(async ({ code }) => { if (p) return miss('Save this count first, then scan the next product.'); const r = await api('GET', `/api/scan/${encodeURIComponent(code)}?all=1`).catch((e) => { miss(e.status === 404 ? `${t('Nothing found for')} ${code}` : e.message); }); if (r) setP(r.product); });
  return <Dialog title={t('Count or write off')} onClose={onClose}>{!p ? <PickProduct label={t('Which product?')} onPick={setP} /> : <form className="form" onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api('POST', '/api/stock/adjust', { productId: p.id, qty: n, kind, note }))) { say('Stock updated'); onDone(); } }}>
    <div className="bar"><b className="grow">{p.name}</b><span className="soft num">{t('In stock')}: {qtyText(p.stock)} {p.unit}</span></div>
    <Field label={t('What happened?')}><select value={kind} onChange={(e) => setKind(e.target.value)}>{[['count', 'I counted the shelf'], ['damage', 'Damaged'], ['expired', 'Expired'], ['theft', 'Stolen or lost'], ['other', 'Other']].map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select></Field>
    <Field label={kind === 'count' ? t('How many are there?') : t('How many to take off?')}><input autoFocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></Field><Field label={t('Note')}><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    <button className="btn main big" disabled={n === null || n < 0 || (kind !== 'count' && !n)}>{t('Update stock')}</button></form>}</Dialog>;
}
