import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { qtyText } from '../../shared/format.ts';
import { api, Failed, Field, MoneyInput, useCore, useLoad, type Row } from './core.tsx';

const DAY = 86400_000, midnight = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const spans: Record<string, () => [number, number]> = { today: () => [midnight(), midnight() + DAY], yesterday: () => [midnight() - DAY, midnight()], week: () => [midnight() - 6 * DAY, midnight() + DAY], month: () => { const d = new Date(); return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), midnight() + DAY]; }, days30: () => [midnight() - 29 * DAY, midnight() + DAY] };
const EXPORTS: [string, string][] = [['sales', 'Sales'], ['items', 'Items sold'], ['tax', 'Tax'], ['plu', 'Product totals (PLU)'], ['products', 'Product list'], ['customers', 'Customers'], ['expenses', 'Expenses']];

/** One measure over time in one hue, with exact figures on hover and in the table below it. */
function Bars({ series, step, from, to }: { series: Row[]; step: string; from: number; to: number }) {
  const { s, cash, t } = useCore(), [on, setOn] = useState<number | null>(null), [table, setTable] = useState(false), [W, setW] = useState(720), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const look = () => setW(Math.max(260, box.current!.clientWidth)), o = new ResizeObserver(look); look(); o.observe(box.current!); return () => o.disconnect(); }, []);
  const points = useMemo(() => {
    const by = new Map(series.map((r) => [r.t, r])), out: { t: number; total: number; sales: number }[] = [], two = (n: number) => String(n).padStart(2, '0');
    if (step === 'hour') { const hours = series.map((r) => Number(r.t.slice(11))), lo = Math.min(8, ...hours), hi = Math.max(18, ...hours); for (let h = lo; h <= hi; h++) { const d = new Date(from); d.setHours(h); const r = by.get(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(h)}`); out.push({ t: d.getTime(), total: r?.total ?? 0, sales: r?.sales ?? 0 }); } }
    else for (const d = new Date(from); d.getTime() < to && out.length < 400; d.setDate(d.getDate() + 1)) { const r = by.get(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`); out.push({ t: d.getTime(), total: r?.total ?? 0, sales: r?.sales ?? 0 }); }
    return out;
  }, [series, step, from, to]);
  const H = 230, L = 58, B = 24, top = 10, raw = Math.max(1, ...points.map((p) => p.total)), mag = 10 ** Math.floor(Math.log10(raw)), max = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw)!, y = (v: number) => top + (H - B - top) * (1 - Math.max(0, v) / max), slot = (W - L) / points.length, bw = Math.min(40, slot - 2);
  const name = (n: number, long = false) => (step === 'hour' ? new Date(n).toLocaleTimeString(s.locale, { hour: 'numeric' }) : new Date(n).toLocaleDateString(s.locale, long ? { weekday: 'long', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' })), every = Math.ceil(points.length / Math.max(2, Math.floor(W / 85))), short = (v: number) => new Intl.NumberFormat(s.locale, { notation: 'compact', maximumFractionDigits: 1 }).format(v / 10 ** s.decimals);
  return <>
    <div className="chart" dir="ltr" ref={box}><svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Sales over time')} onPointerLeave={() => setOn(null)}>
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={L} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" /><text x={L - 8} y={y(max * f) + 4} textAnchor="end">{short(max * f)}</text></g>)}
      {points.map((p, i) => { const x = L + i * slot + (slot - bw) / 2, h = H - B - y(p.total), r = Math.min(4, h, bw / 2); return <g key={i}>
        {h > 0 && <path className={on === i ? 'on' : ''} fill="var(--accent-ink)" d={`M${x} ${H - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} />}
        {i % every === 0 && <text x={x + bw / 2} y={H - 6} textAnchor="middle">{name(p.t)}</text>}<rect className="hit" x={L + i * slot} y={0} width={slot} height={H - B} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} /></g>; })}
    </svg>{on !== null && points[on] && <div className="tip" style={{ left: `${Math.min(88, Math.max(12, ((L + (on + 0.5) * slot) / W) * 100))}%`, top: y(points[on].total) }}><b>{cash(points[on].total)}</b><div>{name(points[on].t, true)}, {points[on].sales} {t('sales')}</div></div>}</div>
    <button className="btn plain small" style={{ justifySelf: 'start' }} aria-expanded={table} onClick={() => setTable(!table)}>{table ? t('Hide the figures') : t('Show the figures')}</button>
    {table && <div className="table"><table><thead><tr><th>{t('Time')}</th><th className="r">{t('Sales')}</th><th className="r">{t('Total')}</th></tr></thead><tbody>{points.filter((p) => p.sales || p.total).map((p) => <tr key={p.t}><td>{name(p.t, true)}</td><td className="r">{p.sales}</td><td className="r">{cash(p.total)}</td></tr>)}</tbody></table></div>}
  </>;
}
const Meters = ({ rows, title }: { rows: Row[]; title: string }) => { const { plain, t } = useCore(), max = Math.max(1, ...rows.map((r) => r.total)); return rows.length ? <section className="panel"><h2>{title}</h2>{rows.map((r) => <div className="meter" key={r.name ?? r.label}><span>{t(r.name ?? r.label)}</span><b className="num">{plain(r.total)}</b><i style={{ width: `${Math.max(0.5, (Math.max(0, r.total) / max) * 100)}%` }} /></div>)}</section> : null; };

export function Reports() {
  const { t, s, cash, plain, attempt } = useCore(), [span, setSpan] = useState('today'), [own, setOwn] = useState<[string, string]>(['', '']);
  const [from, to] = useMemo<[number, number]>(() => (span === 'own' ? [own[0] ? new Date(`${own[0]}T00:00`).getTime() : midnight(), (own[1] ? new Date(`${own[1]}T00:00`).getTime() : midnight()) + DAY] : spans[span]()), [span, own]);
  const r = useLoad<Row>(`/api/reports/summary?from=${from}&to=${to}`), spent = useLoad<Row[]>(`/api/expenses?from=${from}&to=${to}`), [e, setE] = useState<{ category: string; amount: number | null; note: string }>({ category: '', amount: null, note: '' }), d = r.data;
  const change = d?.before.total ? Math.round(((d.total - d.before.total) / Math.abs(d.before.total)) * 100) : null;
  return <div className="page">
    <h1>{t('Reports')}</h1>
    <div className="bar"><div className="tabs">{[['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'Last 7 days'], ['month', 'This month'], ['days30', 'Last 30 days'], ['own', 'Choose dates']].map(([k, v]) => <button key={k} aria-pressed={span === k} onClick={() => setSpan(k)}>{t(v)}</button>)}</div>
      {span === 'own' && <><input type="date" className="bare" style={{ width: 'auto' }} aria-label={t('From')} value={own[0]} onChange={(x) => setOwn([x.target.value, own[1]])} /><input type="date" className="bare" style={{ width: 'auto' }} aria-label={t('Until')} value={own[1]} onChange={(x) => setOwn([own[0], x.target.value])} /></>}</div>
    {r.error && <Failed error={r.error} retry={r.load} />}
    {d && <>
      <section className="panel"><div className="facts"><div className="lead"><span>{t('Net sales')}</span><b>{cash(d.total)}</b>{change !== null && <span>{`${change > 0 ? '+' : ''}${change}% ${t('on the period before')}`}</span>}</div>
        {[['Sales', d.sales.toLocaleString(s.locale)], ['Average sale', cash(d.sales ? Math.round((d.total + d.refunded) / d.sales) : 0)], ['Tax', cash(d.tax)], ['Cost of goods', cash(d.cost)], ['Expenses', cash(d.expenses)], ['Profit', cash(d.profit)], ['Refunds', cash(d.refunded)], ['Discounts', cash(d.discount)], ['Owed by customers', cash(d.owed)]].map(([k, v]) => <div key={k}><span>{t(k)}</span><b>{v}</b></div>)}</div>
        <Bars series={d.series} step={d.step} from={from} to={to} /></section>
      <div className="halves"><Meters title={t('How people paid')} rows={d.payments} /><Meters title={t('Categories')} rows={d.categories} /><Meters title={t('Staff')} rows={d.staff} /><Meters title={t('Tills')} rows={d.tills} /></div>
      {d.products.length > 0 && <><h2>{t('Best sellers')}</h2><div className="table"><table><thead><tr><th>{t('Product')}</th><th className="r">{t('Sold')}</th><th className="r">{t('Total')}</th><th className="r">{t('Profit before expenses')}</th></tr></thead><tbody>{d.products.map((p: Row) => <tr key={p.id}><td>{p.name}</td><td className="r">{qtyText(p.qty)}</td><td className="r">{plain(p.total)}</td><td className="r">{plain(p.profit)}</td></tr>)}</tbody></table></div></>}
    </>}
    <div className="halves"><section className="panel"><h2>{t('Expenses')}</h2><form className="form" onSubmit={async (x) => { x.preventDefault(); if (await attempt(() => api('POST', '/api/expenses', e))) { setE({ category: '', amount: null, note: '' }); void spent.load(); void r.load(); } }}><div className="two"><Field label={t('Spent on')}><input required value={e.category} placeholder={t('Rent, transport, wages')} onChange={(x) => setE({ ...e, category: x.target.value })} /></Field><Field label={`${t('Amount')} (${s.currency})`}><MoneyInput required value={e.amount} onChange={(amount) => setE({ ...e, amount })} /></Field></div><Field label={t('Note')}><input value={e.note} onChange={(x) => setE({ ...e, note: x.target.value })} /></Field><button className="btn main" style={{ justifySelf: 'start' }}>{t('Add expense')}</button></form>
      {spent.data && spent.data.length > 0 && <div className="table"><table><tbody>{spent.data.map((x) => <tr key={x.id}><td>{x.category}<div className="soft">{x.note}</div></td><td className="num">{new Date(x.at).toLocaleDateString(s.locale)}</td><td className="r">{plain(x.amount)}</td><td className="r"><button className="btn small" onClick={async () => { await attempt(() => api('DELETE', `/api/expenses/${x.id}`)); void spent.load(); void r.load(); }}>{t('Remove')}</button></td></tr>)}</tbody></table></div>}</section>
      <section className="panel"><h2>{t('Download for Excel')}</h2><p className="soft">{t('Uses the dates chosen above.')}</p><div className="keys">{EXPORTS.map(([k, v]) => <a key={k} className="btn" download href={`/api/export/${k}?from=${from}&to=${to}`}>{t(v)}</a>)}</div></section></div>
  </div>;
}
