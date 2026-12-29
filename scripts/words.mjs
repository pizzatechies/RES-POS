// Collects every word the screens and receipts can show into shared/wordlist.ts, for the Words settings and the translations.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..'), out = new Set(), add = (s) => { const v = s.replace(/\\'/g, "'").trim(); if (/[A-Za-z]{2}/.test(v)) out.add(v); };
const grab = (text, res) => { for (const re of res) for (const m of text.matchAll(re)) add(m[1]); };
for (const f of readdirSync(join(root, 'web/src')).filter((f) => /\.tsx?$/.test(f))) grab(readFileSync(join(root, 'web/src', f), 'utf8'), [/\bt\('((?:[^'\\]|\\.)+)'\)/g, /\b(?:say|miss)\('((?:[^'\\]|\\.)+)'/g, /\[\s*'[\w.]+', '([A-Z][^']+)'/g, /[?:] '([A-Z][^']+)'(?=\s*[:)])/g, /label: '([A-Z][^']+)'/g, /\b\w+: '([A-Z][a-z][^']*)'/g, /error: '([^']+)'/g]);
for (const [f, list] of [['Order.tsx', /const REASONS = \[(.*?)\]/], ['Setup.tsx', /className="kinds">(.*?)as const/]]) grab(list.exec(readFileSync(join(root, 'web/src', f), 'utf8'))[0], [/'([A-Z][^']+)'/g]);
grab(readFileSync(join(root, 'shared/receipt.ts'), 'utf8'), [/\bt\('((?:[^'\\]|\\.)+)'\)/g]);
grab(readFileSync(join(root, 'shared/settings.ts'), 'utf8'), [/^\s+\w+: '([A-Z][^']+)', \w+: '/gm, /, \w+: '([A-Z][^']+)'(?=,)/g, /label: '([^']+)'/g, /\b(?:table|takeaway|delivery|counter): '([^']+)'/g]);
grab(readFileSync(join(root, 'shared/ticket.ts'), 'utf8'), [/\bt\('((?:[^'\\]|\\.)+)'\)/g]);
grab(readFileSync(join(root, 'server/setup.ts'), 'utf8'), [/station\('\w+', '([^']+)'/g, /'([A-Z][^']+)'(?=[^\]]*\]\.map\(t\))/g, /\bt\('((?:[^'\\]|\\.)+)'\)/g, /\? '([A-Z][^']+)' : defaults/g]);
for (const f of readdirSync(join(root, 'server'))) grab(readFileSync(join(root, 'server', f), 'utf8'), [/\b(?:fail|later)\('((?:[^'\\]|\\.)+)'/g]);
const list = [...out].filter((w) => !/^(GET|POST|PUT|DELETE|PATCH)\b|^#|^https?:/.test(w)).sort((a, b) => a.localeCompare(b, 'en'));
const text = `// Made by "npm run words". Do not edit by hand.\nexport const WORDS: string[] = ${JSON.stringify(list, null, 1)};\n`, file = join(root, 'shared/wordlist.ts');
if (process.argv.includes('--check')) { if (readFileSync(file, 'utf8') !== text) { console.error('shared/wordlist.ts is out of date. Run: npm run words'); process.exit(1); } } else { writeFileSync(file, text); console.log(`${list.length} words`); }
