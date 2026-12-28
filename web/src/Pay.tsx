import { useEffect, useRef, useState } from 'react';
import { cashRound } from '../../shared/calc.ts';
import { buildReceipt } from '../../shared/receipt.ts';
import { api, Dialog, Field, MoneyInput, newId, useCore, type Row } from './core.tsx';
import { Paper, printSale, shareLink } from './Receipt.tsx';
import { passOn, useScan } from './scan.ts';

interface Part { method: string; amount: number; tendered?: number; ref?: string }
/** Takes the money for a sale or an order. `ways` splits it evenly: everyone pays their share, on one receipt. */
export function Pay({ total, customer, method, title, tips, ways = 1, again, body, onClose, onDone, onStale }: { total: number; customer: Row | null; method?: string; title?: string; tips?: boolean; ways?: number; again?: string; body: Row; onClose: () => void; onDone: () => void; onStale?: () => Promise<void> }) {
  const core = useCore(), { s, t, cash, plain } = core, id = useRef(newId()), methods = s.payments.filter((m) => m.on && (customer || (m.kind !== 'account' && m.kind !== 'points')) && (m.kind !== 'points' || s.points.on));
  const [how, setHow] = useState(method ?? methods[0].id), [parts, setParts] = useState<Part[]>([]), [typed, setTyped] = useState<number | null>(null), [ref, setRef] = useState(''), [busy, setBusy] = useState(false), [sale, setSale] = useState<Row | null>(null), [gift, setGift] = useState(0), [other, setOther] = useState(false);
  const m = methods.find((x) => x.id === how) ?? methods[0], left = total - parts.reduce((a, p) => a + p.amount, 0), isCash = m.kind === 'cash', bill = isCash ? cashRound(left, s.cashRounding) : left, last = parts.length >= ways - 1;
  // A tip goes with the payment that finishes the bill, and only real money can carry one.
  const canTip = !!tips && s.tips.on && last && m.kind !== 'points' && m.kind !== 'account', tip = canTip ? gift : 0, due = bill + tip, step = Math.max(1, s.cashRounding), share = Math.min(left, Math.ceil(total / ways / step) * step);
  const most = m.kind === 'points' ? Math.min(left, (customer?.points ?? 0) * s.points.value) : m.kind === 'account' ? Math.min(left, Math.max(0, customer!.credit_limit - customer!.balance)) : due;
  const amount = typed ?? (last ? most : Math.min(most, share)), full = amount >= due, change = isCash ? amount - due : 0;
  // Scans are kept out of here. This is for a code typed by hand: no one hands over ten times the bill in millions.
  const scanned = isCash && amount > due * 10 && amount >= 1e6 * 10 ** s.decimals, stuck = !full && amount >= left && total > 0;
  useEffect(() => { setTyped(null); setRef(''); }, [how, parts.length, gift]);

  const finish = async (end: Part) => {
    setBusy(true);
    const r = await core.approved(async (approvals) => {
      try { return await api('POST', '/api/checkout', { ...body, uid: id.current, payments: [...parts, end], tip: tip ? { amount: tip, method: how } : null, total, approvals }); }
      catch (e: any) { if (e.data?.totals && onStale) { await onStale(); setParts([]); } throw e; }
    });
    setBusy(false);
    if (r) setSale(r);
  };
  const go = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || scanned || stuck) return;
    if (total === 0 && !tip) return void finish({ method: how, amount: 0 });
    if (amount <= 0) return;
    if (full) return void finish({ method: how, amount: bill, ...(isCash ? { tendered: amount } : {}), ref: ref || undefined });
    setParts([...parts, { method: how, amount, ref: ref || undefined }]);
  };
  if (sale) return <Finished sale={sale} again={again} onDone={onDone} onSale={setSale} />;
  const notes = isCash && last ? [...new Set([due, ...(s.till.quickCash.length ? s.till.quickCash : [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map((n) => n * 10 ** s.decimals)).map((n) => Math.ceil(due / n) * n)])].sort((a, b) => a - b).slice(0, 5) : [];
  return <Dialog title={title ?? t('Take payment')} onClose={onClose} width={560}><form className="form" onSubmit={go}>
    <div className="bar"><div className="grow"><span className="soft">{parts.length ? t('Left to pay') : t('To pay')}{tip > 0 && `, ${t('with the tip')}`}</span><div className="due">{cash(due)}</div></div>{ways > 1 && <span className="tag">{t('Person')} {parts.length + 1} {t('of')} {Math.max(ways, parts.length + 1)}</span>}</div>
    {parts.map((p, i) => <div className="bar" key={i}><span className="grow">{t(methods.find((x) => x.id === p.method)!.label)}</span><b className="num">{plain(p.amount)}</b><button type="button" className="btn small" onClick={() => setParts(parts.filter((_, n) => n !== i))}>{t('Remove')}</button></div>)}
    <div className="tabs" role="group" aria-label={t('Payment type')}>{methods.map((x) => <button key={x.id} type="button" aria-pressed={x.id === how} onClick={() => setHow(x.id)}>{t(x.label)}</button>)}</div>
    {canTip && total > 0 && <div className="field">{t('Tip')}<div className="tabs">{[0, ...s.tips.quick].map((p) => { const v = cashRound(Math.round((total * p) / 100), step); return <button key={p} type="button" aria-pressed={!other && gift === v} onClick={() => { setOther(false); setGift(v); }}>{p ? <>{p}% <span className="num">({plain(v)})</span></> : t('No tip')}</button>; })}<button type="button" aria-pressed={other} onClick={() => setOther(true)}>{t('Another amount')}</button></div>{other && <MoneyInput autoFocus value={gift || null} onChange={(v) => setGift(Math.max(0, v ?? 0))} />}</div>}
    {m.kind === 'points' && <p className="note">{customer!.name}: {customer!.points} {s.points.name}, {t('worth')} {cash(customer!.points * s.points.value)}</p>}
    {m.kind === 'account' && <p className="note">{customer!.name} {t('owes')} {cash(customer!.balance)}. {t('Credit limit')} {cash(customer!.credit_limit)}.</p>}
    <Field label={isCash ? t('Cash received') : t('Amount')}><MoneyInput key={`${how}${parts.length}`} autoFocus value={amount} onChange={(v) => setTyped(v ?? 0)} /></Field>
    {notes.length > 1 && <div className="keys">{notes.map((n) => <button key={n} type="button" className="btn" style={{ flexBasis: 84 }} onClick={() => { setTyped(n); }}>{plain(n)}</button>)}</div>}
    {m.askRef && <Field label={t('Payment code')} hint={t('For example the M-Pesa code. You can leave it empty.')}><input value={ref} autoCapitalize="characters" onChange={(e) => setRef(e.target.value)} /></Field>}
    {scanned && <p className="note bad">{t('That looks like a barcode, not cash. Type the cash you received.')}</p>}
    {stuck && tip > 0 && <p className="note bad">{t('This covers the bill but not the whole tip. Change one of them.')}</p>}
    {isCash && change > 0 && !scanned && <p className="note good">{t('Change')}: <b className="num">{cash(change)}</b></p>}
    <button className="btn main big" disabled={busy || scanned || stuck || (amount <= 0 && total > 0) || (!isCash && amount > due)}>{busy ? t('Working') : full ? t('Finish sale') : `${t('Take')} ${cash(amount)}`}</button>
  </form></Dialog>;
}

