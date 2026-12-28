import { useState } from 'react';
import { api, Dialog, Field, MoneyInput, useCore, useLoad, type Row } from './core.tsx';
import { useScan } from './scan.ts';

export function CustomerForm({ start, onClose, onDone }: { start: Row; onClose: () => void; onDone: (c: Row) => void }) {
  const { t, s, attempt, can } = useCore(), [c, setC] = useState<Row>({ name: '', phone: '', email: '', card: '', tax_pin: '', credit_limit: 0, ...start }), f = (k: string) => ({ value: c[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: e.target.value }) });
  useScan(({ code }) => setC({ ...c, card: code }));
  return <Dialog title={c.id ? c.name : t('New customer')} onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); const r = await attempt(() => api('POST', '/api/customers', c)); if (r) onDone(r); }}>
    <Field label={t('Name')}><input required autoFocus {...f('name')} /></Field><div className="two"><Field label={t('Phone')}><input type="tel" {...f('phone')} /></Field><Field label={t('Points card number')}><input {...f('card')} /></Field><Field label={t('Email')}><input type="email" {...f('email')} /></Field><Field label={s.country === 'KE' ? 'KRA PIN' : t('Tax number')}><input {...f('tax_pin')} /></Field></div>
    {can('customers') && <Field label={`${t('Credit limit')} (${s.currency})`} hint={t('How much this customer may owe the shop. 0 means no credit.')}><MoneyInput value={c.credit_limit} onChange={(v) => setC({ ...c, credit_limit: v ?? 0 })} /></Field>}
    <div className="bar end"><button type="button" className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn main">{t('Save customer')}</button></div></form></Dialog>;
}
export function Customers() {
  const { t, plain, s } = useCore(), [q, setQ] = useState(''), [owing, setOwing] = useState(false), list = useLoad<Row[]>(`/api/customers?q=${encodeURIComponent(q)}${owing ? '&owing' : ''}`), [open, setOpen] = useState<string | null>(null), [adding, setAdding] = useState(false);
  useScan(({ code }) => { setOwing(false); setQ(code); });
  return <div className="page">
    <div className="bar"><h1 className="grow">{t('Customers')}</h1><button className="btn main" onClick={() => setAdding(true)}>{t('New customer')}</button></div>
    <div className="bar"><input className="bare grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, phone or card')} aria-label={t('Find a customer')} /><div className="tabs"><button aria-pressed={!owing} onClick={() => setOwing(false)}>{t('Everyone')}</button><button aria-pressed={owing} onClick={() => { setOwing(true); setQ(''); }}>{t('Owing money')}</button></div></div>
    <div className="table"><table><thead><tr><th>{t('Name')}</th><th>{t('Phone')}</th><th className="r">{t('Points')}</th><th className="r">{t('Owes')}</th></tr></thead><tbody>{list.data?.map((c) => <tr key={c.id} className="tap" onClick={() => setOpen(c.id)}><td><button className="name">{c.name}</button></td><td className="num">{c.phone}</td><td className="r">{c.points.toLocaleString(s.locale)}</td><td className="r">{c.balance ? plain(c.balance) : ''}</td></tr>)}</tbody></table>{list.data && !list.data.length && <div className="empty">{q ? t('No customer matches that.') : owing ? t('Nobody owes the shop money.') : t('Customers you add will be listed here.')}</div>}</div>
    {adding && <CustomerForm start={{}} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void list.load(); }} />}{open && <Detail id={open} onClose={() => { setOpen(null); void list.load(); }} />}
  </div>;
}
function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, s, plain, cash, attempt, say } = useCore(), c = useLoad<Row>(`/api/customers/${id}`), [box, setBox] = useState(''), [amount, setAmount] = useState<number | null>(null), methods = s.payments.filter((m) => m.on && m.kind !== 'account' && m.kind !== 'points'), [method, setMethod] = useState(methods[0]?.id), [pts, setPts] = useState(''), x = c.data;
  if (!x) return null;
  if (box === 'edit') return <CustomerForm start={x} onClose={() => setBox('')} onDone={() => { setBox(''); void c.load(); }} />;
  const when = (n: number) => new Date(n).toLocaleDateString(s.locale);
  return <Dialog title={x.name} onClose={onClose} width={640}><div className="form">
    <div className="facts"><div><span>{t('Owes')}</span><b>{cash(x.balance)}</b></div><div><span>{t('Credit limit')}</span><b>{cash(x.credit_limit)}</b></div>{s.points.on && s.points.mode === 'builtin' && <div><span>{t('Points')}</span><b>{x.points}</b></div>}</div>
    <div className="bar">{x.balance > 0 && <button className="btn main" onClick={() => { setBox('pay'); setAmount(x.balance); }}>{t('Take a payment')}</button>}<button className="btn" onClick={() => setBox('edit')}>{t('Edit details')}</button>{s.points.on && s.points.mode === 'builtin' && <button className="btn" onClick={() => setBox('points')}>{t('Correct points')}</button>}</div>
    {box === 'pay' && <form className="panel" onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api('POST', `/api/customers/${id}/pay`, { amount, method }))) { say('Payment saved'); setBox(''); void c.load(); } }}><div className="two"><Field label={t('Amount paid')}><MoneyInput autoFocus value={amount} onChange={setAmount} /></Field><Field label={t('Paid with')}><select value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m.id} value={m.id}>{t(m.label)}</option>)}</select></Field></div><button className="btn main">{t('Save payment')}</button></form>}
    {box === 'points' && <form className="panel" onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api('POST', `/api/customers/${id}/points`, { points: Number(pts) }))) { setBox(''); setPts(''); void c.load(); } }}><Field label={t('Points to add')} hint={t('Use a minus sign to take points off.')}><input autoFocus inputMode="numeric" pattern="-?\d+" required value={pts} onChange={(e) => setPts(e.target.value)} /></Field><button className="btn main">{t('Save')}</button></form>}
    {x.account.length > 0 && <div className="table"><table><thead><tr><th>{t('Account')}</th><th>{t('Date')}</th><th className="r">{t('Amount')}</th></tr></thead><tbody>{x.account.map((a: Row, i: number) => <tr key={i}><td>{a.kind === 'payment' ? `${t('Payment')}, ${a.method}` : a.kind === 'refund' ? t('Refund') : t('Bought on account')} {a.ref}</td><td className="num">{when(a.at)}</td><td className="r">{plain(a.amount)}</td></tr>)}</tbody></table></div>}
    {x.points_log.length > 0 && <div className="table"><table><thead><tr><th>{t('Points')}</th><th>{t('Date')}</th><th className="r" /></tr></thead><tbody>{x.points_log.map((a: Row, i: number) => <tr key={i}><td>{a.kind === 'correction' ? t('Correction') : a.ref}</td><td className="num">{when(a.at)}</td><td className="r">{a.points > 0 ? '+' : ''}{a.points}</td></tr>)}</tbody></table></div>}
  </div></Dialog>;
}
