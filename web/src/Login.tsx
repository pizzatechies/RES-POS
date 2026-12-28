import { useState } from 'react';
import { api, Footer, PinEntry, useCore } from './core.tsx';
export function Login() {
  const { boot, s, t, attempt, reload } = useCore(), [who, setWho] = useState(boot.staff.length === 1 ? boot.staff[0] : null), [busy, setBusy] = useState(false);
  return <div className="door"><main><div className="card" style={{ width: 'min(420px, 100%)' }}>
    {s.shop.logo && <img className="logo" src={s.shop.logo} alt="" />}
    <h1>{s.shop.name}</h1>
    {who ? <>
      <div className="bar"><h2 className="grow">{who.name}</h2>{boot.staff.length > 1 && <button className="btn plain small" onClick={() => setWho(null)}>{t('Someone else')}</button>}</div>
      <PinEntry busy={busy} onDone={async (pin) => { setBusy(true); await attempt(async () => { await api('POST', '/api/login', { id: who.id, pin }); await reload(); }); setBusy(false); }} />
    </> : <><h2>{t('Who is signing in?')}</h2><div className="people">{boot.staff.map((p) => <button key={p.id} className="btn" onClick={() => setWho(p)}>{p.name}<small>{s.roles.find((r) => r.id === p.role)?.name}</small></button>)}</div></>}
  </div></main><Footer /></div>;
}
