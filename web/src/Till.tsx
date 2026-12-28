import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { priceCart, type Discount } from '../../shared/calc.ts';
import { qtyText, toNumber, toQty } from '../../shared/format.ts';
import { serves } from '../../shared/settings.ts';
import { api, Dialog, Field, MoneyInput, newId, useCore, useLoad, type Row } from './core.tsx';
import { Amount, Choose, extras, Price, Shelf, type Mod } from './Shelf.tsx';
import { useScan } from './scan.ts';
import { Pay } from './Pay.tsx';
import { OpenTill, CashMove } from './CashUp.tsx';
import { CustomerForm } from './Customers.tsx';
import { RefundDialog } from './Sales.tsx';

export interface Line { key: string; product: Row; qty: number; price?: number; disc?: Discount | null; code?: string; amount?: number; mods?: Mod[]; note?: string }
export interface Cart { lines: Line[]; customer: Row | null; cartDisc: Discount | null; buyerPin: string; kind: 'counter' | 'takeaway'; name: string }
const EMPTY: Cart = { lines: [], customer: null, cartDisc: null, buyerPin: '', kind: 'counter', name: '' };
const saved = (): Cart => { try { return { ...EMPTY, ...JSON.parse(sessionStorage.getItem('cart') ?? '{}') }; } catch { return EMPTY; } };

export function useTotals(cart: Cart) {
  const { s } = useCore();
  return useMemo(() => priceCart(cart.lines.map((l) => ({ price: (l.price ?? l.product.now) + extras(l.mods), qty: l.qty, tax: l.product.tax, amount: l.price === undefined ? l.amount : undefined, disc: l.disc })), { taxes: s.taxes, inclusive: s.taxInclusive, cartDisc: cart.cartDisc }), [cart, s]);
}
export const wireLines = (cart: Cart) => cart.lines.map((l) => ({ productId: l.product.id, qty: l.qty, price: l.price, disc: l.disc, code: l.price === undefined ? l.code : undefined, mods: l.mods?.map((m) => m.id), note: l.note || undefined }));
const sameAs = (l: Line, x: Partial<Line>) => (l.note ?? '') === (x.note ?? '') && (l.mods ?? []).map((m) => m.id).join() === (x.mods ?? []).map((m) => m.id).join();

