import { useEffect, useState } from 'react';
import { ORDER_KINDS, type Area, type OrderKind, type Table } from '../../shared/settings.ts';
import { api, Dialog, Failed, Field, newId, useCore, useLive, type Row } from './core.tsx';
import { Order } from './Order.tsx';
import { Plan } from './Plan.tsx';
import { FindCustomer } from './Till.tsx';

type T = (en: string) => string;
/** What is going on with an order, as a colour and always in words too. */
export function stateOf(o: Row, t: T): { state: string; word: string } {
  if (o.ready) return { state: 'ready', word: t('Food ready') };
  if (o.state === 'paid') return { state: 'done', word: o.cooking ? t('Paid, cooking') : t('Paid') };
  if (o.busy) return { state: 'bill', word: t('Paying') };
  if (o.fresh) return { state: 'seated', word: t('Not sent yet') };
  if (o.cooking) return { state: 'eating', word: t('Cooking') };
  if (o.billed || o.paid) return { state: 'bill', word: o.paid ? t('Partly paid') : t('Bill printed') };
  if (!o.items) return { state: 'seated', word: t('Just opened') };
  return { state: 'eating', word: o.kind === 'table' ? t('Eating') : t('To pay') };
}
export const minutes = (since: number, t: T) => { const m = Math.max(0, Math.floor((Date.now() - since) / 60_000)); return m < 100 ? `${m} ${t('min')}` : `${Math.floor(m / 60)} ${t('h')} ${m % 60} ${t('min')}`; };
export const nameOf = (o: Row, t: T) => (o.kind === 'table' ? `${t('Table')} ${o.table_name}` : `${t(ORDER_KINDS[o.kind as OrderKind])} ${o.no}`);
export const goTo = (uid: string) => { location.hash = uid ? `tables/${uid}` : 'tables'; };

export function Tables({ at }: { at?: string }) { return at ? <Order key={at} uid={at} /> : <Floor />; }

