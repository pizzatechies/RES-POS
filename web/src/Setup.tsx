import { useState } from 'react';
import { LANGUAGES, wordsFor } from '../../shared/words.ts';
import type { Settings } from '../../shared/settings.ts';
import { api, Check, CoreContext, Field, Footer, Icon, useCore } from './core.tsx';

/** Country, currency and everyday language, so most shops only confirm what is already right. */
const COUNTRIES = 'KE:KES:en AE:AED:ar AO:AOA:pt AR:ARS:es AU:AUD:en BD:BDT:en BE:EUR:fr BI:BIF:fr BJ:XOF:fr BR:BRL:pt BW:BWP:en CA:CAD:en CD:CDF:fr CH:CHF:fr CI:XOF:fr CL:CLP:es CM:XAF:fr CN:CNY:en CO:COP:es DE:EUR:en DZ:DZD:ar EG:EGP:ar ES:EUR:es ET:ETB:en FR:EUR:fr GB:GBP:en GH:GHS:en ID:IDR:en IE:EUR:en IN:INR:en IT:EUR:en JP:JPY:en KW:KWD:ar LK:LKR:en MA:MAD:ar MG:MGA:fr MU:MUR:en MW:MWK:en MX:MXN:es MY:MYR:en MZ:MZN:pt NA:NAD:en NG:NGN:en NL:EUR:en NP:NPR:en NZ:NZD:en OM:OMR:ar PE:PEN:es PH:PHP:en PK:PKR:en PL:PLN:en PT:EUR:pt QA:QAR:ar RW:RWF:en SA:SAR:ar SD:SDG:ar SE:SEK:en SG:SGD:en SN:XOF:fr SO:SOS:en SS:SSP:en TH:THB:en TN:TND:ar TR:TRY:en TZ:TZS:sw UA:UAH:en UG:UGX:en US:USD:en VN:VND:en ZA:ZAR:en ZM:ZMW:en ZW:USD:en'.split(' ').map((x) => x.split(':'));
const decimalsOf = (currency: string) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const guess = () => { const r = /-([A-Z]{2})$/.exec(navigator.language)?.[1]; return Intl.DateTimeFormat().resolvedOptions().timeZone === 'Africa/Nairobi' ? 'KE' : COUNTRIES.some((c) => c[0] === r) ? r! : 'KE'; };
export const currencies = () => (Intl as any).supportedValuesOf('currency') as string[];
export const countries = (lang: string) => { const n = new Intl.DisplayNames([lang, 'en'], { type: 'region' }); return COUNTRIES.map(([c]) => [c, n.of(c)!]).sort((a, b) => a[1].localeCompare(b[1])); };

type Kind = Settings['business']['type'];
export function Kinds({ value, onChange }: { value: Kind | ''; onChange: (k: Kind) => void }) {
  const { t } = useCore();
  return <div className="kinds">{([['restaurant', 'dish', 'Restaurant, café or bar', 'Tables, kitchen, takeaway and delivery'], ['shop', 'shop', 'Shop or supermarket', 'Barcodes, scales and a fast till'], ['both', 'both', 'Both', 'A shop that also serves food']] as const).map(([k, icon, name, about]) => <button key={k} type="button" className="opt" aria-pressed={value === k} onClick={() => onChange(k)}><Icon name={icon} />{t(name)}<small>{t(about)}</small></button>)}</div>;
}