export function Finished({ sale, again, onDone, onSale }: { sale: Row; again?: string; onDone: () => void; onSale: (s: Row) => void }) {
  const core = useCore(), { t, cash, s } = core, waiting = sale.sig_state === 'pending', stopped = waiting && s.etims.offline === 'stop', refused = sale.sig_state === 'rejected', printed = useRef(false);
  const tip = sale.tip_kind === 'cash' ? sale.tip : 0, paid = sale.payments.find((p: Row) => p.tendered > p.amount), change = paid ? Math.max(0, paid.tendered - paid.amount - tip) : 0, call = sale.kind === 'sale' && ['counter', 'takeaway'].includes(sale.dining?.kind) ? sale.dining : null;
  // The next customer's first item starts the next sale. A receipt that is not ready keeps this window open.
  useScan((x) => { if (sale.kind === 'refund' || stopped || refused) return core.miss('Finish with this window first, then scan again.'); passOn(x); onDone(); });
  useEffect(() => { if (!stopped && !refused && s.receipt.auto && !printed.current) { printed.current = true; void printSale(sale, core); } }, [sale.sig_state]);
  useEffect(() => { if (!waiting) return; const timer = setInterval(async () => { const r = await api('POST', `/api/etims/sign/${sale.uid}`).catch(() => null); if (r && r.sig_state !== 'pending') onSale(r); }, 4000); return () => clearInterval(timer); }, [waiting, sale.uid]);
  return <Dialog title={sale.kind === 'refund' ? t('Refund done') : t('Sale done')} onClose={onDone} width={560}>
    <div className="facts">{change > 0 && <div><span>{t('Change')}</span><div className="due">{cash(change)}</div></div>}{call && <div><span>{t('Order')}{call.name && `, ${call.name}`}</span><div className="due">{call.no}</div></div>}</div>
    {sale.kind === 'refund' && <div><span className="soft">{t('Give back')}</span><div className="due">{cash(sale.total + sale.rounding)}</div></div>}
    {call && core.boot.mode === 'till' && core.status.sync?.ok === false && <p className="note bad">{t('The shop computer is off, so the kitchen has not seen this order. Tell them yourself.')}</p>}
    {stopped && <p className="note bad">{t('KRA has not signed this receipt yet, so it cannot be given to the customer. Trying again every few seconds.')}</p>}
    {waiting && !stopped && <p className="note">{t('KRA is not answering. An order slip is given now, and the tax receipt can be printed from Sales once KRA signs it.')}</p>}
    {refused && <p className="note bad">{sale.sig_error} {t('The sale is saved. Fix the cause, then send it again from Settings, eTIMS.')}</p>}
    <div className="bar"><button className="btn main big grow" autoFocus onClick={onDone}>{again ?? t('Done')}</button>{!stopped && !refused && <><button className="btn big" onClick={() => printSale(sale, core)}>{t('Print')}</button><a className="btn big" target="_blank" rel="noopener" href={shareLink(sale, core)}>WhatsApp</a></>}</div>
    {!stopped && !refused && <Paper blocks={buildReceipt(sale, s, t)} s={s} />}
  </Dialog>;
}
