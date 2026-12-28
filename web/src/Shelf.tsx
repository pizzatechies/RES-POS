import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { qtyText, toQty } from '../../shared/format.ts';
import { api, Dialog, Field, Icon, MoneyInput, Pad, press, Steps, useCore, useLoad, type Row } from './core.tsx';
import { useScan } from './scan.ts';

export interface Mod { id: string; name: string; price: number }
export const extras = (mods?: Mod[]) => (mods ?? []).reduce((a, m) => a + m.price, 0);

/** Everything that can be sold, for the till and for a table's order. `have` puts a count on what is already chosen. */
export function Shelf({ q, setQ, find, onEnter, onPick, have, quick, stamp, children }: { q: string; setQ: (q: string) => void; find: RefObject<HTMLInputElement | null>; onEnter: () => void; onPick: (p: Row) => void; have?: Map<number, number>; quick?: boolean; stamp?: unknown; children?: ReactNode }) {
  const core = useCore(), { s, t, plain, attempt, say, can } = core, [cat, setCat] = useState(0), [rows, setRows] = useState<Row[] | null>(null), [next, setNext] = useState<number | null>(null), turn = useRef(0);
  const all = useLoad<Row[]>('/api/categories', [core.boot.products]), cats = all.data?.filter((c) => !c.hidden), color = (id: number) => all.data?.find((c) => c.id === id)?.color || undefined;
  const list = useCallback(async (after = 0) => {
    const n = ++turn.current;
    const r = await attempt(() => api('GET', `/api/products?menu=1&limit=60&q=${encodeURIComponent(q.trim())}${cat && !q ? `&cat=${cat}` : ''}${after ? `&after=${after}` : ''}`));
    if (r && n === turn.current) { setRows((old) => (after ? [...(old ?? []), ...r.rows] : r.rows)); setNext(r.next); }
  }, [q, cat]);
  useEffect(() => { const d = setTimeout(() => void list(), q ? 90 : 0); return () => clearTimeout(d); }, [list, core.boot.products, stamp]);
  const tap = async (x: { categoryId?: number; productId?: number }) => { if (x.categoryId) return setCat(x.categoryId); const p = await attempt(() => api('GET', `/api/products?limit=1&after=${x.productId! - 1}`)); if (p?.rows[0]?.id === x.productId) onPick(p.rows[0]); else say('That product is no longer sold.', true); };
  return (
    <section className="shelf" aria-label={t('Products')}>
      <div className="find"><Icon name="find" /><input ref={find} data-scan="home" autoFocus value={q} placeholder={t('Scan a barcode or type a name')} aria-label={t('Scan a barcode or type a name')} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } else if (e.key === 'Escape') setQ(''); }} /></div>
      <div className="aisles"><button aria-pressed={!cat} onClick={() => setCat(0)}>{t('All')}</button>{cats?.map((c) => <button key={c.id} aria-pressed={cat === c.id} style={{ '--c': c.color || undefined } as any} onClick={() => { setCat(c.id); setQ(''); }}>{c.name}</button>)}</div>
      <div className="tiles" onScroll={(e) => { const d = e.currentTarget; if (next && d.scrollTop + d.clientHeight > d.scrollHeight - 300) { const from = next; setNext(null); void list(from); } }}>
        {quick && !q && !cat && s.till.tiles.map((x, i) => <button key={`q${i}`} className="tile quick" style={{ '--c': x.color } as any} onClick={() => tap(x)}><span className="n">{x.label}</span></button>)}
        {rows?.map((p) => { const n = have?.get(p.id), none = p.track && p.stock <= 0; return <button key={p.id} className={`tile ${p.now !== p.price ? 'promo' : ''} ${none ? 'out' : ''} ${n ? 'has' : ''}`} style={{ '--c': color(p.category_id) } as any} onClick={() => onPick(p)}>
          <span className="n">{p.name}</span>{n ? <span className="have">{qtyText(n)}</span> : null}<span className="p"><b>{p.open_price ? t('Any price') : plain(p.now)}</b><small>{p.now !== p.price ? plain(p.price) : none ? t('None left') : p.weighed ? `/ ${p.unit || 'kg'}` : ''}</small></span></button>; })}
        {rows && !rows.length && <div className="empty" style={{ gridColumn: '1 / -1' }}><p>{q ? t('No product matches that.') : t('There are no products yet.')}</p>{!q && can('products') && <a className="btn main" href="#products">{t('Add products')}</a>}</div>}
      </div>
      {children}
    </section>
  );
}

