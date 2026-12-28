import { useEffect, useMemo, useRef, useState } from 'react';
import { discountOf, lineGross } from '../../shared/calc.ts';
import { qtyText, toQty } from '../../shared/format.ts';
import { api, Check, Dialog, Failed, Field, Icon, newId, Steps, useCore, useLive, useLoad, type Row } from './core.tsx';
import { Pay } from './Pay.tsx';
import { printPaper } from './Receipt.tsx';
import { useScan } from './scan.ts';
import { Amount, Choose, Price, Shelf, type Dish } from './Shelf.tsx';
import { DiscountBox, FindCustomer } from './Till.tsx';
import { Away, goTo, Guests, minutes, nameOf, stateOf } from './Tables.tsx';

const WORD: Record<string, string> = { new: 'Not sent yet', sent: 'In the kitchen', ready: 'Ready', served: 'Served' };
const net = (i: Row, qty = i.qty) => { const g = lineGross(i.price, qty); return g - discountOf(i.disc, g); };
const ids = (m: Row[]) => m.map((x) => x.id).join();
type Box = { k: string; product?: Row; item?: Row; price?: number; qty?: number; pay?: { items?: Row[]; total: number; ways?: number } };

/** One table or takeaway: add dishes on one side, see the order on the other. Every tap is saved, so two waiters can work on it. */
export function Order({ uid }: { uid: string }) {
  const core = useCore(), { s, t, plain, cash, say, miss, attempt, can, approved } = core, live = useLive<Row>(`/api/orders/${uid}`, 3000), o = live.data;
  const [q, setQ] = useState(''), [open, setOpen] = useState(''), [box, setBox] = useState<Box | null>(null), [side, setSide] = useState<'shelf' | 'cart'>('shelf'), find = useRef<HTMLInputElement>(null), now = useRef<Row | null>(null), queue = useRef<Promise<unknown>>(Promise.resolve()), end = useRef<HTMLDivElement>(null);
  if (o) now.current = o;
  const put = (r?: Row) => { if (r) { now.current = r; live.setData(r); } return r; };
  // One change at a time, each made to the order as the one before it left it.
  const act = (path: string, body: Row, method = 'POST') => { const run = queue.current.then(async () => put(await attempt(() => api(method, `/api/orders/${uid}${path}`, body)))); queue.current = run; return run; };
  const ask = async (path: string, body: Row, method = 'POST') => put(await approved((approvals) => api(method, `/api/orders/${uid}${path}`, { ...body, approvals })));

  const place = (product: Row, d: Dish = { mods: [], note: '', qty: 1000 }, price?: number) => {
    setQ(''); find.current?.focus();
    const run = queue.current.then(() => attempt(async () => {
      const same = !product.weighed && price === undefined && now.current?.items.find((i: Row) => i.state === 'new' && i.product_id === product.id && i.price === product.now + d.mods.reduce((a, m) => a + m.price, 0) && !i.disc && !i.paid && (i.note ?? '') === d.note && ids(i.mods) === ids(d.mods));
      const r = put(same ? await api('PUT', `/api/orders/${uid}/items/${same.uid}`, { qty: same.qty + d.qty }) : await api('POST', `/api/orders/${uid}/items`, { items: [{ uid: newId(), productId: product.id, qty: d.qty, mods: d.mods.map((m) => m.id), note: d.note || undefined, price }] }));
      setOpen(same ? same.uid : r!.items.at(-1).uid); setTimeout(() => end.current?.scrollIntoView({ block: 'nearest' }), 30);
    }));
    queue.current = run;
  };
  const pick = (product: Row, price?: number, qty = 1000) => {
    if (product.open_price && price === undefined) return setBox({ k: 'price', product });
    if (product.choices.length) return setBox({ k: 'choose', product, price, qty });
    if (product.weighed && qty === 1000) return setBox({ k: 'weigh', product, price });
    setBox(null); place(product, { mods: [], note: '', qty }, price);
  };
  const take = async (text: string, scanned: boolean) => {
    const [, times, rest] = /^(\d{1,3})\s*[*x×]\s*(.+)$/i.exec(text) ?? [null, '', text], many = times ? toQty(times)! : 1000, bad = scanned ? miss : (m: string) => say(m, true);
    try { const r = await api('GET', `/api/scan/${encodeURIComponent(rest)}`); return pick(r.product, undefined, r.code ? r.qty : many); } catch (e: any) { if (e.status !== 404) return bad(e.message); }
    const found = scanned ? [] : (await attempt(() => api('GET', `/api/products?menu=1&limit=2&q=${encodeURIComponent(rest)}`)))?.rows ?? [];
    if (found.length === 1) pick(found[0], undefined, many); else if (!found.length) bad(`${t('Nothing found for')} ${rest}`);
  };
  useScan(({ code }) => { if (now.current?.state === 'open') { setQ(''); void take(code, true); } });
  const have = useMemo(() => { const m = new Map<number, number>(); for (const i of o?.items ?? []) if (i.voided === null) m.set(i.product_id, (m.get(i.product_id) ?? 0) + i.qty); return m; }, [o]);
  useEffect(() => { if (o && ['merged', 'cancelled'].includes(o.state)) goTo(''); }, [o?.state]);
  if (!o) return live.error ? <div className="page"><Failed error={live.error} retry={live.load} /><button className="btn" onClick={() => goTo('')}>{t('Back to the tables')}</button></div> : null;

  const wanted = o.items.filter((i: Row) => i.voided === null), fresh = wanted.filter((i: Row) => i.state === 'new'), ready = wanted.filter((i: Row) => i.state === 'ready'), cooking = wanted.filter((i: Row) => i.state === 'sent'), isOpen = o.state === 'open', sum = (l: Row[]) => l.reduce((a, i) => a + i.qty / (i.unit ? i.qty : 1000), 0);
  const bill = o.bill, st = stateOf({ ...o, fresh: fresh.length, ready: ready.length, cooking: cooking.length, items: wanted.length, paid: o.sales.length }, t), name = nameOf(o, t), already = o.sales.reduce((a: number, x: Row) => a + x.total, 0);
  const leave = () => goTo('');
  const send = async () => { if (await act('/send', {})) { say('Sent to the kitchen'); if (o.kind === 'table') leave(); } };
  const print = async (items?: Row[]) => { const r = await attempt(() => api('POST', `/api/orders/${uid}/print`, { items })); if (r && !r.printed) await printPaper(r.blocks, core); if (r) void live.load(); };
  const pay = async (items?: Row[], ways?: number) => { await queue.current; const b = await attempt(() => api('POST', `/api/orders/${uid}/bill`, { items })); if (!b) return; const shift = s.till.requireShift ? await attempt(() => api('GET', '/api/shift')) : true; if (!shift) return say('Open the till before selling.', true); setBox({ k: 'pay', pay: { items, total: b.totals.total, ways } }); };

  return <div className="till" data-show={isOpen ? side : 'cart'}>
    {isOpen && <div className="swap"><button className={`btn ${side === 'shelf' ? 'main' : ''}`} onClick={() => setSide('shelf')}>{t('Menu')}</button><button className={`btn ${side === 'cart' ? 'main' : ''}`} onClick={() => setSide('cart')}>{name} {bill ? cash(bill.totals.total) : ''}</button></div>}
    {isOpen ? <Shelf q={q} setQ={setQ} find={find} have={have} onEnter={() => { const text = (find.current?.value ?? '').trim(); if (text) void take(text, false); }} onPick={(p) => pick(p)} /> : <section className="shelf"><div className="empty" style={{ gridRow: '1 / -1' }}><h2>{o.handed ? t('This order is finished.') : t('Paid. The food still has to go out.')}</h2>{!o.handed && <button className="btn main big" onClick={() => act('/hand', {})}>{t('Handed over')}</button>}<button className="btn" onClick={leave}>{t('Back to the tables')}</button></div></section>}
    <section className="cart" aria-label={name}>
      <div className="who"><button className="back" aria-label={t('Back to the tables')} onClick={leave}><Icon name="back" /></button><div className="grow"><h1>{name}</h1><div className="soft num">{[o.guests && `${o.guests} ${t('guests')}`, o.kind !== 'table' ? o.name : `${t('Order')} ${o.no}`, o.staff_name, minutes(o.opened, t)].filter(Boolean).join(', ')}</div></div><span className={`tag ${st.state === 'ready' ? 'good' : ''}`}>{st.word}</span></div>
      <div className="lines">
        {o.address && <p className="note" style={{ margin: 12 }}>{o.address}{o.phone && `, ${o.phone}`}</p>}{o.note && <p className="note" style={{ margin: 12 }}><b>{o.note}</b></p>}
        {!o.items.length && <div className="empty"><p>{t('Tap a dish to add it.')}</p></div>}
        {o.items.map((i: Row) => { const gone = i.voided !== null, on = open === i.uid && !gone && isOpen, part = i.paid > 0; return <div key={i.uid} className="new">
          <button className={`line ${gone ? 'gone' : ''}`} aria-expanded={on} disabled={gone} onClick={() => setOpen(on ? '' : i.uid)}><span className="q">{qtyText(i.qty)}{i.unit && ` ${i.unit}`}</span><span className="name">{i.name}</span><span className="t">{plain(net(i))}</span>
            {i.mods.length > 0 && <small>{i.mods.map((m: Row) => m.name).join(', ')}</small>}{i.note && <small><b>{i.note}</b></small>}{i.disc && !gone && <small>{t('Discount')} {plain(lineGross(i.price, i.qty) - net(i))}</small>}
            {gone ? <small>{t('Cancelled')}: {i.reason}, {i.void_by}</small> : <span className={`mark ${i.state}`}>{t(WORD[i.state])}{part && `, ${t('paid')}${i.paid < i.qty ? ` ${qtyText(i.paid)}` : ''}`}</span>}</button>
          {on && <div className="edit">{i.state === 'new' ? <>{!i.unit && <><button className="btn small" aria-label={t('One less')} onClick={() => (i.qty <= 1000 ? act('/void', { uid: newId(), item: i.uid }) : act(`/items/${i.uid}`, { qty: i.qty - 1000 }, 'PUT'))}>−</button><button className="btn small" aria-label={t('One more')} onClick={() => act(`/items/${i.uid}`, { qty: i.qty + 1000 }, 'PUT')}>+</button></>}
            <button className="btn small" onClick={async () => { const p = (await attempt(() => api('GET', `/api/products?limit=1&after=${i.product_id - 1}`)))?.rows[0]; if (p?.id === i.product_id) setBox({ k: 'change', item: i, product: p }); else if (p) say('That product is no longer sold.', true); }}>{t('Change')}</button></> : i.state !== 'served' && <button className="btn small" onClick={() => act('/served', { items: [i.uid] })}>{t('Served')}</button>}
            {!part && <button className="btn small" onClick={() => setBox({ k: 'disc', item: i })}>{t('Discount')}</button>}{i.paid < i.qty && <button className="btn small bad" onClick={() => (i.state === 'new' ? act('/void', { uid: newId(), item: i.uid }) : setBox({ k: 'void', item: i }))}>{i.state === 'new' ? t('Remove') : t('Cancel this')}</button>}</div>}
        </div>; })}<div ref={end} />
      </div>
      <div className="pay">
        <div className="board">{bill && bill.totals.discount > 0 && <><span>{t('Discount')}</span><span>−{plain(bill.totals.discount)}</span></>}{bill?.order.service > 0 && <><span>{t('Service charge')} {s.service.rate}%</span><span>{plain(bill.order.service)}</span></>}{bill && bill.totals.tax > 0 && <><span>{t('Tax')}</span><span>{plain(bill.totals.tax)}</span></>}{already > 0 && <><span>{t('Already paid')}</span><span>{plain(already)}</span></>}<strong>{isOpen ? (already ? t('Left to pay') : t('Total')) : t('Paid')}<b data-total={bill?.totals.total ?? 0}>{cash(isOpen ? bill?.totals.total ?? 0 : already)}</b></strong></div>
        {isOpen && <div className="acts">
          {ready.length > 0 && <button className="btn go big wide" onClick={() => act('/served', {})}>{t('Food is on the table')} ({sum(ready)})</button>}
          {fresh.length > 0 && <button className="btn main big wide" onClick={send}>{t('Send to the kitchen')} ({sum(fresh)})</button>}
          {can('sell') && <button className={`btn big ${fresh.length ? '' : 'main'}`} disabled={!bill} onClick={() => pay()}>{t('Pay')}</button>}{can('sell') && <button className="btn big" disabled={!bill} onClick={() => setBox({ k: 'split' })}>{t('Split the bill')}</button>}
          <button className="btn" disabled={!bill} onClick={() => print()}>{t('Print the bill')}</button><button className="btn" onClick={() => setBox({ k: 'more' })}>{t('More')}</button>
          {o.kind === 'delivery' && !o.handed && !fresh.length && wanted.length > 0 && <button className="btn wide" onClick={() => act('/hand', {})}>{t('Out for delivery')}</button>}
        </div>}
      </div>
    </section>
    {box?.k === 'price' && <Price product={box.product!} onClose={() => setBox(null)} onDone={(price) => pick(box.product!, price)} />}
    {box?.k === 'weigh' && <Amount title={box.product!.name} unit={box.product!.unit || 'kg'} label={t('Add to the order')} onClose={() => setBox(null)} onDone={(qty) => { setBox(null); place(box.product!, { mods: [], note: '', qty }, box.price); }} />}
    {box?.k === 'choose' && <Choose product={box.product!} price={box.price} start={{ qty: box.qty }} notes label={t('Add to the order')} onClose={() => setBox(null)} onDone={(d) => { setBox(null); place(box.product!, d, box.price); }} />}
    {box?.k === 'change' && box.product && <Choose product={box.product} price={box.item!.price - box.item!.mods.reduce((a: number, m: Row) => a + m.price, 0)} start={{ mods: box.item!.mods, note: box.item!.note ?? '', qty: box.item!.qty }} notes label={t('Save')} onClose={() => setBox(null)} onDone={(d) => { setBox(null); void act(`/items/${box.item!.uid}`, { mods: d.mods.map((m) => m.id), note: d.note, qty: d.qty }, 'PUT'); }} />}
    {box?.k === 'disc' && <DiscountBox title={box.item!.name} start={box.item!.disc} onClose={() => setBox(null)} onDone={(disc) => { setBox(null); void ask(`/items/${box.item!.uid}`, { disc }, 'PUT'); }} />}
    {box?.k === 'void' && <Cancel item={box.item!} onClose={() => setBox(null)} onDone={(x) => { setBox(null); void ask('/void', { uid: newId(), item: box.item!.uid, ...x }); }} />}
    {box?.k === 'split' && <Split order={o} onClose={() => setBox(null)} onItems={(items) => pay(items)} onWays={(n) => pay(undefined, n)} onPrint={print} />}
    {box?.k === 'more' && <More order={o} name={name} ask={ask} act={act} onClose={() => { setBox(null); void live.load(); }} />}
    {box?.k === 'pay' && <Pay title={`${name}, ${t('payment')}`} total={box.pay!.total} customer={o.customer} ways={box.pay!.ways} tips body={{ order: uid, items: box.pay!.items }} onClose={() => { setBox(null); void live.load(); }} onStale={async () => { const b = await api('POST', `/api/orders/${uid}/bill`, { items: box.pay!.items }); setBox({ ...box, pay: { ...box.pay!, total: b.totals.total } }); void live.load(); }}
      onDone={async () => { setBox(null); const r = put(await attempt(() => api('GET', `/api/orders/${uid}`))); if (r && r.state !== 'open') leave(); }} />}
  </div>;
}

