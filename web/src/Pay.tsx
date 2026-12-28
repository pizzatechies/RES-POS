import { useEffect, useRef, useState } from 'react';
import { cashRound } from '../../shared/calc.ts';
import { buildReceipt } from '../../shared/receipt.ts';
import { api, Dialog, Field, MoneyInput, newId, useCore, type Row } from './core.tsx';
import { Paper, printSale, shareLink } from './Receipt.tsx';
import { passOn, useScan } from './scan.ts';
import { useTotals, wireLines, type Cart } from './Till.tsx';

interface Part { method: string; amount: number; tendered?: number; ref?: string }
export function Pay({ cart, method, onClose, onDone, onPrices }: { cart: Cart; method?: string; onClose: () => void; onDone: () => void; onPrices: (p: Map<number, Row>) => void }) {
  const core = useCore(), { s, t, cash, plain } = core, totals = useTotals(cart), id = useRef(newId()), methods = s.payments.filter((m) => m.on && (cart.customer || (m.kind !== 'account' && m.kind !== 'points')) && (m.kind !== 'points' || s.points.on));
  const [how, setHow] = useState(method ?? methods[0].id), [parts, setParts] = useState<Part[]>([]), [typed, setTyped] = useState<number | null>(null), [ref, setRef] = useState(''), [busy, setBusy] = useState(false), [sale, setSale] = useState<Row | null>(null);
  const m = methods.find((x) => x.id === how) ?? methods[0], left = totals.total - parts.reduce((a, p) => a + p.amount, 0), isCash = m.kind === 'cash', due = isCash ? cashRound(left, s.cashRounding) : left;
  const most = m.kind === 'points' ? Math.min(left, (cart.customer?.points ?? 0) * s.points.value) : m.kind === 'account' ? Math.min(left, Math.max(0, cart.customer!.credit_limit - cart.customer!.balance)) : due;
  const amount = typed ?? most, full = amount >= due, change = isCash ? amount - due : 0;
  // Scans are kept out of here. This is for a code typed by hand: no one hands over ten times the bill in millions.
  const scanned = isCash && amount > due * 10 && amount >= 1e6 * 10 ** s.decimals;
  useEffect(() => { setTyped(null); setRef(''); }, [how, parts.length]);

  const finish = async (last?: Part) => {
    setBusy(true);
    const payments = last ? [...parts, last] : parts;
    const r = await core.approved(async (approvals) => {
      try { return await api('POST', '/api/checkout', { uid: id.current, lines: wireLines(cart), cartDisc: cart.cartDisc, customerId: cart.customer?.id, buyerPin: cart.buyerPin || undefined, payments, total: totals.total, approvals }); }
      catch (e: any) {
        if (e.data?.totals) { const fresh = new Map<number, Row>(); for (const l of cart.lines) { const p = (await api('GET', `/api/products?limit=1&after=${l.product.id - 1}`)).rows[0]; if (p?.id === l.product.id) fresh.set(p.id, p); } onPrices(fresh); setParts([]); }
        throw e;
      }
    });
    setBusy(false);
    if (r) setSale(r);
  };
  const go = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || scanned) return;
    if (totals.total === 0) return void finish({ method: how, amount: 0 });
    if (amount <= 0) return;
    if (full) return void finish({ method: how, amount: due, ...(isCash ? { tendered: amount } : {}), ref: ref || undefined });
    setParts([...parts, { method: how, amount, ref: ref || undefined }]);
  };
  if (sale) return <Finished sale={sale} onDone={onDone} onSale={setSale} />;
  const notes = isCash ? [...new Set([due, ...(s.till.quickCash.length ? s.till.quickCash : [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map((n) => n * 10 ** s.decimals)).map((n) => Math.ceil(due / n) * n)])].sort((a, b) => a - b).slice(0, 5) : [];
  return <Dialog title={t('Take payment')} onClose={onClose} width={560}><form className="form" onSubmit={go}>
    <div className="bar"><div className="grow"><span className="soft">{parts.length ? t('Left to pay') : t('To pay')}</span><div className="due">{cash(due)}</div></div></div>
    {parts.map((p, i) => <div className="bar" key={i}><span className="grow">{t(methods.find((x) => x.id === p.method)!.label)}</span><b className="num">{plain(p.amount)}</b><button type="button" className="btn small" onClick={() => setParts(parts.filter((_, n) => n !== i))}>{t('Remove')}</button></div>)}
    <div className="tabs" role="group" aria-label={t('Payment type')}>{methods.map((x) => <button key={x.id} type="button" aria-pressed={x.id === how} onClick={() => setHow(x.id)}>{t(x.label)}</button>)}</div>
    {m.kind === 'points' && <p className="note">{cart.customer!.name}: {cart.customer!.points} {s.points.name}, {t('worth')} {cash(cart.customer!.points * s.points.value)}</p>}
    {m.kind === 'account' && <p className="note">{cart.customer!.name} {t('owes')} {cash(cart.customer!.balance)}. {t('Credit limit')} {cash(cart.customer!.credit_limit)}.</p>}
    <Field label={isCash ? t('Cash received') : t('Amount')}><MoneyInput key={`${how}${parts.length}`} autoFocus value={amount} onChange={(v) => setTyped(v ?? 0)} /></Field>
    {notes.length > 1 && <div className="keys">{notes.map((n) => <button key={n} type="button" className="btn" style={{ flexBasis: 84 }} onClick={() => { setTyped(n); }}>{plain(n)}</button>)}</div>}
    {m.askRef && <Field label={t('Payment code')} hint={t('For example the M-Pesa code. You can leave it empty.')}><input value={ref} autoCapitalize="characters" onChange={(e) => setRef(e.target.value)} /></Field>}
    {scanned && <p className="note bad">{t('That looks like a barcode, not cash. Type the cash you received.')}</p>}
    {isCash && change > 0 && !scanned && <p className="note good">{t('Change')}: <b className="num">{cash(change)}</b></p>}
    <button className="btn main big" disabled={busy || scanned || (amount <= 0 && totals.total > 0) || (!isCash && amount > due)}>{busy ? t('Working') : full ? t('Finish sale') : `${t('Take')} ${cash(amount)}`}</button>
  </form></Dialog>;
}

