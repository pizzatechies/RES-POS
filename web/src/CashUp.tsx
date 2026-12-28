import { useState } from 'react';
import type { Block } from '../../shared/receipt.ts';
import { api, Dialog, Field, MoneyInput, useCore, useLoad, type Core, type Row } from './core.tsx';
import { Paper, printPaper } from './Receipt.tsx';

export function OpenTill({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t, s, attempt } = useCore(), [v, setV] = useState<number | null>(0);
  return <Dialog title={t('Open the till')} onClose={onClose} width={400}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api('POST', '/api/shift/open', { float: v ?? 0 }))) onDone(); }}><Field label={`${t('Cash in the drawer now')} (${s.currency})`} hint={t('Count the change you are starting with.')}><MoneyInput autoFocus value={v} onChange={setV} /></Field><button className="btn main big">{t('Open the till')}</button></form></Dialog>;
}
export function CashMove({ onClose, onDone }: { onClose: () => void; onDone?: () => void }) {
  const { t, s, attempt, say } = useCore(), [out, setOut] = useState(true), [v, setV] = useState<number | null>(null), [why, setWhy] = useState('');
  return <Dialog title={t('Cash in or out')} onClose={onClose} width={420}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api('POST', '/api/shift/cash', { amount: (out ? -1 : 1) * (v ?? 0), reason: why }))) { say('Saved'); onDone?.(); onClose(); } }}>
    <div className="tabs"><button type="button" aria-pressed={out} onClick={() => setOut(true)}>{t('Taking cash out')}</button><button type="button" aria-pressed={!out} onClick={() => setOut(false)}>{t('Putting cash in')}</button></div>
    <Field label={`${t('Amount')} (${s.currency})`}><MoneyInput autoFocus value={v} onChange={setV} /></Field><Field label={t('What for?')}><input required value={why} onChange={(e) => setWhy(e.target.value)} /></Field><button className="btn main big" disabled={!v}>{t('Save')}</button></form></Dialog>;
}
/** Reports closed before tips were counted have none. */
const tips = (r: Row): Row[] => (Array.isArray(r.tips) ? r.tips : []);
/** The X or Z report as paper. */
export function reportBlocks(r: Row, { t, plain, s }: Pick<Core, 't' | 'plain' | 's'>): Block[] {
  const when = (n: number) => new Date(n).toLocaleString(s.locale, { dateStyle: 'short', timeStyle: 'short' }), row = (l: string, v: string, bold = false): Block => ({ k: 'row', l, r: v, bold }), head = (v: string): Block[] => [{ k: 'rule' }, { k: 'text', v, bold: true }];
  return [{ k: 'text', v: r.shop, align: 'center', bold: true, size: 'big' }, ...(r.taxId ? [{ k: 'text', v: `PIN: ${r.taxId}`, align: 'center' } as Block] : []), { k: 'text', v: r.no ? `${t('Z report')} ${r.no}` : t('X report'), align: 'center', bold: true }, { k: 'rule' },
    row(t('Till'), r.till), row(t('Opened by'), r.staff), row(t('Opened'), when(r.opened)), row(r.closed ? t('Closed') : t('Printed'), when(r.closed ?? r.at)),
    ...head(t('Sales')), row(`${t('Sales')} (${r.sales.n})`, plain(r.sales.total)), row(`${t('Refunds')} (${r.refunds.n})`, plain(-r.refunds.total)), row(t('Net sales'), plain(r.sales.total - r.refunds.total), true), row(t('Discounts'), plain(r.sales.discount)), row(t('Items sold'), String(r.items)), row(`${t('Copies printed')} (${r.sales.copies})`, plain(r.sales.copiesTotal)), row(t('Held sales'), String(r.held)),
    ...head(t('Payments')), ...r.payments.map((p: Row) => row(t(p.label), plain(p.sales - p.refunds))), ...tips(r).map((p) => row(`${t('Tips')}, ${t(p.label)}`, plain(p.total))), ...head(t('Tax')), { k: 'cols', v: [t('Rate'), t('Before tax'), t('Tax')] }, ...r.taxes.map((x: Row): Block => ({ k: 'cols', v: [`${x.code} ${x.rate}%`, plain(x.taxable - x.refundTaxable), plain(x.tax - x.refundTax)] })),
    ...(r.groups.length ? [...head(t('Categories')), ...r.groups.map((g: Row) => row(g.name, plain(g.total)))] : []),
    ...head(t('Cash drawer')), row(t('Opening cash'), plain(r.float)), ...r.moves.map((m: Row) => row(m.reason, plain(m.amount))), row(t('Should be in the drawer'), plain(r.expected), true), ...(r.counted === null || r.counted === undefined ? [] : [row(t('Counted'), plain(r.counted), true), row(t('Difference'), plain(r.counted - r.expected), true)])];
}
export function CashUp() {
  const core = useCore(), { t, s, cash, can, attempt } = core, x = useLoad<Row | null>('/api/shift'), past = useLoad<Row[]>(can('reports') ? '/api/reports/shifts' : null), [box, setBox] = useState(''), [counted, setCounted] = useState<number | null>(null), [z, setZ] = useState<Row | null>(null), r = x.data;
  const again = () => { void x.load(); void past.load(); };
  return <div className="page">
    <div className="bar"><h1 className="grow">{t('Cash-up')}</h1>{r ? <><button className="btn" onClick={() => setBox('move')}>{t('Cash in or out')}</button><button className="btn" onClick={() => setZ(r)}>{t('X report')}</button></> : <button className="btn main" onClick={() => setBox('open')}>{t('Open the till')}</button>}</div>
    {!r && <p className="soft">{t('The till is closed. Open it to start selling.')}</p>}
    {r && <form className="panel" style={{ maxWidth: 620 }} onSubmit={async (e) => { e.preventDefault(); const d = await attempt(() => api('POST', '/api/shift/close', { counted })); if (d) { setZ(d); setCounted(null); again(); } }}>
      <div className="facts"><div className="lead"><span>{t('Should be in the drawer')}</span><b>{cash(r.expected)}</b></div><div><span>{t('Opening cash')}</span><b>{cash(r.float)}</b></div><div><span>{t('Sales')}</span><b>{r.sales.n}</b></div></div>
      <Field label={`${t('Cash you counted')} (${s.currency})`}><MoneyInput value={counted} onChange={setCounted} /></Field>
      {counted !== null && <p className={`note ${counted === r.expected ? 'good' : 'bad'}`}>{counted === r.expected ? t('The drawer is exactly right.') : counted < r.expected ? `${t('Short by')} ${cash(r.expected - counted)}` : `${t('Over by')} ${cash(counted - r.expected)}`}</p>}
      <button className="btn main big" disabled={counted === null}>{t('Close the till and print the Z report')}</button></form>}
    {past.data && past.data.length > 0 && <><h2>{t('Earlier cash-ups')}</h2><div className="table"><table><thead><tr><th>{t('Till')}</th><th>{t('Opened')}</th><th>{t('Opened by')}</th><th className="r">{t('Net sales')}</th><th className="r">{t('Difference')}</th></tr></thead><tbody>{past.data.map((p) => { const d = p.closed ? p.counted - p.report.expected : null; return <tr key={p.uid} className="tap" onClick={() => setZ(p.report)}><td><button className="name">{p.till}{p.report.no ? `, Z ${p.report.no}` : ''}</button></td><td className="num">{new Date(p.opened).toLocaleString(s.locale, { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{p.staff_name}</td><td className="r">{core.plain(p.report.sales.total - p.report.refunds.total)}</td><td className={`r ${d ? 'badtext' : ''}`}>{d === null ? <span className="tag good">{t('Open')}</span> : core.plain(d)}</td></tr>; })}</tbody></table></div></>}
    {box === 'open' && <OpenTill onClose={() => setBox('')} onDone={() => { setBox(''); again(); }} />}{box === 'move' && <CashMove onClose={() => setBox('')} onDone={again} />}
    {z && <Dialog title={z.no ? `${t('Z report')} ${z.no}` : t('X report')} onClose={() => setZ(null)} width={440}><button className="btn main" onClick={() => printPaper(reportBlocks(z, core), core)}>{t('Print')}</button><Paper blocks={reportBlocks(z, core)} s={s} /></Dialog>}
  </div>;
}