export function Till() {
  const core = useCore(), { s, t, cash, plain, say, miss, attempt, can } = core;
  const [cart, setCart] = useState<Cart>(saved), [open, setOpen] = useState(''), [q, setQ] = useState(''), [stamp, setStamp] = useState(0), food = serves(s);
  const [box, setBox] = useState<{ k: string; product?: Row; line?: Line; method?: string; x?: Partial<Line>; qty?: number } | null>(null), [side, setSide] = useState<'shelf' | 'cart'>('shelf'), find = useRef<HTMLInputElement>(null);
  const held = useLoad<Row[]>('/api/held'), shift = useLoad<Row | null>('/api/shift'), totals = useTotals(cart), end = useRef<HTMLDivElement>(null);
  useEffect(() => sessionStorage.setItem('cart', JSON.stringify(cart)), [cart]);

  const change = (f: (c: Cart) => Cart) => setCart((c) => f(c));
  const add = useCallback((product: Row, qty = 1000, x: Partial<Line> = {}, bad = (m: string) => say(m, true)) => {
    if (product.open_price && x.price === undefined) return setBox({ k: 'price', product });
    if (product.choices?.length && !x.mods) return setBox({ k: 'choose', product, x, qty });
    if (product.weighed && !x.code && qty === 1000 && !('qty' in x)) return setBox({ k: 'weigh', product });
    if (!s.till.allowNegativeStock && product.track && product.stock <= 0) return bad(`${product.name}: ${t('none left in stock')}`);
    setCart((c) => {
      const same = !product.weighed && !x.code && x.price === undefined ? c.lines.find((l) => l.product.id === product.id && l.price === undefined && !l.disc && !l.code && sameAs(l, x)) : undefined;
      if (same) { setOpen(same.key); return { ...c, lines: c.lines.map((l) => (l === same ? { ...l, product, qty: l.qty + qty } : l)) }; }
      const key = newId(); setOpen(key);
      return { ...c, lines: [...c.lines, { ...x, key, product, qty: x.qty ?? qty }] };
    });
    setQ(''); setTimeout(() => end.current?.scrollIntoView({ block: 'nearest' }), 30);
  }, [s, t]);

  /** A code, or "3*code" for several. Typed words may match a name instead; a scan never does, so it cannot sell the wrong thing. */
  const take = async (text: string, scanned: boolean) => {
    const [, times, rest] = (scanned ? /^(\d{1,3}(?:[.,]\d+)?)\*(.+)$/ : /^(\d+(?:[.,]\d+)?)\s*[*x×]\s*(.+)$/i).exec(text) ?? [null, '', text], many = times ? toQty(times)! : 1000, bad = scanned ? miss : (m: string) => say(m, true);
    try {
      const r = await api('GET', `/api/scan/${encodeURIComponent(rest)}`);
      const x: Partial<Line> = r.code ? { code: r.code, amount: r.amount, qty: r.qty } : times ? { qty: many } : {};
      flushSync(() => add(r.product, r.code ? r.qty : many, x, bad));
    } catch (e: any) {
      if (e.status !== 404) return bad(e.message);
      const found = scanned ? [] : (await attempt(() => api('GET', `/api/products?limit=2&q=${encodeURIComponent(rest)}`)))?.rows ?? [];
      if (found.length === 1) return add(found[0], many);
      const member = s.points.on && /^[\w+-]{5,}$/.test(rest) && !found.length ? await api('GET', `/api/member/${encodeURIComponent(rest)}`).catch(() => null) : null;
      if (member) { change((c) => ({ ...c, customer: member })); setQ(''); return; }
      if (!found.length) { bad(`${t('Nothing found for')} ${rest}`); if (!scanned) find.current?.select(); }
    }
  };
  const enter = async () => { const text = (find.current?.value ?? '').trim(); if (text) await take(text, false); else if (cart.lines.length) pay(); };
  // Scans are handled one after the other, in order, however fast they come.
  const queue = useRef(Promise.resolve());
  useScan(({ code }) => {
    const times = /^\s*(\d{1,3}(?:[.,]\d+)?)\s*[*x×]\s*$/i.exec(find.current?.value ?? '')?.[1];
    setQ('');
    queue.current = queue.current.then(() => (document.querySelector('dialog[open]') ? miss('Finish with this window first, then scan again.') : take(times ? `${times}*${code}` : code, true)));
  });
  const pay = (method?: string) => { if (!cart.lines.length) return; if (s.till.requireShift && !shift.data) setBox({ k: 'open' }); else setBox({ k: 'pay', method }); };
  /** Prices moved while this sale was open: show the new ones before anything is charged. */
  const fresh = async () => {
    const products = new Map<number, Row>(), options = new Map<string, Mod>();
    for (const l of cart.lines) { const p = (await api('GET', `/api/products?limit=1&after=${l.product.id - 1}`)).rows[0]; if (p?.id === l.product.id) products.set(p.id, p); }
    if (cart.lines.some((l) => l.mods?.length)) for (const c of await api<Row[]>('GET', '/api/choices')) for (const o of c.options) options.set(o.id, { id: o.id, name: o.name, price: o.price });
    change((c) => ({ ...c, lines: c.lines.map((l) => ({ ...l, product: products.get(l.product.id) ?? l.product, mods: l.mods?.map((m) => options.get(m.id) ?? m) })) }));
  };
  const clear = () => { setCart(EMPTY); setOpen(''); setBox(null); setSide('shelf'); find.current?.focus(); };
  const hold = async () => { if (!cart.lines.length) return; const r = await attempt(() => api('POST', '/api/held', { id: newId(), label: cart.customer?.name ?? `${cart.lines[0].product.name}${cart.lines.length > 1 ? ` +${cart.lines.length - 1}` : ''}`, cart })); if (r) { held.setData(r); clear(); say('Sale held'); } };

  const actions: Record<string, { label: string; key?: string; run: () => void; off?: boolean }> = {
    customer: { label: 'Customer', key: 'F4', run: () => setBox({ k: 'customer' }) }, discount: { label: 'Discount', key: 'F6', run: () => setBox({ k: 'disc' }), off: !cart.lines.length },
    hold: { label: 'Hold sale', key: 'F8', run: hold, off: !cart.lines.length }, held: { label: 'Held sales', run: () => setBox({ k: 'held' }), off: !held.data?.length }, refund: { label: 'Refund', run: () => setBox({ k: 'refund' }) },
    drawer: { label: 'Open drawer', run: () => void core.approved((approvals) => api('POST', '/api/drawer', { approvals })), off: !core.boot.device.direct }, cash: { label: 'Cash in or out', run: () => setBox({ k: 'cash' }), off: !shift.data || !can('cash') }, clear: { label: 'Clear sale', run: () => setBox({ k: 'clear' }), off: !cart.lines.length },
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const act = Object.values(actions).find((a) => a.key === e.key);
      if (e.key === 'F2') { e.preventDefault(); find.current?.focus(); find.current?.select(); }
      else if (e.key === 'F9') { e.preventDefault(); pay(); }
      else if (act) { e.preventDefault(); if (!act.off) act.run(); }
      // Anything typed on the till goes to the search box.
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) find.current?.focus();
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  });
  const edit = (key: string, x: Partial<Line> | null) => change((c) => ({ ...c, lines: x ? c.lines.map((l) => (l.key === key ? { ...l, ...x } : l)) : c.lines.filter((l) => l.key !== key) }));
  const step = (l: Line, by: number) => (l.qty + by <= 0 ? edit(l.key, null) : edit(l.key, { qty: l.qty + by }));
  const count = cart.lines.reduce((a, l) => a + (l.qty % 1000 ? 1 : l.qty / 1000), 0), methods = s.payments.filter((p) => p.on);

  return (
    <div className="till" data-show={side}>
      <div className="swap"><button className={`btn ${side === 'shelf' ? 'main' : ''}`} onClick={() => setSide('shelf')}>{t('Products')}</button><button className={`btn ${side === 'cart' ? 'main' : ''}`} onClick={() => setSide('cart')}>{t('Sale')} {count > 0 && `(${count})`} {cash(totals.total)}</button></div>
      <Shelf q={q} setQ={setQ} find={find} onEnter={() => void enter()} onPick={(p) => add(p)} quick stamp={stamp}>
        <div className="keys">{s.till.actions.filter((a) => actions[a]).map((a) => <button key={a} className="btn" disabled={actions[a].off} title={actions[a].key} onClick={actions[a].run}>{t(actions[a].label)}{a === 'held' && held.data?.length ? ` (${held.data.length})` : ''}</button>)}</div>
      </Shelf>
      <section className="cart" aria-label={t('Sale')}>
        <div className="who">{cart.customer ? <><div className="grow"><b>{cart.customer.name}</b><div className="soft num">{s.points.on ? `${cart.customer.points} ${s.points.name}` : cart.customer.phone}</div></div><button className="btn small" onClick={() => change((c) => ({ ...c, customer: null }))}>{t('Remove')}</button></> : <><span className="grow soft">{t('No customer')}</span><button className="btn small" onClick={() => setBox({ k: 'customer' })}>{t('Add customer')}</button></>}</div>
        <div className="lines">
          {!cart.lines.length && <div className="empty"><p>{t('Scan or tap a product to start.')}</p></div>}
          {cart.lines.map((l, i) => { const on = open === l.key, u = l.product.weighed ? l.product.unit || 'kg' : ''; return <div key={l.key} className="new">
            <button className="line" aria-expanded={on} onClick={() => setOpen(on ? '' : l.key)}><span className="q">{qtyText(l.qty)}{u && ` ${u}`}</span><span>{l.product.name}</span><span className="t">{plain(totals.lines[i].gross - totals.lines[i].discount)}</span>
              {!!l.mods?.length && <small>{l.mods.map((m) => m.name).join(', ')}</small>}{l.note && <small><b>{l.note}</b></small>}
              {(l.qty !== 1000 || totals.lines[i].discount > 0 || l.price !== undefined) && <small>{plain((l.price ?? l.product.now) + extras(l.mods))}{u && ` / ${u}`}{totals.lines[i].discount > 0 && `, ${t('Discount').toLowerCase()} ${plain(totals.lines[i].discount)}`}</small>}</button>
            {on && <div className="edit">{l.product.weighed ? <button className="btn small" onClick={() => setBox({ k: 'weigh', product: l.product, line: l })}>{t('Weight')}</button> : <><button className="btn small" aria-label={t('One less')} onClick={() => step(l, -1000)}>−</button><button className="btn small" aria-label={t('One more')} onClick={() => step(l, 1000)}>+</button><button className="btn small" onClick={() => setBox({ k: 'qty', line: l })}>{t('Quantity')}</button></>}
              {(food || !!l.product.choices?.length) && <button className="btn small" onClick={() => setBox({ k: 'choose', line: l, product: l.product })}>{t('Change')}</button>}<button className="btn small" onClick={() => setBox({ k: 'price', line: l, product: l.product })}>{t('Price')}</button><button className="btn small" onClick={() => setBox({ k: 'disc', line: l })}>{t('Discount')}</button><button className="btn small bad" onClick={() => edit(l.key, null)}>{t('Remove')}</button></div>}
          </div>; })}
          <div ref={end} />
        </div>
        <div className="pay">
          {food && cart.lines.some((l) => l.product.station) && <div className="bar" style={{ padding: '10px 14px', flexWrap: 'nowrap' }}><div className="tabs" style={{ flexWrap: 'nowrap' }}>{(['counter', 'takeaway'] as const).map((k) => <button key={k} aria-pressed={cart.kind === k} onClick={() => change((c) => ({ ...c, kind: k }))}>{t(k === 'counter' ? 'Eat here' : 'Takeaway')}</button>)}</div><input className="bare grow" value={cart.name} placeholder={t('Name to call')} aria-label={t('Name to call')} onChange={(e) => change((c) => ({ ...c, name: e.target.value }))} /></div>}
          <div className="board">{totals.discount > 0 && <><span>{t('Discount')}</span><span>−{plain(totals.discount)}</span></>}{totals.tax > 0 && <><span>{t('Tax')}</span><span>{plain(totals.tax)}</span></>}<strong>{t('Total')}<b data-total={totals.total}>{cash(totals.total)}</b></strong></div>
          <div className="pays">{methods.filter((m) => cart.customer || (m.kind !== 'account' && m.kind !== 'points')).filter((m) => m.kind !== 'points' || s.points.on).map((m, i) => <button key={m.id} className={`btn big ${i ? '' : 'main'}`} disabled={!cart.lines.length} title={i ? undefined : 'F9'} onClick={() => pay(m.id)}>{t(m.label)}</button>)}</div>
        </div>
      </section>
      {box?.k === 'pay' && <Pay total={totals.total} customer={cart.customer} method={box.method} tips={food} again={t('Next customer')} body={{ lines: wireLines(cart), cartDisc: cart.cartDisc, customerId: cart.customer?.id, buyerPin: cart.buyerPin || undefined, dining: food ? { kind: cart.kind, name: cart.name } : undefined }} onClose={() => setBox(null)} onDone={() => { clear(); setStamp((n) => n + 1); void shift.load(); }} onStale={fresh} />}
      {box?.k === 'open' && <OpenTill onClose={() => setBox(null)} onDone={async () => { await shift.load(); setBox(cart.lines.length ? { k: 'pay' } : null); }} />}
      {(box?.k === 'weigh' || box?.k === 'qty') && <Amount title={box.line?.product.name ?? box.product!.name} unit={box.k === 'weigh' ? (box.product!.unit || 'kg') : ''} start={box.line?.qty} onClose={() => setBox(null)} onDone={(qty) => { if (box.line) edit(box.line.key, { qty, code: undefined, amount: undefined }); else add(box.product!, qty, { qty }); setBox(null); find.current?.focus(); }} />}
      {box?.k === 'choose' && <Choose product={box.product!} notes={food} label={t(box.line ? 'Save' : 'Add to sale')} price={box.line?.price ?? box.x?.price} start={box.line ?? { qty: box.x?.qty ?? box.qty }} onClose={() => setBox(null)} onDone={(d) => { if (box.line) edit(box.line.key, { ...d, ...(d.qty !== box.line.qty ? { code: undefined, amount: undefined } : {}) }); else add(box.product!, d.qty, { ...box.x, ...d }); setBox(null); find.current?.focus(); }} />}
      {box?.k === 'price' && <Price start={box.line ? box.line.price ?? box.product!.now : null} product={box.product!} onClose={() => setBox(null)} onDone={(price) => { if (box.line) edit(box.line.key, { price: price === box.line.product.now && !box.line.product.open_price ? undefined : price }); else { setBox(null); return add(box.product!, 1000, { price }); } setBox(null); }} />}
      {box?.k === 'disc' && <DiscountBox start={box.line ? box.line.disc : cart.cartDisc} title={box.line ? box.line.product.name : t('Discount on the whole sale')} onClose={() => setBox(null)} onDone={(d) => { if (box.line) edit(box.line.key, { disc: d }); else change((c) => ({ ...c, cartDisc: d })); setBox(null); }} />}
      {box?.k === 'customer' && <FindCustomer pin={cart.buyerPin} onClose={() => setBox(null)} onPin={(buyerPin) => { change((c) => ({ ...c, buyerPin })); setBox(null); }} onDone={(customer) => { change((c) => ({ ...c, customer })); setBox(null); }} />}
      {box?.k === 'held' && <Dialog title={t('Held sales')} onClose={() => setBox(null)}><div className="form">{held.data?.map((h) => <div className="bar" key={h.id}><button className="btn grow" disabled={cart.lines.length > 0} onClick={async () => { const r = await attempt(() => api('DELETE', `/api/held/${h.id}`)); if (r) { held.setData(r); setCart({ ...EMPTY, ...h.cart }); setBox(null); } }}>{h.label}<span className="soft">{new Date(h.at).toLocaleTimeString(s.locale, { timeStyle: 'short' })}, {h.staff_name}</span></button></div>)}{cart.lines.length > 0 && <p className="note">{t('Finish or hold the current sale before opening another.')}</p>}</div></Dialog>}
      {box?.k === 'refund' && <RefundDialog onClose={() => { setBox(null); void shift.load(); }} />}
      {box?.k === 'cash' && <CashMove onClose={() => setBox(null)} />}
      {box?.k === 'clear' && <Dialog title={t('Clear this sale?')} onClose={() => setBox(null)} width={400}><p>{t('Every item will be removed.')}</p><div className="bar end"><button className="btn" onClick={() => setBox(null)}>{t('Keep it')}</button><button className="btn main" autoFocus onClick={clear}>{t('Clear sale')}</button></div></Dialog>}
    </div>
  );
}

