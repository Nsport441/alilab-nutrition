import { register, init, locale } from 'svelte-i18n';

// Languages with a dedicated locale file. As contributors add translations,
// register them here and add an entry to AVAILABLE_LOCALES so the language
// picker in Settings → Regional & Units shows the new option.
register('en', () => import('./en.json', { with: { type: 'json' } }));
register('fa', () => import('./fa.json', { with: { type: 'json' } }));
register('fr', () => import('./fr.json', { with: { type: 'json' } }));
register('de', () => import('./de.json', { with: { type: 'json' } }));
register('es', () => import('./es.json', { with: { type: 'json' } }));
register('ru', () => import('./ru.json', { with: { type: 'json' } }));

export const AVAILABLE_LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'fa', label: 'فارسی' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'ru', label: 'Русский' },
];

export function initI18n(initialLocale) {
  init({
    fallbackLocale: 'en',
    initialLocale: normalizeLocale(initialLocale || pickInitialLocale()),
    // Log missing-key warnings to the browser console only in dev — in
    // production builds they'd spam the console for users running a locale
    // that isn't fully translated yet.
    warnOnMissingMessages: !!import.meta.env?.DEV,
  });
}

export function normalizeLocale(value) {
  const code = typeof value === 'string' ? value.toLowerCase().split(/[-_]/)[0] : '';
  return AVAILABLE_LOCALES.some(language => language.code === code) ? code : 'en';
}

export function isRtlLocale(value) {
  return normalizeLocale(value) === 'fa';
}

let defaultManifest;
locale.subscribe(value => {
  if (!value || typeof document === 'undefined') return;
  document.documentElement.lang = value;
  document.documentElement.dir = isRtlLocale(value) ? 'rtl' : 'ltr';
  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest) {
    defaultManifest ??= manifest.href;
    const localized = new URL('manifest-fa.webmanifest', defaultManifest).href;
    const href = value === 'fa' ? localized : defaultManifest;
    if (manifest.href !== href) manifest.href = href;
  }
  try { localStorage.setItem('nt:offlineLanguage', value); } catch { /* storage unavailable */ }
});

export function pickInitialLocale() {
  const browser = globalThis.window?.navigator;
  return normalizeLocale(browser?.language || browser?.languages?.[0]);
}