export function Setup() {
  const core = useCore(), [mode, setMode] = useState<'' | 'shop' | 'till'>(''), [busy, setBusy] = useState(false), first = COUNTRIES.find((c) => c[0] === guess())!;
  const [f, setF] = useState({ type: '' as Kind | '', shop: '', country: first[0], currency: first[1], language: first[2], taxName: 'VAT', taxRate: '', taxInclusive: true, owner: '', pin: '', demo: true });
  const [j, setJ] = useState({ url: '', code: '', name: '' }), set = (x: Partial<typeof f>) => setF({ ...f, ...x });
  const t = wordsFor({ language: f.language, words: {} }), kenya = f.country === 'KE';
  const go = (fn: () => Promise<unknown>) => async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); await core.attempt(async () => { await fn(); await core.reload(); }); setBusy(false); };
  return (
    <CoreContext value={{ ...core, t }}><div className="door" dir={f.language === 'ar' ? 'rtl' : 'ltr'}><main><div className="card">
      <div className="bar"><h1 className="grow">{t('Set up Pizza RES-POS')}</h1><select className="bare" style={{ width: 'auto' }} aria-label={t('Language')} value={f.language} onChange={(e) => set({ language: e.target.value })}>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      {!mode && <><img className="brand" src="/pizza-technologies-logo.svg" alt="Pizza Technologies" />
        <p>{t('Is this the main computer for the shop?')}</p>
        <button className="btn main big" onClick={() => setMode('shop')}>{t('Yes, this is the shop computer')}</button>
        <button className="btn big" onClick={() => setMode('till')}>{t('No, join a shop that is already set up')}</button>
        <p className="soft">{t('The shop computer keeps the products, stock and reports. It can also be a till.')}</p>
      </>}
      {mode === 'shop' && !f.type && <><p>{t('What kind of business is it? You can change this later.')}</p><Kinds value="" onChange={(type) => set({ type })} /><button type="button" className="btn plain" style={{ justifySelf: 'start', marginInlineStart: -16 }} onClick={() => setMode('')}>{t('Back')}</button></>}
      {mode === 'shop' && f.type && <form className="form" onSubmit={go(() => api('POST', '/api/setup', { ...f, taxRate: Number(f.taxRate.replace(',', '.')) || 0, decimals: decimalsOf(f.currency), locale: `${f.language}-${f.country}` }))}>
        <Field label={f.type === 'restaurant' ? t('Name of the restaurant') : t('Shop name')}><input required autoFocus value={f.shop} onChange={(e) => set({ shop: e.target.value })} /></Field>
        <div className="two">
          <Field label={t('Country')}><select value={f.country} onChange={(e) => { const c = COUNTRIES.find((x) => x[0] === e.target.value)!; set({ country: c[0], currency: c[1] }); }}>{countries(f.language).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>
          <Field label={t('Currency')}><select value={f.currency} onChange={(e) => set({ currency: e.target.value })}>{currencies().map((c) => <option key={c}>{c}</option>)}</select></Field>
        </div>
        {kenya ? <p className="note">{t('The KRA tax labels A to E are loaded for you. eTIMS is switched on later in Settings.')}</p> : <>
          <div className="two"><Field label={t('Main sales tax')}><input value={f.taxName} onChange={(e) => set({ taxName: e.target.value })} /></Field><Field label={t('Rate %')} hint={t('Leave empty if you charge no tax.')}><input inputMode="decimal" value={f.taxRate} onChange={(e) => set({ taxRate: e.target.value })} /></Field></div>
          <Check label={t('Shelf prices already include tax')} value={f.taxInclusive} onChange={(v) => set({ taxInclusive: v })} />
        </>}
        <div className="two"><Field label={t('Your name')}><input required value={f.owner} onChange={(e) => set({ owner: e.target.value })} /></Field><Field label={t('Choose a PIN')} hint={t('4 to 8 digits. You sign in with it.')}><input required type="password" inputMode="numeric" pattern="\d{4,8}" autoComplete="new-password" value={f.pin} onChange={(e) => set({ pin: e.target.value })} /></Field></div>
        <Check label={f.type === 'shop' ? t('Add sample products to try it out') : t('Add a sample menu and tables to try it out')} value={f.demo} onChange={(v) => set({ demo: v })} />
        <div className="bar end"><button type="button" className="btn plain" onClick={() => set({ type: '' })}>{t('Back')}</button><button className="btn main big" disabled={busy}>{f.type === 'restaurant' ? t('Open the restaurant') : t('Open the shop')}</button></div>
      </form>}
      {mode === 'till' && <form className="form" onSubmit={go(() => api('POST', '/api/join', j))}>
        <p>{t('On the shop computer, open Settings, then Tills and phones, and choose Connect a till.')}</p>
        <Field label={t('Address of the shop computer')}><input required autoFocus placeholder="192.168.1.10" value={j.url} onChange={(e) => setJ({ ...j, url: e.target.value })} /></Field>
        <div className="two"><Field label={t('Code')}><input required inputMode="numeric" value={j.code} onChange={(e) => setJ({ ...j, code: e.target.value })} /></Field><Field label={t('Name for this till')}><input value={j.name} placeholder={t('Express lane')} onChange={(e) => setJ({ ...j, name: e.target.value })} /></Field></div>
        <div className="bar end"><button type="button" className="btn plain" onClick={() => setMode('')}>{t('Back')}</button><button className="btn main big" disabled={busy}>{busy ? t('Copying products') : t('Join the shop')}</button></div>
      </form>}
    </div></main><Footer /></div></CoreContext>
  );
}
