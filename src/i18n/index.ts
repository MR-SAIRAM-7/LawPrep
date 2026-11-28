/**
 * UI strings. English ships first; add Telugu UI strings to `te` (any missing key
 * falls back to English) and expose a UI-language setting when ready.
 */
import { en, type StringKey } from './en';

export type { StringKey };

const te: Partial<Record<StringKey, string>> = {
  'tab.home': 'హోమ్',
  'tab.learn': 'నేర్చుకో',
  'tab.practice': 'సాధన',
  'tab.mocks': 'మాక్ టెస్టులు',
  'tab.progress': 'ప్రగతి',
};

const dictionaries = { en, te } as const;
let uiLanguage: keyof typeof dictionaries = 'en';

export function setUiLanguage(lang: keyof typeof dictionaries) {
  uiLanguage = lang;
}

/** `t('home.daysLeft', { n: 30 })` → "30 days to TG LAWCET". */
export function t(key: StringKey, vars?: Record<string, string | number>): string {
  let s: string = dictionaries[uiLanguage][key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
