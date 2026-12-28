import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Perm } from '../../shared/settings.ts';
import { wordsFor } from '../../shared/words.ts';
import { api, CoreContext, Dialog, dress, Failed, Footer, Icon, makeMoney, PinEntry, Problem, useCore, type Boot, type Core, type Row } from './core.tsx';
import { startCable } from './cable.ts';
import { beep, listenForScans, setSound } from './scan.ts';
import { Setup } from './Setup.tsx';
import { Login } from './Login.tsx';
import { Till } from './Till.tsx';
import { Sales } from './Sales.tsx';
import { Products } from './Products.tsx';
import { Stock } from './Stock.tsx';
import { Customers } from './Customers.tsx';
import { CashUp } from './CashUp.tsx';
import { Reports } from './Reports.tsx';
import { SettingsPage } from './Settings.tsx';

const PAGES: [string, string, string, Perm[], () => React.JSX.Element][] = [
  ['till', 'Till', 'till', ['sell'], Till], ['sales', 'Sales', 'receipt', ['sell', 'reports', 'refund'], Sales], ['products', 'Products', 'box', ['products'], Products], ['stock', 'Stock', 'truck', ['stock'], Stock],
  ['customers', 'Customers', 'people', ['customers'], Customers], ['cashup', 'Cash-up', 'cash', ['cash'], CashUp], ['reports', 'Reports', 'chart', ['reports'], Reports], ['settings', 'Settings', 'gear', ['settings', 'staff'], SettingsPage],
];

export function App() {
  const [boot, setBoot] = useState<Boot | null>(null), [failed, setFailed] = useState<Problem | null>(null), [status, setStatus] = useState<Row>({}), [page, setPage] = useState(location.hash.slice(1) || 'till');
  const [toast, setToast] = useState<{ text: string; bad?: boolean; n: number } | null>(null), [ask, setAsk] = useState<{ perm: Perm; done: (id: string | null) => void } | null>(null), stamp = useRef('');
  const reload = useCallback(async () => { try { const b = await api<Boot>('GET', '/api/boot'); dress(b.settings); setBoot(b); setFailed(null); } catch (e) { setFailed(e as Problem); } }, []);
  useEffect(() => {
    void reload();
    const hash = () => setPage(location.hash.slice(1) || 'till'), out = () => void reload(), scheme = matchMedia('(prefers-color-scheme: dark)');
    addEventListener('hashchange', hash); addEventListener('pos-signed-out', out); scheme.addEventListener('change', out);
    return () => { removeEventListener('hashchange', hash); removeEventListener('pos-signed-out', out); scheme.removeEventListener('change', out); };
  }, [reload]);
  useEffect(() => {
    if (!boot || boot.mode === 'new') return;
    const look = async () => { try { const s = await api('GET', '/api/status'); setStatus(s); const k = `${s.sync?.loading ? 'loading' : ''}${s.importing ? 'importing' : ''}`; if (stamp.current && !k) void reload(); stamp.current = k; } catch { /* the next look tries again */ } };
    void look(); const t = setInterval(look, 4000); return () => clearInterval(t);
  }, [boot?.mode, boot?.me?.id]);
  const latest = useRef<Core | null>(null);
  useEffect(() => { void startCable(); return listenForScans((text) => latest.current?.miss(text)); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.bad ? 7000 : 3000); return () => clearTimeout(t); }, [toast]);

  const core = useMemo<Core | null>(() => {
    if (!boot) return null;
    const s = boot.settings, t = wordsFor(s), say = (text: string, bad = false) => setToast({ text: t(text), bad, n: Date.now() });
    const attempt: Core['attempt'] = async (fn) => { try { return await fn(); } catch (e: any) { say(e.message, true); return undefined; } };
    return {
      boot, s, status, t, ...makeMoney(s), can: (p) => !!boot.me?.perms.includes(p), reload, say, miss: (text) => { say(text, true); beep(); }, attempt,
      approved: async (fn) => {
        const got: string[] = [];
        for (;;) try { return await fn(got); } catch (e: any) {
          if (!e.data?.need) { say(e.message, true); return undefined; }
          const id = await new Promise<string | null>((done) => setAsk({ perm: e.data.need, done }));
          setAsk(null);
          if (!id) return undefined;
          got.push(id);
        }
      },
    };
  }, [boot, status, reload]);

  latest.current = core;
  useEffect(() => { if (boot) setSound(boot.settings.till.scanSound); }, [boot]);

  if (failed && !boot) return <div className="empty"><p>{failed.message}</p><button className="btn" onClick={reload}>Try again</button></div>;
  if (!core || !boot) return null;
  const { t } = core, pages = PAGES.filter((p) => p[3].some(core.can)), now = pages.find((p) => p[0] === page) ?? pages[0], Page = now?.[4];
  const top = <>{ask && <Approve ask={ask} />}{toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="alert" key={toast.n} popover="manual" ref={(d) => { try { d?.showPopover(); } catch { /* shown already */ } }}>{toast.text}</div>}</>;
  return (
    <CoreContext value={core}>
      {boot.mode === 'new' ? <Setup /> : !boot.me ? <Login /> : (
        <div className="frame">
          <nav className="rail" aria-label={t('Main menu')}>
            {pages.map(([id, name, icon]) => <button key={id} aria-current={now?.[0] === id ? 'page' : undefined} onClick={() => { location.hash = id; }}><Icon name={icon} />{t(name)}</button>)}
            <button className="last" onClick={async () => { await api('POST', '/api/logout', {}); location.hash = ''; await reload(); }}><Icon name="out" />{t('Sign out')}</button>
          </nav>
          <main className="main">{Page ? <Page key={now[0]} /> : <Failed error={new Problem(403, { error: 'Your role has no access yet. Ask the owner.' })} />}</main>
          <Footer />
        </div>
      )}
      {top}
    </CoreContext>
  );
}
function Approve({ ask }: { ask: { perm: Perm; done: (id: string | null) => void } }) {
  const core = useCore(), { t, boot, s } = core, able = boot.staff.filter((p) => p.role === 'admin' || s.roles.find((r) => r.id === p.role)?.perms.includes(ask.perm)), [who, setWho] = useState(able[0]?.id);
  return <Dialog title={t('A manager needs to approve this.')} onClose={() => ask.done(null)} width={380}>
    <div className="tabs">{able.map((p) => <button key={p.id} aria-pressed={who === p.id} onClick={() => setWho(p.id)}>{p.name}</button>)}</div>
    <PinEntry onDone={(pin) => core.attempt(async () => ask.done((await api('POST', '/api/approve', { id: who, pin, perm: ask.perm })).approval))} />
  </Dialog>;
}
