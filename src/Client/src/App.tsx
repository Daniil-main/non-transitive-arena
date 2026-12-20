import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Loader2, ShieldCheck, X } from 'lucide-react';
import { Header } from './components/Header.tsx';
import { GameArena } from './components/GameArena.tsx';
import { FairnessPanel } from './components/FairnessPanel.tsx';
import { RulesModal } from './components/RulesModal.tsx';
import { SettingsDrawer } from './components/SettingsDrawer.tsx';
import { AiChatDrawer } from './components/AiChatDrawer.tsx';
import {
  ApiError,
  fetchDefaultConfig,
  playGameMove,
  startGameRound,
} from './lib/api.ts';
import { DEFAULT_LIMITS, validateMovesLocal } from './lib/rules.ts';
import { clearSavedScore, loadSavedMoves, saveMoves } from './lib/storage.ts';
import {
  applyDocumentDirection,
  getTranslationMeta,
  subscribeTranslationEvents,
} from './i18n/index.ts';
import type {
  DefaultConfigResponse,
  LastRoundContextDto,
  PlayMoveResponse,
  TranslationMeta,
} from './types/api.ts';

type RoundStatus = 'starting' | 'ready' | 'playing' | 'revealed' | 'error';

export default function App() {
  const { t, i18n } = useTranslation();

  const [bootState, setBootState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [config, setConfig] = useState<DefaultConfigResponse | null>(null);
  const [moves, setMoves] = useState<string[]>([]);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [roundHmac, setRoundHmac] = useState<string | null>(null);
  const [roundStatus, setRoundStatus] = useState<RoundStatus>('starting');
  const [selectedMoveIndex, setSelectedMoveIndex] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<PlayMoveResponse | null>(null);
  const [lastRoundContext, setLastRoundContext] = useState<LastRoundContextDto | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [rulesOpen, setRulesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const [isTranslating, setIsTranslating] = useState(false);
  const [translationFallbackLang, setTranslationFallbackLang] = useState<string | null>(null);
  const [lastTranslationMeta, setLastTranslationMeta] = useState<TranslationMeta | undefined>(() =>
    getTranslationMeta(i18n.resolvedLanguage || i18n.language || 'en'),
  );

  const requestSeqRef = useRef(0);
  const currentLanguage = i18n.resolvedLanguage || i18n.language || 'en';

  const startRound = useCallback(
    async (targetMoves: string[], preserveNotice = false) => {
      const seq = ++requestSeqRef.current;
      setRoundStatus('starting');
      setRoundResult(null);
      setSelectedMoveIndex(null);
      setErrorMessage(null);
      if (!preserveNotice) {
        setNoticeMessage(null);
      }

      try {
        const res = await startGameRound(targetMoves);
        if (requestSeqRef.current !== seq) return;
        setRoundId(res.roundId);
        setRoundHmac(res.hmac);
        setRoundStatus('ready');
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        setRoundId(null);
        setRoundHmac(null);
        setRoundStatus('error');
        if (err instanceof ApiError) {
          setErrorMessage(t(`errors.${err.code}`, { defaultValue: t('arena.startError') }));
        } else {
          setErrorMessage(t('arena.startError'));
        }
      }
    },
    [t],
  );

  const bootstrap = useCallback(async () => {
    setBootState('loading');
    clearSavedScore();
    try {
      const cfg = await fetchDefaultConfig();
      setConfig(cfg);

      const saved = loadSavedMoves();
      const candidate =
        saved && validateMovesLocal(saved, cfg.limits).isValid ? saved : cfg.defaultMoves;
      setMoves(candidate);
      saveMoves(candidate);
      setBootState('ready');
      void startRound(candidate);
    } catch {
      setBootState('error');
    }
  }, [startRound]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    return subscribeTranslationEvents((event) => {
      if (event.type === 'meta') {
        setLastTranslationMeta(event.meta);
        applyDocumentDirection(event.meta.normalized, event.meta.isRtl);
      } else {
        setTranslationFallbackLang(event.language);
        if ((i18n.resolvedLanguage || i18n.language) !== 'en') {
          void i18n.changeLanguage('en');
        }
      }
    });
  }, [i18n]);

  const handleSelectLanguage = useCallback(
    async (code: string) => {
      setTranslationFallbackLang(null);
      setIsTranslating(true);
      try {
        await i18n.changeLanguage(code);
        const meta = getTranslationMeta(code);
        if (meta) {
          setLastTranslationMeta(meta);
          applyDocumentDirection(meta.normalized, meta.isRtl);
        } else {
          applyDocumentDirection(code);
        }
      } catch {
        setTranslationFallbackLang(code);
        await i18n.changeLanguage('en');
      } finally {
        setIsTranslating(false);
      }
    },
    [i18n],
  );

  const handlePlayMove = useCallback(
    async (index: number) => {
      if (roundStatus !== 'ready' || !roundId) return;
      const seq = ++requestSeqRef.current;
      setRoundStatus('playing');
      setSelectedMoveIndex(index);
      setErrorMessage(null);
      setNoticeMessage(null);

      try {
        const result = await playGameMove(roundId, index);
        if (requestSeqRef.current !== seq) return;
        setRoundResult(result);
        setRoundHmac(result.hmac);
        setRoundStatus('revealed');
        setLastRoundContext({
          playerMove: result.playerMove,
          computerMove: result.computerMove,
          result: result.result,
        });
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        if (err instanceof ApiError && err.code === 'ROUND_EXPIRED') {
          setNoticeMessage(t('arena.roundExpiredNotice'));
          void startRound(moves, true);
          return;
        }
        setRoundStatus('ready');
        setSelectedMoveIndex(null);
        if (err instanceof ApiError) {
          setErrorMessage(t(`errors.${err.code}`, { defaultValue: t('arena.playError') }));
        } else {
          setErrorMessage(t('arena.playError'));
        }
      }
    },
    [roundStatus, roundId, moves, startRound, t],
  );

  const handleNextRound = useCallback(() => {
    void startRound(moves);
  }, [moves, startRound]);

  const handleApplyMoves = useCallback(
    (nextMoves: string[]) => {
      setMoves(nextMoves);
      saveMoves(nextMoves);
      setSettingsOpen(false);
      setLastRoundContext(null);
      void startRound(nextMoves);
    },
    [startRound],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (rulesOpen || settingsOpen || assistantOpen) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (roundStatus === 'ready' && event.key >= '1' && event.key <= '9') {
        const idx = Number(event.key) - 1;
        if (idx < moves.length) {
          event.preventDefault();
          void handlePlayMove(idx);
        }
      } else if (roundStatus === 'revealed' && event.key === 'Enter') {
        event.preventDefault();
        handleNextRound();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    rulesOpen,
    settingsOpen,
    assistantOpen,
    roundStatus,
    moves.length,
    handlePlayMove,
    handleNextRound,
  ]);

  if (bootState === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-300">{t('app.loading')}</p>
      </div>
    );
  }

  if (bootState === 'error' || !config) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/10 text-rose-400">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="max-w-sm text-sm text-slate-200">{t('app.loadError')}</p>
        <button
          type="button"
          onClick={() => void bootstrap()}
          className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
        >
          {t('app.retry')}
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        moveCount={moves.length}
        currentLanguage={currentLanguage}
        baseLanguages={config.baseLanguages}
        aiEnabled={config.features.aiEnabled}
        dynamicTranslationEnabled={config.features.dynamicTranslationEnabled}
        isTranslating={isTranslating}
        lastTranslationMeta={lastTranslationMeta}
        onSelectLanguage={(code) => void handleSelectLanguage(code)}
        onOpenRules={() => setRulesOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAssistant={() => setAssistantOpen(true)}
      />

      {isTranslating && (
        <div className="border-b border-cyan-500/20 bg-cyan-500/10 px-4 py-2 text-center text-xs text-cyan-200">
          <span className="inline-flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {t('language.loading')}
          </span>
        </div>
      )}

      {translationFallbackLang && (
        <div className="border-b border-amber-500/25 bg-amber-500/10 px-4 py-2">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 text-xs text-amber-200">
            <span>{t('language.fallbackNotice', { lang: translationFallbackLang })}</span>
            <button
              type="button"
              onClick={() => setTranslationFallbackLang(null)}
              aria-label={t('language.dismiss')}
              className="rounded-lg p-1 text-amber-200/80 transition hover:bg-amber-500/20 hover:text-amber-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <GameArena
            moves={moves}
            roundStatus={roundStatus}
            selectedMoveIndex={selectedMoveIndex}
            roundResult={roundResult}
            noticeMessage={noticeMessage}
            errorMessage={errorMessage}
            onPlayMove={(idx) => void handlePlayMove(idx)}
            onNextRound={handleNextRound}
            onOpenRules={() => setRulesOpen(true)}
          />
          <FairnessPanel hmac={roundHmac} roundResult={roundResult} />
        </div>
      </main>

      <footer className="border-t border-slate-800/70 py-4 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-4">
          <ShieldCheck className="h-3.5 w-3.5 text-cyan-500/70" aria-hidden="true" />
          <span>{t('app.footerFairness')}</span>
        </div>
      </footer>

      <RulesModal open={rulesOpen} moves={moves} onClose={() => setRulesOpen(false)} />

      <SettingsDrawer
        open={settingsOpen}
        activeMoves={moves}
        defaultMoves={config.defaultMoves}
        limits={config.limits ?? DEFAULT_LIMITS}
        currentLanguage={currentLanguage}
        onClose={() => setSettingsOpen(false)}
        onApply={handleApplyMoves}
      />

      <AiChatDrawer
        open={assistantOpen}
        aiEnabled={config.features.aiEnabled}
        moves={moves}
        currentLanguage={currentLanguage}
        lastRound={lastRoundContext}
        onClose={() => setAssistantOpen(false)}
      />
    </div>
  );
}
