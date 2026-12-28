import type { Settings } from './settings.ts';
import { PACKS } from './languages.ts';

export const LANGUAGES: Record<string, string> = { en: 'English', sw: 'Kiswahili', fr: 'Français', es: 'Español', pt: 'Português', ar: 'العربية' };
/** A shop's own wording wins, then the chosen language, then English. */
export const wordsFor = (s: Pick<Settings, 'words' | 'language'>) => (en: string) => s.words[en] || PACKS[s.language]?.[en] || en;
