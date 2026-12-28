import { fail } from './app.ts';
import type { Service } from './service.ts';
import { hashPin } from './auth.ts';
import { saveCategory, saveProduct } from './products.ts';
import { defaults, KENYA_TAXES, type Settings } from '../shared/settings.ts';
import { wordsFor } from '../shared/words.ts';

const DEMO: [string, string, [string, number, string, number?][]][] = [
  ['Dairy', '#2f7fb8', [['Fresh milk 500ml', 60, '6161100100015'], ['Natural yoghurt 500g', 145, '6161100100022'], ['Butter 250g', 320, '6161100100039'], ['Cheddar cheese', 1250, '10001', 1]]],
  ['Bakery', '#b9722c', [['White bread 400g', 65, '6161100200012'], ['Brown bread 600g', 95, '6161100200029'], ['Mandazi, pack of 6', 60, '6161100200036']]],
  ['Fruit and vegetables', '#4c8f3a', [['Bananas', 130, '10002', 1], ['Tomatoes', 110, '10003', 1], ['Red onions', 120, '10004', 1], ['Avocado', 25, '6161100300011'], ['Potatoes', 85, '10005', 1]]],
  ['Pantry', '#a8482f', [['Maize flour 2kg', 180, '6161100400018'], ['Sugar 1kg', 190, '6161100400025'], ['Pishori rice 1kg', 180, '6161100400032'], ['Cooking oil 1L', 330, '6161100400049'], ['Tea leaves 100g', 95, '6161100400056'], ['Eggs, tray of 30', 450, '6161100400063'], ['Table salt 500g', 25, '6161100400070']]],
  ['Drinks', '#7a4fa3', [['Drinking water 1L', 60, '6161100500015'], ['Orange juice 1L', 260, '6161100500022'], ['Cola 500ml', 70, '6161100500039']]],
  ['Household', '#3c6e71', [['Bar soap 800g', 120, '6161100600012'], ['Washing powder 1kg', 285, '6161100600029'], ['Toilet paper, 10 rolls', 390, '6161100600036']]],
];

export interface SetupIn { shop: string; country: string; currency: string; decimals: number; locale: string; language: string; taxName?: string; taxRate?: number; taxInclusive?: boolean; owner: string; pin: string; demo?: boolean }
export function setup(v: Service, x: SetupIn) {
  const { app } = v;
  if (app.device.mode !== 'new') fail('This computer is already set up.', 409);
  if (!x.shop?.trim()) fail('Enter the name of the shop.');
  if (!x.owner?.trim()) fail('Enter your name.');
  if (!/^[A-Z]{3}$/.test(x.currency) || ![0, 1, 2, 3].includes(x.decimals)) fail('Choose the currency.');
  const kenya = x.country === 'KE', pin = hashPin(String(x.pin ?? '')), unit = 10 ** x.decimals;
  const rate = Number(x.taxRate) || 0;
  if (rate < 0 || rate > 100) fail('The tax rate is between 0 and 100.');
  const s: Partial<Settings> = {
    shop: { ...defaults.shop, name: x.shop.trim() }, country: x.country, currency: x.currency, decimals: x.decimals, locale: x.locale, language: x.language, taxInclusive: kenya || x.taxInclusive !== false,
    taxes: kenya ? KENYA_TAXES : [{ code: 'A', name: x.taxName?.trim() || 'Tax', rate }, ...(rate ? [{ code: 'Z', name: 'No tax', rate: 0 }] : [])], defaultTax: kenya ? 'B' : 'A',
    receipt: { ...defaults.receipt, footer: wordsFor({ language: x.language, words: {} })(defaults.receipt.footer) }, cashRounding: kenya ? 100 : 1, payments: defaults.payments.map((p) => (kenya && p.id === 'mobile' ? { ...p, label: 'M-Pesa' } : p)), points: { ...defaults.points, earnPer: 100 * unit, value: unit },
  };
  app.db.tx(() => {
    app.saveSettings(s);
    app.db.insert('staff', { name: x.owner.trim(), pin, role: 'admin', rev: app.db.rev() });
    if (x.demo) DEMO.forEach(([name, color, items], n) => {
      const cat = saveCategory(app, { name, color, sort: n }).find((c) => c.name === name)!.id;
      for (const [title, price, code, weighed] of items) saveProduct(app, {
        name: title, price: price * unit, cost: Math.round(price * unit * 0.78), category_id: cat, weighed: !!weighed, unit: weighed ? 'kg' : '', codes: [code], stock: (weighed ? 40 : 60) * 1000, low: 10_000,
        tax: kenya && ['Dairy', 'Bakery', 'Fruit and vegetables'].includes(name) ? 'A' : undefined,
      });
    });
    app.saveDevice({ mode: 'shop', code: 'T1', name: 'Till 1' });
  });
  return { ok: true };
}