export function Finished({ sale, onDone, onSale }: { sale: Row; onDone: () => void; onSale: (s: Row) => void }) {
  const core = useCore(), { t, cash, s } = core, waiting = sale.sig_state === 'pending', stopped = waiting && s.etims.offline === 'stop', refused = sale.sig_state === 'rejected', printed = useRef(false);
  const paid = sale.payments.find((p: Row) => p.tendered > p.amount), change = paid ? paid.tendered - paid.amount : 0;
  // The next customer's first item starts the next sale. A receipt that is not ready keeps this window open.
  useScan((x) => { if (sale.kind === 'refund' || stopped || refused) return core.miss('Finish with this window first, then scan again.'); passOn(x); onDone(); });
  useEffect(() => { if (!stopped && !refused && s.receipt.auto && !printed.current) { printed.current = true; void printSale(sale, core); } }, [sale.sig_state]);
  useEffect(() => { if (!waiting) return; const timer = setInterval(async () => { const r = await api('POST', `/api/etims/sign/${sale.uid}`).catch(() => null); if (r && r.sig_state !== 'pending') onSale(r); }, 4000); return () => clearInterval(timer); }, [waiting, sale.uid]);
  return <Dialog title={sale.kind === 'refund' ? t('Refund done') : t('Sale done')} onClose={onDone} width={560}>
    {change > 0 && <div><span className="soft">{t('Change')}</span><div className="due">{cash(change)}</div></div>}
    {sale.kind === 'refund' && <div><span className="soft">{t('Give back')}</span><div className="due">{cash(sale.total + sale.rounding)}</div></div>}
    {stopped && <p className="note bad">{t('KRA has not signed this receipt yet, so it cannot be given to the customer. Trying again every few seconds.')}</p>}
    {waiting && !stopped && <p className="note">{t('KRA is not answering. An order slip is given now, and the tax receipt can be printed from Sales once KRA signs it.')}</p>}
    {refused && <p className="note bad">{sale.sig_error} {t('The sale is saved. Fix the cause, then send it again from Settings, eTIMS.')}</p>}
    <div className="bar"><button className="btn main big grow" autoFocus onClick={onDone}>{sale.kind === 'refund' ? t('Done') : t('Next customer')}</button>{!stopped && !refused && <><button className="btn big" onClick={() => printSale(sale, core)}>{t('Print')}</button><a className="btn big" target="_blank" rel="noopener" href={shareLink(sale, core)}>WhatsApp</a></>}</div>
    {!stopped && !refused && <Paper blocks={buildReceipt(sale, s, t)} s={s} />}
  </Dialog>;
}
