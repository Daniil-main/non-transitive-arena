import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  BookOpen,
  Cpu,
  Hand,
  Loader2,
  Lock,
  RefreshCw,
  RotateCw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { PlayMoveResponse } from '../types/api.ts';

interface GameArenaProps {
  moves: string[];
  roundStatus: 'starting' | 'ready' | 'playing' | 'revealed' | 'error';
  selectedMoveIndex: number | null;
  roundResult: PlayMoveResponse | null;
  noticeMessage: string | null;
  errorMessage: string | null;
  onPlayMove: (index: number) => void;
  onNextRound: () => void;
  onOpenRules: () => void;
}

export function GameArena({
  moves,
  roundStatus,
  selectedMoveIndex,
  roundResult,
  noticeMessage,
  errorMessage,
  onPlayMove,
  onNextRound,
  onOpenRules,
}: GameArenaProps) {
  const { t } = useTranslation();
  const half = Math.floor((moves.length - 1) / 2);
  const maxKey = Math.min(moves.length, 9);

  const isDisabled = roundStatus !== 'ready';
  const result = roundResult?.result;

  const outcomeStyles =
    result === 'win'
      ? {
          ring: 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200',
          icon: <Trophy className="h-6 w-6 text-emerald-400" aria-hidden="true" />,
          title: t('arena.resultWin'),
          desc: t('arena.resultWinDesc', {
            player: roundResult?.playerMove ?? '',
            computer: roundResult?.computerMove ?? '',
          }),
        }
      : result === 'lose'
        ? {
            ring: 'border-rose-500/45 bg-rose-500/10 text-rose-200',
            icon: <XCircle className="h-6 w-6 text-rose-400" aria-hidden="true" />,
            title: t('arena.resultLose'),
            desc: t('arena.resultLoseDesc', {
              player: roundResult?.playerMove ?? '',
              computer: roundResult?.computerMove ?? '',
            }),
          }
        : {
            ring: 'border-slate-500/45 bg-slate-700/20 text-slate-100',
            icon: <RefreshCw className="h-6 w-6 text-sky-300" aria-hidden="true" />,
            title: t('arena.resultDraw'),
            desc: t('arena.resultDrawDesc', {
              move: roundResult?.playerMove ?? '',
            }),
          };

  return (
    <div className="space-y-5">
      {noticeMessage && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>{noticeMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onNextRound}
            className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30"
          >
            {t('app.retry')}
          </button>
        </div>
      )}

      {/* Duel Stage */}
      <section className="arena-grid-bg relative overflow-hidden rounded-3xl border border-slate-800/85 bg-slate-900/65 p-5 shadow-2xl shadow-black/40 sm:p-6">
        <div className="grid items-center gap-4 sm:grid-cols-[1fr_auto_1fr]">
          {/* Computer Slot */}
          <div
            className={`relative flex min-h-[120px] flex-col items-center justify-center rounded-2xl border p-4 text-center transition ${
              roundResult
                ? result === 'lose'
                  ? 'border-rose-500/50 bg-rose-500/10'
                  : 'border-slate-700/80 bg-slate-950/70'
                : 'border-amber-500/30 bg-slate-950/70'
            }`}
          >
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
              <Cpu className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              {t('arena.computerMove')}
            </div>
            <AnimatePresence mode="wait">
              {roundResult ? (
                <motion.div
                  key={`cpu-${roundResult.roundId}`}
                  initial={{ opacity: 0, scale: 0.85, rotateY: -35 }}
                  animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.28 }}
                  className="text-xl font-bold text-slate-100 sm:text-2xl"
                >
                  {roundResult.computerMove}
                </motion.div>
              ) : (
                <motion.div
                  key="cpu-locked"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-1"
                >
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-300">
                    {roundStatus === 'starting' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>{t('arena.starting')}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4" aria-hidden="true" />
                        <span>{t('arena.lockedTitle')}</span>
                      </>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {t('arena.lockedSubtitle')}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* VS */}
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-slate-700/80 bg-slate-950 font-mono text-xs font-bold text-slate-400">
            {t('arena.vs')}
          </div>

          {/* Player Slot */}
          <div
            className={`relative flex min-h-[120px] flex-col items-center justify-center rounded-2xl border p-4 text-center transition ${
              roundResult
                ? result === 'win'
                  ? 'border-emerald-500/50 bg-emerald-500/10'
                  : 'border-slate-700/80 bg-slate-950/70'
                : 'border-slate-800 bg-slate-950/70'
            }`}
          >
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
              <Hand className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
              {t('arena.yourMove')}
            </div>
            <AnimatePresence mode="wait">
              {roundResult ? (
                <motion.div
                  key={`player-${roundResult.roundId}`}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.24 }}
                  className="text-xl font-bold text-slate-100 sm:text-2xl"
                >
                  {roundResult.playerMove}
                </motion.div>
              ) : selectedMoveIndex !== null && roundStatus === 'playing' ? (
                <motion.div
                  key="player-playing"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-base font-semibold text-cyan-200"
                >
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{t('arena.playing')}</span>
                </motion.div>
              ) : (
                <motion.div
                  key="player-waiting"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-sm text-slate-400"
                >
                  {t('arena.waiting')}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Result Banner */}
        <AnimatePresence>
          {roundResult && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className={`mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 ${outcomeStyles.ring}`}
            >
              <div className="flex items-center gap-3">
                {outcomeStyles.icon}
                <div>
                  <div className="text-lg font-bold tracking-tight">{outcomeStyles.title}</div>
                  <div className="text-sm opacity-90">{outcomeStyles.desc}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onNextRound}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                {t('arena.nextRound')}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Move Selection Grid */}
      <section className="rounded-3xl border border-slate-800/85 bg-slate-900/65 p-5 shadow-xl shadow-black/30 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100 sm:text-lg">
              {t('arena.chooseMove')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
              {t('arena.chooseMoveHint')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/75 bg-slate-950/65 px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:border-sky-500/50 hover:bg-sky-500/10"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {t('arena.rulesButton')}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
          {moves.map((move, index) => {
            const isPlayerPick = roundResult
              ? roundResult.playerMoveIndex === index
              : selectedMoveIndex === index;
            const isCpuPick = roundResult?.computerMoveIndex === index;
            const shortcut = index < 9 ? index + 1 : null;

            let cardStyle =
              'border-slate-700/75 bg-slate-950/70 text-slate-100 hover:border-cyan-400/65 hover:bg-slate-800/90 hover:-translate-y-0.5';
            if (isPlayerPick && roundResult) {
              cardStyle =
                roundResult.result === 'win'
                  ? 'border-emerald-400/75 bg-emerald-500/15 text-emerald-100 ring-1 ring-emerald-400/40'
                  : roundResult.result === 'lose'
                    ? 'border-rose-400/75 bg-rose-500/15 text-rose-100 ring-1 ring-rose-400/40'
                    : 'border-sky-400/75 bg-sky-500/15 text-sky-100 ring-1 ring-sky-400/40';
            } else if (isCpuPick && roundResult) {
              cardStyle =
                'border-amber-400/65 bg-amber-500/12 text-amber-100 ring-1 ring-amber-400/35';
            }

            return (
              <motion.button
                key={`${index}-${move}`}
                type="button"
                whileTap={!isDisabled ? { scale: 0.97 } : undefined}
                disabled={isDisabled}
                onClick={() => onPlayMove(index)}
                className={`group relative flex min-h-[76px] flex-col items-start justify-between rounded-2xl border p-3.5 text-start transition disabled:cursor-not-allowed disabled:hover:translate-y-0 ${
                  isDisabled && !isPlayerPick && !isCpuPick ? 'opacity-65' : ''
                } ${cardStyle}`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-slate-400">
                    #{index + 1}
                  </span>
                  {shortcut !== null && (
                    <kbd className="hidden rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
                      {shortcut}
                    </kbd>
                  )}
                </div>
                <span className="mt-2 w-full truncate text-sm font-semibold sm:text-[15px]">
                  {move}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500 group-hover:text-slate-400">
                  {t('arena.beatsCount', { count: half })}
                </span>
              </motion.button>
            );
          })}
        </div>

        <p className="mt-4 text-xs text-slate-500">
          {t('arena.keyboardHint', { maxKey })}
        </p>
      </section>
    </div>
  );
}