const REASONS = ['Wrong order', 'The guest changed their mind', 'It took too long', 'Not as ordered'];
/** Cancelling food the kitchen already has: how much, why, and whether the ingredients are gone. */
function Cancel({ item, all, onClose, onDone }: { item?: Row; all?: boolean; onClose: () => void; onDone: (x: Row) => void }) {
  const { t } = useCore(), most = item ? item.qty - item.paid : 0, [qty, setQty] = useState(most), [reason, setReason] = useState(''), [made, setMade] = useState(item ? item.state !== 'sent' : false);
  return <Dialog title={all ? t('Cancel the whole order?') : `${t('Cancel')} ${item!.name}`} onClose={onClose} width={460}><form className="form" onSubmit={(e) => { e.preventDefault(); onDone({ ...(item ? { qty } : {}), reason, made }); }}>
    {item && !item.unit && most > 1000 && <div className="bar"><span className="grow">{t('How many?')}</span><Steps label={t('How many?')} value={qty / 1000} max={most / 1000} onChange={(n) => setQty(n * 1000)} /></div>}
    <div className="tabs">{REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === t(r)} onClick={() => setReason(t(r))}>{t(r)}</button>)}</div>
    <Field label={t('Why?')} hint={t('The owner sees this in Reports.')}><input required autoFocus value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    <Check label={t('It was already made')} hint={t('The ingredients are taken out of stock as wasted.')} value={made} onChange={setMade} />
    <div className="bar end"><button type="button" className="btn" onClick={onClose}>{t('Keep it')}</button><button className="btn main">{all ? t('Cancel the order') : t('Cancel this')}</button></div></form></Dialog>;
}
function Split({ order, onClose, onItems, onWays, onPrint }: { order: Row; onClose: () => void; onItems: (items: Row[]) => void; onWays: (n: number) => void; onPrint: (items: Row[]) => void }) {
  const { t, cash, plain } = useCore(), [how, setHow] = useState<'items' | 'even'>('items'), [take, setTake] = useState<Record<string, number>>({}), [n, setN] = useState(Math.max(2, order.guests ?? 2)), due = order.items.filter((i: Row) => i.voided === null && i.qty > i.paid), items = due.filter((i: Row) => take[i.uid]).map((i: Row) => ({ uid: i.uid, qty: take[i.uid] }));
  const sum = useLoadBill(order.uid, items), whole = order.bill?.totals.total ?? 0;
  return <Dialog title={t('Split the bill')} onClose={onClose} width={620}><div className="form">
    <div className="tabs"><button aria-pressed={how === 'items'} onClick={() => setHow('items')}>{t('By what they had')}</button><button aria-pressed={how === 'even'} onClick={() => setHow('even')}>{t('Evenly')}</button></div>
    {how === 'items' ? <><p className="soft">{t('Choose what this guest pays for. The rest stays on the order.')}</p>
      <div className="table"><table><tbody>{due.map((i: Row) => { const left = i.qty - i.paid, one = !!i.unit || !!i.disc || left === 1000, got = take[i.uid] ?? 0; return <tr key={i.uid}><td>{i.name}{i.mods.length > 0 && <div className="soft">{i.mods.map((m: Row) => m.name).join(', ')}</div>}</td><td className="r">{plain(net(i, left))}</td><td className="r">{one ? <button className={`btn ${got ? 'main' : ''}`} aria-pressed={!!got} aria-label={`${t('Choose')} ${i.name}`} onClick={() => setTake({ ...take, [i.uid]: got ? 0 : left })}>{got ? t('Chosen') : t('Choose')}</button> : <Steps label={i.name} min={0} max={left / 1000} value={got / 1000} onChange={(x) => setTake({ ...take, [i.uid]: x * 1000 })} />}</td></tr>; })}</tbody></table></div>
      <div className="bar"><button className="btn" disabled={!items.length} onClick={() => onPrint(items)}>{t('Print this bill')}</button><button className="btn main big grow" disabled={!items.length || sum === null} onClick={() => onItems(items)}>{t('Pay')} {items.length > 0 && sum !== null ? cash(sum) : ''}</button></div></>
      : <><div className="bar"><span className="grow">{t('How many people?')}</span><Steps label={t('How many people?')} min={2} max={50} value={n} onChange={setN} /></div><p className="note">{t('About')} <b className="num">{cash(Math.ceil(whole / n))}</b> {t('each. Everyone pays on one receipt, in any way they like.')}</p><button className="btn main big" onClick={() => onWays(n)}>{t('Start with the first person')}</button></>}
  </div></Dialog>;
}
/** What the chosen items come to with their share of discount, service charge and tax, worked out by the shop computer. */
function useLoadBill(uid: string, items: Row[]) {
  const [sum, setSum] = useState<number | null>(null), key = JSON.stringify(items);
  useEffect(() => { let on = true; setSum(null); if (items.length) api('POST', `/api/orders/${uid}/bill`, { items }).then((b) => { if (on) setSum(b.totals.total); }, () => {}); return () => { on = false; }; }, [key]);
  return sum;
}
function More({ order: o, name, ask, act, onClose }: { order: Row; name: string; ask: (p: string, b: Row, m?: string) => Promise<Row | undefined>; act: (p: string, b: Row, m?: string) => Promise<Row | undefined>; onClose: () => void }) {
  const { t, s, can, plain, say } = useCore(), [at, setAt] = useState(''), room = useLoad<Row>(at === 'move' || at === 'merge' ? '/api/floor' : null), charged = o.service === null ? s.service.on && s.service.kinds.includes(o.kind) : !!o.service;
  const edit = async (x: Row) => { if (await act('', x, 'PUT')) onClose(); }, busy = new Set(room.data?.orders.filter((x: Row) => x.state === 'open').map((x: Row) => x.table_id));
  if (at === 'guests') return <Guests table={{ name: o.table_name, seats: 8 }} start={o.guests} onClose={onClose} onDone={(guests) => edit({ guests })} />;
  if (at === 'details') return <Away kind={o.kind} start={{ name: o.name ?? '', phone: o.phone ?? '', address: o.address ?? '', note: o.note ?? '' }} onClose={onClose} onDone={edit} />;
  if (at === 'customer') return <FindCustomer onClose={onClose} onDone={(c) => edit({ customerId: c.id })} />;
  if (at === 'disc') return <DiscountBox title={t('Discount on the whole order')} start={o.disc} onClose={onClose} onDone={async (disc) => { if (await ask('', { disc }, 'PUT')) onClose(); }} />;
  if (at === 'cancel') return <Cancel all onClose={onClose} onDone={async (x) => { if (await ask('/cancel', x)) { say('Order cancelled'); goTo(''); } }} />;
  if (at === 'move') return <Dialog title={t('Move to which table?')} onClose={onClose} width={560}><div className="form">{room.data?.areas.map((a: Row) => <div key={a.id} className="field">{a.name}<div className="opts" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))' }}>{a.tables.map((x: Row) => <button key={x.id} className="opt" disabled={busy.has(x.id)} onClick={async () => { if (await act('/move', { tableId: x.id })) onClose(); }}>{x.name}<small>{busy.has(x.id) ? t('taken') : `${x.seats} ${t('seats')}`}</small></button>)}</div></div>)}</div></Dialog>;
  if (at === 'merge') { const others = room.data?.orders.filter((x: Row) => x.state === 'open' && x.uid !== o.uid) ?? []; return <Dialog title={t('Put together with which order?')} onClose={onClose} width={520}><div className="form"><p className="soft">{t('Everything here moves onto the order you choose, and this one closes.')}</p>{room.data && !others.length && <p>{t('There is no other open order.')}</p>}<div className="opts">{others.map((x: Row) => <button key={x.uid} className="opt" onClick={async () => { if (await act('/merge', { into: x.uid })) goTo(x.uid); }}>{nameOf(x, t)}<small>{plain(x.total)}</small></button>)}</div></div></Dialog>; }
  const rows: [string, string, string, boolean?][] = [['guests', 'Guests', o.guests ? String(o.guests) : '', o.kind !== 'table'], ['details', 'Details', [o.name, o.phone].filter(Boolean).join(', ')], ['customer', 'Customer', o.customer?.name ?? ''], ['move', 'Move to another table', ''], ['merge', 'Put together with another order', ''], ['disc', 'Discount', o.disc ? (o.disc.kind === 'pct' ? `${o.disc.value}%` : plain(o.disc.value)) : '']];
  return <Dialog title={name} onClose={onClose} width={480}><div className="form" style={{ gap: 8 }}>
    {rows.filter((r) => !r[3]).map(([k, l, v]) => <button key={k} className="btn" style={{ justifyContent: 'space-between' }} onClick={() => setAt(k)}>{t(l)}<span className="soft">{v}</span></button>)}
    {s.service.productId > 0 && <Check label={`${t('Service charge')} ${s.service.rate}%`} hint={can('discount') ? undefined : t('A manager approves this.')} value={charged} onChange={(on) => void ask('', { service: on }, 'PUT')} />}
    <button className="btn bad" onClick={() => setAt('cancel')}>{t('Cancel the order')}</button></div></Dialog>;
}
