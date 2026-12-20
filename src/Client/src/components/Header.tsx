import { useTranslation } from 'react-i18next';
import { BookOpen, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import type { TranslationMeta } from '../types/api.ts';

interface HeaderProps {
  moveCount: number;
  currentLanguage: string;
  baseLanguages: string[];
  aiEnabled: boolean;
  dynamicTranslationEnabled: boolean;
  isTranslating: boolean;
  lastTranslationMeta?: TranslationMeta;
  onSelectLanguage: (code: string) => void;
  onOpenRules: () => void;
  onOpenSettings: () => void;
  onOpenAssistant: () => void;
}

export function Header({
  moveCount,
  currentLanguage,
  baseLanguages,
  aiEnabled,
  dynamicTranslationEnabled,
  isTranslating,
  lastTranslationMeta,
  onSelectLanguage,
  onOpenRules,
  onOpenSettings,
  onOpenAssistant,
}: HeaderProps) {
  const { t } = useTranslation();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/25 via-sky-500/20 to-indigo-500/30 ring-1 ring-cyan-400/35 shadow-lg shadow-cyan-950/40">
            <ShieldCheck className="h-5 w-5 text-cyan-300" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-100 sm:text-lg">
                {t('app.title')}
              </h1>
              <span className="hidden rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-300 sm:inline-flex">
                {t('app.movesBadge', { count: moveCount })}
              </span>
            </div>
            <p className="hidden truncate text-xs text-slate-400 md:block">
              {t('app.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/75 px-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-500/80 hover:bg-slate-800/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:px-3"
          >
            <BookOpen className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <span className="hidden sm:inline">{t('header.rules')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/75 px-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-500/80 hover:bg-slate-800/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:px-3"
          >
            <SlidersHorizontal className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span className="hidden sm:inline">{t('header.settings')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAssistant}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 sm:px-3 ${
              aiEnabled
                ? 'border-indigo-500/45 bg-indigo-500/15 text-indigo-200 hover:border-indigo-400/70 hover:bg-indigo-500/25'
                : 'border-slate-700/70 bg-slate-900/75 text-slate-400 hover:border-slate-500/80 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-4 w-4 text-indigo-300" aria-hidden="true" />
            <span className="hidden sm:inline">{t('header.aiAssistant')}</span>
          </button>

          <LanguageSwitcher
            currentLanguage={currentLanguage}
            baseLanguages={baseLanguages}
            dynamicTranslationEnabled={dynamicTranslationEnabled}
            isTranslating={isTranslating}
            lastMeta={lastTranslationMeta}
            onSelectLanguage={onSelectLanguage}
          />
        </div>
      </div>
    </header>
  );
}
