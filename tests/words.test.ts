import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { PACKS } from '../shared/languages.ts';
import { LANGUAGES, wordsFor } from '../shared/words.ts';
import { WORDS } from '../shared/wordlist.ts';
import { defaults } from '../shared/settings.ts';

test('every language covers the same words, and each word is one the app really shows', () => {
  const [first, ...rest] = Object.values(PACKS).map((p) => Object.keys(p)), known = new Set([...WORDS, defaults.receipt.footer]);
  assert.deepEqual(Object.keys(LANGUAGES).filter((l) => l !== 'en').sort(), Object.keys(PACKS).sort());
  for (const r of rest) assert.deepEqual(r, first);
  for (const p of Object.values(PACKS)) for (const [en, v] of Object.entries(p)) assert.ok(v?.trim(), `no translation: ${en}`);
  assert.deepEqual(first.filter((w) => !known.has(w)), [], 'not on any screen');
});
test("a shop's own word wins over the language", () => {
  assert.equal(wordsFor({ language: 'sw', words: {} })('Customer'), 'Mteja');
  assert.equal(wordsFor({ language: 'sw', words: { Customer: 'Mwanachama' } })('Customer'), 'Mwanachama');
});
test('the word list is up to date', () => { execFileSync(process.execPath, [join(import.meta.dirname, '../scripts/words.mjs'), '--check']); });
