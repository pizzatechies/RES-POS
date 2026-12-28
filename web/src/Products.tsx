import { useEffect, useRef, useState } from 'react';
import { plainMoney, qtyText, toQty } from '../../shared/format.ts';
import { api, Check, Dialog, Failed, Field, MoneyInput, useCore, useLoad, type Row } from './core.tsx';
import { serves } from '../../shared/settings.ts';
import { useScan } from './scan.ts';
import { Choices, DishFields } from './Food.tsx';

const day = (t: number | null) => (t ? new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 10) : ''), start = (v: string) => (v ? new Date(`${v}T00:00:00`).getTime() : null), finish = (v: string) => (v ? new Date(`${v}T23:59:59`).getTime() : null);
export function usePaged(query: string, stamp: unknown = 0) {
  const { attempt } = useCore(), [rows, setRows] = useState<Row[] | null>(null), [next, setNext] = useState<number | null>(null), turn = useRef(0);
  const load = async (after = 0) => { const n = ++turn.current, r = await attempt(() => api('GET', `/api/products?${query}${after ? `&after=${after}` : ''}`)); if (r && n === turn.current) { setRows((old) => (after ? [...(old ?? []), ...r.rows] : r.rows)); setNext(r.next); } };
  useEffect(() => { const d = setTimeout(() => void load(), 100); return () => clearTimeout(d); }, [query, stamp]);
  return { rows, next, load };
}