function Floor() {
  const { t, plain, attempt, s, can } = useCore(), live = useLive<{ areas: Area[]; orders: Row[] }>('/api/floor', 3000), [spot, setSpot] = useState(() => sessionStorage.getItem('area') ?? ''), [box, setBox] = useState<{ kind: OrderKind; table?: Table } | null>(null), d = live.data;
  useEffect(() => sessionStorage.setItem('area', spot), [spot]);
  if (!d) return live.error ? <Failed error={live.error} retry={live.load} /> : null;
  const area = d.areas.find((a) => a.id === spot) ?? d.areas[0], here = new Map(d.orders.filter((o) => o.kind === 'table' && o.state === 'open').map((o) => [o.table_id, o])), rest = d.orders.filter((o) => o.kind !== 'table' || o.state !== 'open');
  const start = async (x: Row) => { const o = await attempt(() => api('POST', '/api/orders', { uid: newId(), ...x })); if (o) goTo(o.uid); };
  const tap = (tb: Table) => { const o = here.get(tb.id); if (o) goTo(o.uid); else if (s.dining.askGuests) setBox({ kind: 'table', table: tb }); else void start({ kind: 'table', tableId: tb.id }); };
  return <div className="floor">
    <div className="bar"><h1>{t('Tables')}</h1><div className="tabs grow">{d.areas.length > 1 && d.areas.map((a) => <button key={a.id} aria-pressed={a.id === area?.id} onClick={() => setSpot(a.id)}>{a.name}{(() => { const n = a.tables.filter((x) => here.has(x.id)).length; return n ? ` (${n})` : ''; })()}</button>)}</div>
      <button className="btn" onClick={() => setBox({ kind: 'takeaway' })}>{t('New takeaway')}</button><button className="btn" onClick={() => setBox({ kind: 'delivery' })}>{t('New delivery')}</button></div>
    <div className="room">{area?.tables.length ? <Plan area={area} onTap={tap} look={(tb) => { const o = here.get(tb.id), st = o && stateOf(o, t); return { state: st?.state, guests: o ? o.guests ?? tb.seats : 0, label: `${t('Table')} ${tb.name}, ${st ? st.word : t('free')}`, lines: o ? <><span>{st!.word}</span><span>{minutes(st!.word === t('Cooking') ? o.last : o.opened, t)}</span></> : <span>{tb.seats} {t('seats')}</span> }; }} /> : <div className="empty"><p>{t('There are no tables yet.')}</p>{can('settings') && <a className="btn main" href="#settings/floor">{t('Draw the floor plan')}</a>}</div>}</div>
    <aside className="side"><h2>{t('Takeaway and delivery')}</h2>
      {!rest.length && <p className="soft">{t('Orders to collect or deliver show here.')}</p>}
      {rest.map((o) => { const st = stateOf(o, t); return <button key={o.uid} className="ord" data-state={st.state} onClick={() => goTo(o.uid)}><b>{nameOf(o, t)}</b><b className="num">{o.state === 'paid' ? t('Paid') : plain(o.total)}</b><small>{o.name || o.address || ''}</small><small>{minutes(o.opened, t)}</small><small style={{ gridColumn: '1 / -1', textAlign: 'start' }}>{st.word}</small></button>; })}</aside>
    {box?.kind === 'table' && <Guests table={box.table!} onClose={() => setBox(null)} onDone={(guests) => start({ kind: 'table', tableId: box.table!.id, guests })} />}
    {box && box.kind !== 'table' && <Away kind={box.kind} onClose={() => setBox(null)} onDone={(x) => start({ kind: box.kind, ...x })} />}
  </div>;
}
export function Guests({ table, start, onClose, onDone }: { table: { name: string; seats: number }; start?: number; onClose: () => void; onDone: (n: number) => void }) {
  const { t } = useCore(), [more, setMore] = useState(''), top = Math.min(12, Math.max(6, table.seats + 2));
  return <Dialog title={`${t('Table')} ${table.name}`} onClose={onClose} width={420}><div className="form"><h3 className="soft">{t('How many guests?')}</h3>
    <div className="pad" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>{Array.from({ length: top }, (_, i) => <button key={i} type="button" className={`btn ${start === i + 1 ? 'main' : ''}`} onClick={() => onDone(i + 1)}>{i + 1}</button>)}</div>
    <form className="bar" onSubmit={(e) => { e.preventDefault(); if (Number(more) > 0) onDone(Number(more)); }}><input className="bare grow" inputMode="numeric" pattern="\d{1,3}" value={more} placeholder={t('More guests')} aria-label={t('More guests')} onChange={(e) => setMore(e.target.value.replace(/\D/g, ''))} /><button className="btn" disabled={!more}>{t('Continue')}</button></form></div></Dialog>;
}
export function Away({ kind, start, onClose, onDone }: { kind: OrderKind; start?: Row; onClose: () => void; onDone: (x: Row) => void }) {
  const { t } = useCore(), [f, setF] = useState<Row>({ name: '', phone: '', address: '', note: '', ...start }), [find, setFind] = useState(false), on = (k: string) => ({ value: f[k] ?? '', onChange: (e: React.ChangeEvent<any>) => setF({ ...f, [k]: e.target.value }) });
  if (find) return <FindCustomer onClose={() => setFind(false)} onDone={(c) => { setF({ ...f, customerId: c.id, name: c.name, phone: c.phone ?? '' }); setFind(false); }} />;
  return <Dialog title={start ? t('Details') : kind === 'delivery' ? t('New delivery') : t('New takeaway')} onClose={onClose} width={460}><form className="form" onSubmit={(e) => { e.preventDefault(); onDone(f); }}>
    <div className="two"><Field label={t('Name to call')}><input autoFocus {...on('name')} /></Field><Field label={t('Phone')}><input type="tel" {...on('phone')} /></Field></div>
    {kind === 'delivery' && <Field label={t('Where to?')}><textarea required {...on('address')} /></Field>}
    <Field label={t('Note for the kitchen')}><input {...on('note')} /></Field>
    <div className="bar"><button type="button" className="btn" onClick={() => setFind(true)}>{t('Find a customer')}</button><button className="btn main big grow">{start ? t('Save') : t('Start the order')}</button></div></form></Dialog>;
}
