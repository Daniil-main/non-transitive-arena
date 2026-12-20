import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Globe, Loader2, Search, Sparkles } from 'lucide-react';
import {
  BCP47_PATTERN,
  LANGUAGE_OPTIONS,
  isRtlLanguageCode,
  normalizeLanguageDisplay,
} from '../lib/languages.ts';
import { getTranslationMeta } from '../i18n/index.ts';
import type { TranslationMeta } from '../types/api.ts';

interface LanguageSwitcherProps {
  currentLanguage: string;
  baseLanguages: string[];
  dynamicTranslationEnabled: boolean;
  isTranslating: boolean;
  lastMeta?: TranslationMeta;
  onSelectLanguage: (code: string) => void;
}

export function LanguageSwitcher({
  currentLanguage,
  baseLanguages,
  dynamicTranslationEnabled,
  isTranslating,
  lastMeta,
  onSelectLanguage,
}: LanguageSwitcherProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const normalizedBase = useMemo(
    () => new Set(baseLanguages.map((l) => l.toLowerCase())),
    [baseLanguages],
  );

  const currentPrimary = currentLanguage.toLowerCase().split(/[-_]/)[0];
  const currentMeta = lastMeta ?? getTranslationMeta(currentLanguage);

  const isBaseLanguage = (code: string): boolean => {
    const lower = code.toLowerCase();
    return normalizedBase.has(lower) || normalizedBase.has(lower.split(/[-_]/)[0]);
  };

  const filteredLanguages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return LANGUAGE_OPTIONS;
    return LANGUAGE_OPTIONS.filter(
      (opt) =>
        opt.code.toLowerCase().includes(q) ||
        opt.nativeName.toLowerCase().includes(q) ||
        opt.englishName.toLowerCase().includes(q),
    );
  }, [search]);

  const trimmedQuery = search.trim();
  const canUseCustomCode =
    trimmedQuery.length >= 2 &&
    trimmedQuery.length <= 20 &&
    BCP47_PATTERN.test(trimmedQuery) &&
    !LANGUAGE_OPTIONS.some((opt) => opt.code.toLowerCase() === trimmedQuery.toLowerCase());

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus());

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleChoose = (code: string) => {
    setOpen(false);
    setSearch('');
    onSelectLanguage(code);
  };

  const isActiveCode = (code: string) => {
    const lower = code.toLowerCase();
    return lower === currentLanguage.toLowerCase() || (lower === currentPrimary && !LANGUAGE_OPTIONS.some((o) => o.code.toLowerCase() === currentLanguage.toLowerCase()));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('header.language')}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/75 px-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-500/80 hover:bg-slate-800/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
      >
        {isTranslating ? (
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" aria-hidden="true" />
        ) : (
          <Globe className="h-4 w-4 text-slate-400" aria-hidden="true" />
        )}
        <span className="hidden max-w-[100px] truncate sm:inline">
          {normalizeLanguageDisplay(currentLanguage)}
        </span>
        <span className="font-mono text-xs uppercase text-slate-400 sm:hidden">
          {currentPrimary}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('language.title')}
          className="absolute end-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl shadow-black/60 backdrop-blur-xl"
        >
          <div className="border-b border-slate-800 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
                {t('language.title')}
              </span>
              {currentMeta && currentMeta.source !== 'base' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                  {currentMeta.source === 'cache' ? t('language.cachedBadge') : t('language.dynamicBadge')}
                </span>
              )}
            </div>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('language.searchPlaceholder')}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2 ps-8 pe-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/70 focus:outline-none"
              />
            </div>
            {!dynamicTranslationEnabled && (
              <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-amber-200/90">
                {t('language.aiRequiredNote')}
              </p>
            )}
          </div>

          <div role="listbox" className="custom-scrollbar max-h-72 overflow-y-auto p-1.5">
            {canUseCustomCode && (
              <button
                type="button"
                onClick={() => handleChoose(trimmedQuery)}
                className="mb-1 flex w-full items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-start text-sm text-cyan-200 transition hover:bg-cyan-500/20"
              >
                <span className="truncate font-medium">
                  {t('language.useCustomCode', { code: trimmedQuery })}
                </span>
                <Sparkles className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
              </button>
            )}

            {filteredLanguages.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-slate-400">
                {t('language.noResults')}
              </div>
            ) : (
              filteredLanguages.map((opt) => {
                const active = isActiveCode(opt.code);
                const base = isBaseLanguage(opt.code);
                const rtl = Boolean(opt.rtl || isRtlLanguageCode(opt.code));
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => handleChoose(opt.code)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start transition ${
                      active
                        ? 'bg-cyan-500/15 text-cyan-100 ring-1 ring-cyan-500/35'
                        : 'text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{opt.nativeName}</span>
                        {rtl && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                            {t('language.rtlTag')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span className="truncate">{opt.englishName}</span>
                        <span>·</span>
                        <span className="font-mono">{opt.code}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {base ? (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                          {t('language.baseBadge')}
                        </span>
                      ) : (
                        <span className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                          {t('language.dynamicBadge')}
                        </span>
                      )}
                      {active && <Check className="h-4 w-4 text-cyan-400" aria-hidden="true" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
