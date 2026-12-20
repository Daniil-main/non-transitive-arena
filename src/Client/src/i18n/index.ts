import i18n from 'i18next';
import HttpBackend from 'i18next-http-backend';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import enLocale from './locales/en.json';
import { isRtlLanguageCode } from '../lib/languages.ts';
import { LANGUAGE_STORAGE_KEY } from '../lib/storage.ts';
import type { TranslationMeta, TranslationSource } from '../types/api.ts';
import type { HttpBackendOptions, RequestCallback } from 'i18next-http-backend';

type TranslationEvent =
  | { type: 'meta'; meta: TranslationMeta }
  | { type: 'error'; language: string; code: string; message: string };

type Listener = (event: TranslationEvent) => void;

const listeners = new Set<Listener>();
const metaCache = new Map<string, TranslationMeta>([
  [
    'en',
    {
      language: 'en',
      normalized: 'en',
      source: 'base',
      isRtl: false,
    },
  ],
]);

export function subscribeTranslationEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTranslationMeta(lang: string): TranslationMeta | undefined {
  const key = lang.trim().toLowerCase();
  return metaCache.get(key) ?? metaCache.get(key.split(/[-_]/)[0]);
}

function emit(event: TranslationEvent): void {
  listeners.forEach((listener) => listener(event));
}

export function applyDocumentDirection(lang: string, explicitRtl?: boolean): void {
  const rtl = explicitRtl ?? getTranslationMeta(lang)?.isRtl ?? isRtlLanguageCode(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
}

function normalizeSourceHeader(raw: string | null): TranslationSource {
  if (raw === 'gemini' || raw === 'cache' || raw === 'base') {
    return raw;
  }
  return 'base';
}

function extractRequestedLang(url: string): string {
  const idx = url.lastIndexOf('/');
  if (idx < 0) return 'en';
  return decodeURIComponent(url.slice(idx + 1).split('?')[0]);
}

void i18n
  .use(HttpBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: enLocale },
    },
    partialBundledLanguages: true,
    fallbackLng: 'en',
    load: 'currentOnly',
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
    },
    backend: {
      loadPath: '/api/i18n/translations/{{lng}}',
      request: (_options: HttpBackendOptions, url:string, _payload: Record<string, unknown> | string | undefined, callback: RequestCallback) => {
        const requestedLang = extractRequestedLang(url);
        fetch(url, { headers: { Accept: 'application/json' } })
          .then(async (response) => {
            const text = await response.text();
            if (!response.ok) {
              let code = 'TRANSLATION_FAILED';
              let message = response.statusText || 'Translation failed';
              try {
                const parsed = JSON.parse(text) as { code?: string; message?: string };
                if (parsed.code) code = parsed.code;
                if (parsed.message) message = parsed.message;
              } catch {
                // Keep defaults
              }
              emit({ type: 'error', language: requestedLang, code, message });
              callback(new Error(code), { status: response.status, data: text });
              return;
            }

            const source = normalizeSourceHeader(response.headers.get('X-Translation-Source'));
            const rtlHeader = response.headers.get('X-Language-Rtl');
            const normalized = response.headers.get('X-Language-Normalized') || requestedLang;
            const isRtl = rtlHeader !== null ? rtlHeader === 'true' : isRtlLanguageCode(normalized);

            const meta: TranslationMeta = {
              language: requestedLang,
              normalized,
              source,
              isRtl,
            };
            metaCache.set(requestedLang.toLowerCase(), meta);
            metaCache.set(normalized.toLowerCase(), meta);
            emit({ type: 'meta', meta });

            callback(null, { status: response.status, data: text });
          })
          .catch(() => {
            emit({
              type: 'error',
              language: requestedLang,
              code: 'NETWORK_ERROR',
              message: 'Network error loading translations.',
            });
            callback(new Error('NETWORK_ERROR'), { status: 500, data: '' });
          });
      },
    },
    react: {
      useSuspense: false,
    },
  });

i18n.on('languageChanged', (lng) => {
  applyDocumentDirection(lng);
});

applyDocumentDirection(i18n.resolvedLanguage || i18n.language || 'en');

export default i18n;