export function DiscountBox({ title, start, onClose, onDone }: { title: string; start?: Discount | null; onClose: () => void; onDone: (d: Discount | null) => void }) {
  const { t, s } = useCore(), [kind, setKind] = useState<'pct' | 'amt'>(start?.kind ?? 'pct'), [pct, setPct] = useState(start?.kind === 'pct' ? String(start.value) : ''), [amt, setAmt] = useState<number | null>(start?.kind === 'amt' ? start.value : null), value = kind === 'pct' ? toNumber(pct) : amt;
  return <Dialog title={title} onClose={onClose} width={400}><form className="form" onSubmit={(e) => { e.preventDefault(); onDone(value ? { kind, value } : null); }}>
    <div className="tabs"><button type="button" aria-pressed={kind === 'pct'} onClick={() => setKind('pct')}>{t('Percent')}</button><button type="button" aria-pressed={kind === 'amt'} onClick={() => setKind('amt')}>{t('Amount')} ({s.currency})</button></div>
    {kind === 'pct' ? <><div className="keys">{[5, 10, 15, 20].map((p) => <button key={p} type="button" className="btn" style={{ flexBasis: 60 }} onClick={() => onDone({ kind, value: p })}>{p}%</button>)}</div><Field label={t('Percent off')}><input autoFocus inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} /></Field></> : <Field label={t('Amount off')}><MoneyInput autoFocus value={amt} onChange={setAmt} /></Field>}
    <div className="bar end">{start && <button type="button" className="btn" onClick={() => onDone(null)}>{t('Remove discount')}</button>}<button className="btn main" disabled={!value || value < 0 || (kind === 'pct' && value > 100)}>{t('Give discount')}</button></div></form></Dialog>;
}
export function FindCustomer({ pin = '', onClose, onDone, onPin }: { pin?: string; onClose: () => void; onDone: (c: Row) => void; onPin?: (pin: string) => void }) {
  const { t, s, attempt } = useCore(), [q, setQ] = useState(''), [adding, setAdding] = useState(false), [buyer, setBuyer] = useState(pin), list = useLoad<Row[]>(`/api/customers?q=${encodeURIComponent(q)}`);
  const card = async (code: string) => { const m = await attempt(() => api('GET', `/api/member/${encodeURIComponent(code)}`)); if (m) onDone(m); else setQ(code); };
  useScan(({ code }) => void card(code));
  if (adding) return <CustomerForm start={/^\+?[\d ]{6,}$/.test(q) ? { phone: q } : { name: q }} onClose={onClose} onDone={onDone} />;
  return <Dialog title={t('Customer')} onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (q.trim()) await card(q.trim()); }}>
    <Field label={t('Points card, phone or name')}><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} /></Field></form>
    <div className="form" style={{ gap: 6, maxHeight: 280, overflow: 'auto' }}>{list.data?.slice(0, 20).map((c) => <button key={c.id} className="btn" style={{ justifyContent: 'space-between' }} onClick={async () => { const m = s.points.mode === 'external' && c.card ? await attempt(() => api('GET', `/api/member/${encodeURIComponent(c.card)}`)) : c; onDone(m ?? c); }}><span>{c.name}</span><span className="soft num">{c.phone}</span></button>)}</div>
    <button className="btn" onClick={() => setAdding(true)}>{t('New customer')}</button>
    {s.etims.on && onPin && <form className="bar" onSubmit={(e) => { e.preventDefault(); onPin(buyer.trim().toUpperCase()); }}><div className="grow"><Field label={t('KRA PIN for the receipt')} hint={t('Only if the customer asks for it.')}><input value={buyer} placeholder="A123456789Z" onChange={(e) => setBuyer(e.target.value)} /></Field></div><button className="btn">{t('Use PIN')}</button></form>}
  </Dialog>;
}