export function Amount({ title, unit, start, label, onClose, onDone }: { title: string; unit: string; start?: number; label?: string; onClose: () => void; onDone: (qty: number) => void }) {
  const { t } = useCore(), [v, setV] = useState(start ? qtyText(start) : ''), q = toQty(v), ok = q !== null && q > 0 && (unit !== '' || q % 1000 === 0);
  return <Dialog title={title} onClose={onClose} width={360}><form className="form" onSubmit={(e) => { e.preventDefault(); if (ok) onDone(q!); }}>
    <Field label={unit ? `${t('Weight')} (${unit})` : t('Quantity')}><input autoFocus inputMode="decimal" value={v} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} /></Field><Pad dot={!!unit} onKey={(k) => setV((x) => press(x, k))} /><button className="btn main big" disabled={!ok}>{label ?? t('Add to sale')}</button></form></Dialog>;
}
export function Price({ product, start, onClose, onDone }: { product: Row; start?: number | null; onClose: () => void; onDone: (v: number) => void }) {
  const { t } = useCore(), [v, setV] = useState<number | null>(start ?? null);
  return <Dialog title={product.name} onClose={onClose} width={360}><form className="form" onSubmit={(e) => { e.preventDefault(); if (v !== null) onDone(v); }}><Field label={t('Price')}><MoneyInput autoFocus value={v} onChange={setV} /></Field><button className="btn main big" disabled={v === null || v < 0}>{t('Use this price')}</button></form></Dialog>;
}

export interface Dish { mods: Mod[]; note: string; qty: number }
/** What a guest can choose about a dish: size, extras, how it is cooked, and anything to tell the kitchen. */
export function Choose({ product, start, price, label, notes, onClose, onDone }: { product: Row; start?: Partial<Dish>; price?: number; label: string; notes?: boolean; onClose: () => void; onDone: (d: Dish) => void }) {
  const { t, s, cash, plain, miss } = useCore(), all = useLoad<Row[]>('/api/choices'), groups = (product.choices as number[]).map((id) => all.data?.find((c) => c.id === id)).filter(Boolean) as Row[];
  const [picks, setPicks] = useState<string[]>(start?.mods?.map((m) => m.id) ?? []), [note, setNote] = useState(start?.note ?? ''), [qty, setQty] = useState(start?.qty ?? 1000), [weight, setWeight] = useState(product.weighed && start?.qty ? qtyText(start.qty) : '');
  useScan(() => miss('Finish with this window first, then scan again.'));
  const mods = groups.flatMap((g) => g.options.filter((o: Row) => picks.includes(o.id)).map((o: Row) => ({ id: o.id, name: o.name, price: o.price }))) as Mod[], count = (g: Row) => g.options.filter((o: Row) => picks.includes(o.id)).length, missing = groups.find((g) => count(g) < g.min);
  const tap = (g: Row, id: string) => { const ids = g.options.map((o: Row) => o.id); if (picks.includes(id)) setPicks(picks.filter((p) => p !== id)); else if (g.max === 1) setPicks([...picks.filter((p) => !ids.includes(p)), id]); else if (count(g) < g.max) setPicks([...picks, id]); };
  const amount = product.weighed ? toQty(weight) ?? 0 : qty, each = (price ?? product.now) + extras(mods), words = note.split(',').map((x) => x.trim()).filter(Boolean), toggle = (w: string) => setNote((words.includes(w) ? words.filter((x) => x !== w) : [...words, w]).join(', '));
  if (!all.data) return null;
  return <Dialog title={product.name} onClose={onClose} width={640}><form className="form" onSubmit={(e) => { e.preventDefault(); if (!missing && amount > 0) onDone({ mods, note: note.trim(), qty: amount }); }}>
    {groups.map((g) => <fieldset key={g.id} className="field" style={{ border: 0, padding: 0, margin: 0 }}><legend className="bar" style={{ padding: 0, marginBottom: 7 }}>{g.name} <span className={count(g) < g.min ? 'tag bad' : 'tag'}>{g.min === g.max ? `${t('Choose')} ${g.min}` : g.min ? `${t('Choose')} ${g.min} ${t('to')} ${g.max}` : g.max > 1 ? `${t('Up to')} ${g.max}` : t('If wanted')}</span></legend>
      <div className="opts">{g.options.map((o: Row) => <button key={o.id} type="button" className="opt" aria-pressed={picks.includes(o.id)} disabled={g.max > 1 && !picks.includes(o.id) && count(g) >= g.max} onClick={() => tap(g, o.id)}>{o.name}{o.price !== 0 && <small>{o.price > 0 ? '+' : ''}{plain(o.price)}</small>}</button>)}</div></fieldset>)}
    {notes && <><Field label={t('Tell the kitchen')}><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></Field>{s.dining.notes.length > 0 && <div className="tabs">{s.dining.notes.map((w) => <button key={w} type="button" aria-pressed={words.includes(w)} onClick={() => toggle(w)}>{w}</button>)}</div>}</>}
    {product.weighed ? <Field label={`${t('Weight')} (${product.unit || 'kg'})`}><input required inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field> : null}
    <div className="bar">{!product.weighed && <Steps label={t('Quantity')} value={qty / 1000} onChange={(n) => setQty(n * 1000)} />}<button className="btn main big grow" disabled={!!missing || amount <= 0}>{missing ? `${t('Choose')}: ${missing.name}` : `${label}, ${cash(Math.round((each * amount) / 1000))}`}</button></div>
  </form></Dialog>;
}