export function Products() {
  const { t, plain, s, boot, reload } = useCore(), [q, setQ] = useState(''), [show, setShow] = useState('all'), [cat, setCat] = useState(''), [open, setOpen] = useState<number | 'new' | null>(null), [box, setBox] = useState(''), cats = useLoad<Row[]>('/api/categories', [boot.products]);
  const list = usePaged(`q=${encodeURIComponent(q)}${cat ? `&cat=${cat}` : ''}${show === 'all' ? '' : `&${show}`}`, boot.products), shut = () => { setOpen(null); void list.load(); void reload(); };
  useScan(({ code }) => { setShow('all'); setCat(''); setQ(code); });
  return <div className="page">
    <div className="bar"><div className="grow"><h1>{t('Products')}</h1><p className="soft num">{boot.products.toLocaleString(s.locale)} {t('products')}</p></div><button className="btn" onClick={() => setBox('cats')}>{t('Categories')}</button>{serves(s) && <button className="btn" onClick={() => setBox('choices')}>{t('Choices')}</button>}<button className="btn" onClick={() => setBox('import')}>{t('Import a spreadsheet')}</button><button className="btn main" onClick={() => setOpen('new')}>{t('Add product')}</button></div>
    <div className="bar"><input className="bare grow" style={{ minWidth: 200 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, barcode or SKU')} aria-label={t('Find a product')} /><select className="bare" style={{ width: 'auto' }} aria-label={t('Category')} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">{t('All categories')}</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <div className="tabs">{[['all', 'For sale'], ['low', 'Low stock'], ['off', 'Not sold']].map(([k, v]) => <button key={k} aria-pressed={show === k} onClick={() => { setShow(k); setQ(''); setCat(''); }}>{t(v)}</button>)}</div></div>
    <div className="table"><table><thead><tr><th>{t('Product')}</th><th>{t('Category')}</th><th className="r">{t('Price')}</th><th className="r">{t('In stock')}</th></tr></thead>
      <tbody>{list.rows?.map((p) => <tr key={p.id} className="tap" onClick={() => setOpen(p.id)}><td><button className="name">{p.name}</button>{!p.sold && <> <span className="tag">{t('Ingredient')}</span></>}{p.sku && <div className="soft num">{p.sku}</div>}</td><td>{cats.data?.find((c) => c.id === p.category_id)?.name}</td><td className="r">{plain(p.now)}{p.now !== p.price && <div className="soft"><s>{plain(p.price)}</s></div>}</td><td className="r">{p.track ? <span className={p.stock <= p.low ? 'badtext' : ''}>{qtyText(p.stock)} {p.unit}</span> : <span className="soft">{p.recipe.length ? t('Made to order') : t('Not counted')}</span>}</td></tr>)}</tbody></table>
      {list.rows && !list.rows.length && <div className="empty">{q ? t('No product matches that.') : show === 'low' ? t('Nothing is running low.') : t('There are no products yet.')}</div>}</div>
    {list.next && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => list.load(list.next!)}>{t('Show more')}</button>}
    {open && <ProductForm id={open === 'new' ? null : open} cats={cats.data ?? []} onClose={() => setOpen(null)} onSaved={shut} />}
    {box === 'cats' && <Categories list={cats.data ?? []} onChange={cats.setData} onClose={() => setBox('')} />}
    {box === 'choices' && <Choices onClose={() => setBox('')} />}
    {box === 'import' && <Import onClose={() => { setBox(''); void reload(); void cats.load(); void list.load(); }} />}
  </div>;
}

function ProductForm({ id, cats, onClose, onSaved }: { id: number | null; cats: Row[]; onClose: () => void; onSaved: () => void }) {
  const core = useCore(), { t, s, attempt, say } = core, old = useLoad<Row>(id ? `/api/products/${id}` : null), [p, setP] = useState<Row | null>(id ? null : { name: '', price: null, cost: 0, tax: s.defaultTax, category_id: null, unit: '', weighed: 0, open_price: 0, track: 1, stock: 0, low: 0, promo: null, active: 1, extra: {}, kra: {}, codes: [], sold: 1, station: null, choices: [], recipe: [] }), [text, setText] = useState({ codes: '', stock: '', low: '' }), [more, setMore] = useState(false);
  useEffect(() => { if (old.data) { setP(old.data); setText({ codes: old.data.codes.join('\n'), stock: qtyText(old.data.stock), low: old.data.low ? qtyText(old.data.low) : '' }); } }, [old.data]);
  const set = (x: Row) => setP({ ...p, ...x });
  const save = async (x: Row = {}) => {
    const stock = text.stock.trim() ? toQty(text.stock) : 0, low = text.low.trim() ? toQty(text.low) : 0;
    if (stock === null || low === null) return say('Check the stock numbers.', true);
    const { moves, now, ...rest } = p!, changed = !id || text.stock !== qtyText(old.data!.stock);
    const r = await attempt(() => api('POST', '/api/products', { ...rest, ...x, price: p!.price ?? 0, cost: p!.cost ?? 0, weighed: !!p!.weighed, open_price: !!p!.open_price, track: !!p!.track, sold: !!p!.sold, active: x.active ?? !!p!.active, stock: changed ? stock : undefined, low, codes: text.codes.split(/\s+/).filter(Boolean) }));
    if (r) { say('Saved'); onSaved(); }
  };
  useScan(({ code }) => { const now = text.codes.split(/\s+/).filter(Boolean); if (!now.includes(code)) setText({ ...text, codes: [...now, code].join('\n') }); say('Barcode added. Save the product to keep it.'); });
  return <Dialog title={id ? p?.name ?? '' : t('Add product')} onClose={onClose} width={720}>{old.error && <Failed error={old.error} />}{p && <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <Field label={t('Name')}><input required autoFocus={!id} value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
    <div className="two"><Field label={`${t('Price')} (${s.currency})`} hint={s.taxInclusive ? t('Including tax') : t('Before tax')}><MoneyInput value={p.price} required={!p.open_price} onChange={(price) => set({ price })} /></Field>{!p.recipe.length && <Field label={`${t('Cost')} (${s.currency})`} hint={t('What you pay for it. Used for profit.')}><MoneyInput value={p.cost} onChange={(cost) => set({ cost })} /></Field>}
      <Field label={t('Category')}><select value={p.category_id ?? ''} onChange={(e) => set({ category_id: Number(e.target.value) || null })}><option value="">{t('None')}</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label={t('Tax')}><select value={p.tax} onChange={(e) => set({ tax: e.target.value })}>{s.taxes.map((x) => <option key={x.code} value={x.code}>{x.code}: {x.name} ({x.rate}%)</option>)}</select></Field></div>
    {(serves(s) || p.recipe.length > 0 || !p.sold) && <DishFields p={p} set={set} />}
    <div className="two"><Field label={t('Barcodes')} hint={t('Scan it now, or type one on each line.')}><textarea value={text.codes} onChange={(e) => setText({ ...text, codes: e.target.value })} /></Field><div className="form"><Check label={t('Sold by weight')} value={!!p.weighed} onChange={(v) => set({ weighed: v, unit: v ? p.unit || 'kg' : p.unit === 'kg' ? '' : p.unit })} /><Check label={t('Ask for the price at the till')} value={!!p.open_price} onChange={(v) => set({ open_price: v })} /></div></div>
    {!p.recipe.length && <div className="two"><Field label={t('In stock')}><input inputMode="decimal" disabled={!p.track} value={text.stock} onChange={(e) => setText({ ...text, stock: e.target.value })} /></Field><Field label={t('Warn me at')} hint={t('Shows in Low stock at this number or below.')}><input inputMode="decimal" disabled={!p.track} value={text.low} onChange={(e) => setText({ ...text, low: e.target.value })} /></Field></div>}
    <button type="button" className="btn plain" style={{ justifySelf: 'start' }} aria-expanded={more} onClick={() => setMore(!more)}>{more ? t('Fewer details') : t('Promotion and more details')}</button>
    {more && <><div className="two"><Field label={t('Promotion price')} hint={t('Leave empty for no promotion.')}><MoneyInput value={p.promo} onChange={(promo) => set({ promo })} /></Field><Field label={t('From')}><input type="date" value={day(p.promo_from)} onChange={(e) => set({ promo_from: start(e.target.value) })} /></Field><Field label={t('Until')}><input type="date" value={day(p.promo_to)} onChange={(e) => set({ promo_to: finish(e.target.value) })} /></Field></div>
      <div className="two"><Field label="SKU"><input value={p.sku ?? ''} onChange={(e) => set({ sku: e.target.value })} /></Field><Field label={t('Unit')}><input value={p.unit} placeholder={t('kg, metre, pack')} onChange={(e) => set({ unit: e.target.value })} /></Field>{s.productFields.map((f) => <Field key={f.key} label={f.label}><input value={p.extra[f.key] ?? ''} onChange={(e) => set({ extra: { ...p.extra, [f.key]: e.target.value } })} /></Field>)}</div>
      {!p.recipe.length && <Check label={t('Count the stock of this product')} value={!!p.track} onChange={(v) => set({ track: v })} />}
      {s.country === 'KE' && <div className="two"><ItemClass value={p.kra.cls ?? ''} onChange={(cls) => set({ kra: { ...p.kra, cls } })} /><Field label={t('Country of origin')} hint={t('Two letters, such as KE.')}><input maxLength={2} value={p.kra.origin ?? 'KE'} onChange={(e) => set({ kra: { ...p.kra, origin: e.target.value.toUpperCase() } })} /></Field></div>}
      {id && p.moves?.length > 0 && <div className="table"><table><thead><tr><th>{t('Stock history')}</th><th>{t('Date')}</th><th className="r">{t('Change')}</th></tr></thead><tbody>{p.moves.map((m: Row, i: number) => <tr key={i}><td>{t(MOVES[m.kind] ?? m.kind)} {m.supplier && `(${m.supplier})`}</td><td className="num">{new Date(m.at).toLocaleDateString(s.locale)}</td><td className="r">{m.qty > 0 ? '+' : ''}{qtyText(m.qty)}</td></tr>)}</tbody></table></div>}</>}
    <div className="bar end">{id && <button type="button" className="btn" style={{ marginInlineEnd: 'auto' }} onClick={() => save({ active: !p.active })}>{p.active ? t('Stop selling') : t('Sell again')}</button>}<button type="button" className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn main">{t('Save product')}</button></div>
  </form>}</Dialog>;
}
export const MOVES: Record<string, string> = { sale: 'Sold', recipe: 'Used in a dish', return: 'Returned', refund: 'Returned', delivery: 'Delivery', count: 'Counted', opening: 'Opening stock', damage: 'Damaged', expired: 'Expired', theft: 'Stolen or lost', other: 'Other' };

export function ItemClass({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useCore(), found = useLoad<Row[]>(`/api/etims/classes?q=${encodeURIComponent(value)}`), hit = found.data?.find((c) => c.code === value);
  return <Field label={t('KRA item class')} hint={hit ? hit.name : t('Type a word or code to search the KRA list.')}><input list="kra-classes" value={value} onChange={(e) => onChange(e.target.value.trim())} /><datalist id="kra-classes">{found.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</datalist></Field>;
}

function Categories({ list, onChange, onClose }: { list: Row[]; onChange: (r: Row[]) => void; onClose: () => void }) {
  const { t, attempt } = useCore(), [name, setName] = useState(''), save = async (c: Row) => { const r = await attempt(() => api('POST', '/api/categories', c)); if (r) onChange(r); return r; };
  return <Dialog title={t('Categories')} onClose={onClose}><div className="form">
    {list.map((c, i) => <div className="bar" key={c.id} style={{ flexWrap: 'nowrap' }}><input type="color" className="bare" style={{ width: 54, padding: 4, flex: 'none' }} aria-label={`${t('Colour')}: ${c.name}`} defaultValue={c.color || '#9fb6ba'} onBlur={(e) => e.target.value !== (c.color || '#9fb6ba') && save({ ...c, color: e.target.value })} /><input className="bare grow" aria-label={t('Name')} defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && save({ ...c, name: e.target.value })} />
      <button className="btn small" disabled={!i} aria-label={`${t('Move up')}: ${c.name}`} onClick={async () => { const a = list[i - 1]; await save({ ...c, sort: i - 1 }); for (const [n, x] of list.entries()) if (x.id !== c.id) await save({ ...x, sort: x.id === a.id ? i : n }); }}>{t('Up')}</button><button className="btn small bad" onClick={() => save({ ...c, active: false })}>{t('Remove')}</button></div>)}
    <form className="bar" onSubmit={async (e) => { e.preventDefault(); if (await save({ name, sort: list.length })) setName(''); }}><input className="bare grow" required value={name} placeholder={t('New category')} aria-label={t('New category')} onChange={(e) => setName(e.target.value)} /><button className="btn main">{t('Add')}</button></form>
  </div></Dialog>;
}

const COLUMNS: [string, string][] = [['name', 'Name'], ['price', 'Price'], ['cost', 'Cost'], ['codes', 'Barcodes'], ['sku', 'SKU'], ['category', 'Category'], ['tax', 'Tax'], ['unit', 'Unit'], ['stock', 'In stock'], ['low', 'Low stock level'], ['weighed', 'Sold by weight'], ['kraClass', 'KRA item class']];
function Import({ onClose }: { onClose: () => void }) {
  const { t, s, attempt } = useCore(), [up, setUp] = useState<Row | null>(null), [map, setMap] = useState<Row>({}), [p, setP] = useState<Row | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { void attempt(async () => { const now = await api('GET', '/api/import'); if (now?.state === 'running') setP(now); }); }, []);
  useEffect(() => { if (p?.state !== 'running') return; const i = setInterval(async () => { const n = await api('GET', '/api/import').catch(() => null); if (n) setP(n); }, 700); return () => clearInterval(i); }, [p?.state]);
  const choose = async (f?: File) => { if (!f) return; setBusy(true); const r = await attempt(() => api('POST', '/api/import', f)); setBusy(false); if (r) { setUp(r); setMap(r.map); } };
  const n = (x: number) => x.toLocaleString(s.locale);
  return <Dialog title={t('Import a spreadsheet')} onClose={onClose} width={760}>
    {!up && !p && <div className="form"><p>{t('Use an Excel (.xlsx) or CSV file with one product on each row and column names in the first row. Products that already exist are matched by barcode or SKU and updated.')}</p><label className="btn main big">{busy ? t('Reading the file') : t('Choose a file')}<input type="file" hidden disabled={busy} accept=".csv,.txt,.tsv,.xlsx" onChange={(e) => choose(e.target.files?.[0])} /></label></div>}
    {up && !p && <div className="form"><p>{t('Check that each column is matched correctly.')}</p>
      <div className="two">{[...COLUMNS.filter((c) => c[0] !== 'kraClass' || s.country === 'KE'), ...s.productFields.map((f) => [`x:${f.key}`, f.label] as [string, string])].map(([k, label]) => <Field key={k} label={t(label)} hint={map[k] === undefined ? undefined : up.sample.map((r: string[]) => r[map[k]]).filter(Boolean).slice(0, 2).join(', ').slice(0, 60)}><select value={map[k] ?? ''} onChange={(e) => { const m = { ...map }; if (e.target.value === '') delete m[k]; else m[k] = Number(e.target.value); setMap(m); }}><option value="">{t('Not in the file')}</option>{up.header.map((h: string, i: number) => <option key={i} value={i}>{h || `${t('Column')} ${i + 1}`}</option>)}</select></Field>)}</div>
      <div className="bar end"><button className="btn" onClick={() => setUp(null)}>{t('Choose another file')}</button><button className="btn main" disabled={map.name === undefined || map.price === undefined} onClick={async () => { const r = await attempt(() => api('POST', `/api/import/${up.id}`, { map })); if (r) setP(r); }}>{t('Import products')}</button></div></div>}
    {p && <div className="form"><div className="facts"><div><span>{t('Rows read')}</span><b>{n(p.read)}</b></div><div><span>{t('Added')}</span><b>{n(p.added)}</b></div><div><span>{t('Updated')}</span><b>{n(p.updated)}</b></div><div><span>{t('Skipped')}</span><b>{n(p.skipped)}</b></div></div>
      {p.state === 'running' && <p className="note">{t('Importing. You can close this and keep selling.')}</p>}{p.state === 'failed' && <p className="note bad">{t('The import stopped.')} {p.error}</p>}{p.state === 'done' && <p className="note good">{t('Import finished.')}</p>}
      {p.errors.length > 0 && <div className="table"><table><thead><tr><th>{t('Row')}</th><th>{t('Why it was skipped')}</th></tr></thead><tbody>{p.errors.map((e: Row) => <tr key={e.row}><td className="num">{e.row}</td><td>{e.message}</td></tr>)}</tbody></table></div>}
      {p.state !== 'running' && <button className="btn main" onClick={onClose}>{t('Done')}</button>}</div>}
  </Dialog>;
}
