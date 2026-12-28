import { useEffect, useRef, useState } from 'react';
import { qtyText } from '../../shared/format.ts';
import { ORDER_KINDS, type OrderKind } from '../../shared/settings.ts';
import { api, Failed, useCore, useLive, type Row } from './core.tsx';
import { chime } from './scan.ts';

/** Orders as slips on a rail, oldest first. A tap on a dish or on Ready tells the waiter. */
export function Kitchen() {
  const { t, s, attempt } = useCore(), [station, setStation] = useState(() => localStorage.getItem('station') ?? ''), [old, setOld] = useState(false), [quiet, setQuiet] = useState(() => localStorage.getItem('quiet') === '1'), known = s.kitchen.stations.some((x) => x.id === station) ? station : '';
  const live = useLive<{ tickets: Row[]; now: number }>(`/api/kitchen?${known ? `station=${encodeURIComponent(known)}` : ''}${old ? '&done=1' : ''}`, 2000), d = live.data, seen = useRef<Set<string> | null>(null), [, tick] = useState(0);
  useEffect(() => { localStorage.setItem('station', known); seen.current = null; }, [known, old]);
  useEffect(() => { localStorage.setItem('quiet', quiet ? '1' : ''); }, [quiet]);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 10_000); return () => clearInterval(i); }, []);
  // A new slip, or something cancelled, is heard over the noise of a kitchen.
  useEffect(() => { if (!d || old) return; const now = new Set(d.tickets.flatMap((x) => x.items.map((i: Row) => i.uid))); if (seen.current && !quiet && [...now].some((k) => !seen.current!.has(k))) chime(); seen.current = now; }, [d]);
  const mark = async (path: string, items: Row[]) => { const r = await attempt(() => api('POST', `/api/kitchen/${path}`, { items: items.map((i) => i.uid), station: known || null })); if (r) { if (old) void live.load(); else live.setData(r); } };
  if (!d) return live.error ? <Failed error={live.error} retry={live.load} /> : null;
  const waiting = d.tickets.reduce((a, x) => a + x.items.filter((i: Row) => i.state !== 'stop').length, 0);
  return <div className="pass">
    <div className="bar"><h1>{t('Kitchen')}</h1><div className="tabs grow" role="group" aria-label={t('Station')}><button aria-pressed={!known} onClick={() => setStation('')}>{t('All')}</button>{s.kitchen.stations.map((x) => <button key={x.id} aria-pressed={known === x.id} onClick={() => setStation(x.id)}>{x.name}</button>)}</div>
      {!old && <span className="soft num">{waiting} {t('to make')}</span>}<button className="btn" aria-pressed={!quiet} onClick={() => { setQuiet(!quiet); if (quiet) chime(); }}>{quiet ? t('Sound is off') : t('Sound is on')}</button><button className={`btn ${old ? 'main' : ''}`} aria-pressed={old} onClick={() => setOld(!old)}>{old ? t('Back to the orders') : t('Just finished')}</button></div>
    <div className="slips">
      {!d.tickets.length && <div className="empty" style={{ gridColumn: '1 / -1', paddingTop: 90 }}><h2>{old ? t('Nothing was finished lately.') : t('Nothing to make right now.')}</h2>{!old && <p>{t('New orders appear here by themselves.')}</p>}</div>}
      {d.tickets.map((x) => { const age = Math.max(0, Math.floor((d.now - x.sent) / 60_000)), late = !old && age >= s.dining.lateAfter; return <article key={x.id} className={`slip ${late ? 'late' : ''} ${old ? 'old' : ''}`} aria-label={`${t('Order')} ${x.no}`}>
        <header><b>{x.kind === 'table' ? `${t('Table')} ${x.table}` : `${t(ORDER_KINDS[x.kind as OrderKind])} ${x.no}`}</b><span className="age">{age}'</span><small>{[x.name, x.staff, x.guests && `${x.guests} ${t('guests')}`].filter(Boolean).join(', ')}{x.note && <><br /><b style={{ font: 'inherit', fontWeight: 760 }}>{x.note}</b></>}</small></header>
        <div>{x.items.map((i: Row) => <button key={i.uid} className={`it ${i.state === 'stop' ? 'stop' : ''}`} aria-label={i.state === 'stop' ? `${i.name}, ${t('cancelled')}` : `${i.name}, ${old ? t('put back') : t('ready')}`} onClick={() => mark(old ? 'recall' : 'done', [i])}><span className="q">{qtyText(i.qty)}</span><span>{i.name}</span>{i.mods.map((m: string, n: number) => <small key={n}>+ {m}</small>)}{i.note && <small className="say">{i.note}</small>}{i.state === 'stop' && <small><b>{t('Cancelled, do not make')}</b></small>}</button>)}</div>
        <footer><button className="btn big" onClick={() => mark(old ? 'recall' : 'done', x.items)}>{old ? t('Put back') : x.items.every((i: Row) => i.state === 'stop') ? t('Seen') : t('Ready')}</button></footer></article>; })}
    </div></div>;
}
