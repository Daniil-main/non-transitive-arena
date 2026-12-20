import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  CheckCircle2,
  GripVertical,
  Loader2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, fetchRandomMoveNames } from '../lib/api.ts';
import { createClientId } from '../lib/crypto.ts';
import { validateMovesLocal } from '../lib/rules.ts';
import type { GameLimits } from '../types/api.ts';
import { RulesVisualizer } from './RulesVisualizer.tsx';

interface DraftMove {
  id: string;
  name: string;
}

interface SortableMoveRowProps {
  item: DraftMove;
  index: number;
  maxLength: number;
  onChange: (id: string, name: string) => void;
  onRemove: (id: string) => void;
}

function SortableMoveRow({ item, index, maxLength, onChange, onRemove }: SortableMoveRowProps) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 rounded-2xl border px-2.5 py-2 transition ${
        isDragging
          ? 'z-20 border-cyan-400/70 bg-slate-800 shadow-xl shadow-black/50'
          : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t('settings.dragMove', { move: item.name || `#${index + 1}` })}
        className="flex h-8 w-8 shrink-0 cursor-grab items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-800 hover:text-slate-200 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      <span className="w-8 shrink-0 text-center font-mono text-[11px] font-medium text-slate-500">
        {t('settings.moveIndex', { index: index + 1 })}
      </span>

      <input
        type="text"
        value={item.name}
        maxLength={maxLength}
        onChange={(e) => onChange(item.id, e.target.value)}
        placeholder={t('settings.movePlaceholder')}
        className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-500/70 focus:outline-none"
      />

      <button
        type="button"
        onClick={() => onRemove(item.id)}
        aria-label={t('settings.deleteMove')}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

interface SettingsDrawerProps {
  open: boolean;
  activeMoves: string[];
  defaultMoves: string[];
  limits: GameLimits;
  currentLanguage: string;
  onClose: () => void;
  onApply: (moves: string[]) => void;
}

export function SettingsDrawer({
  open,
  activeMoves,
  defaultMoves,
  limits,
  currentLanguage,
  onClose,
  onApply,
}: SettingsDrawerProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'moves' | 'rules'>('moves');
  const [draft, setDraft] = useState<DraftMove[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [lastLocale, setLastLocale] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!open) return;
    setDraft(activeMoves.map((name) => ({ id: createClientId(), name })));
    setTab('moves');
    setGenerateError(null);
    setLastLocale(null);
  }, [open, activeMoves]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const draftNames = useMemo(() => draft.map((d) => d.name), [draft]);
  const validation = useMemo(
    () => validateMovesLocal(draftNames, limits),
    [draftNames, limits],
  );
  const half = Math.floor((draft.length - 1) / 2);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setDraft((prev) => {
      const oldIdx = prev.findIndex((i) => i.id === active.id);
      const newIdx = prev.findIndex((i) => i.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      return arrayMove(prev, oldIdx, newIdx);
    });
  };

  const handleChangeName = (id: string, name: string) => {
    setDraft((prev) => prev.map((item) => (item.id === id ? { ...item, name } : item)));
  };

  const handleRemove = (id: string) => {
    setDraft((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddRandom = async (count: number) => {
    const remaining = limits.maxMoves - draft.length;
    if (remaining <= 0 || isGenerating) return;
    const requested = Math.min(count, remaining, limits.maxRandomNamesPerRequest);
    setIsGenerating(true);
    setGenerateError(null);

    try {
      const existingNames = draft.map((d) => d.name.trim()).filter(Boolean);
      const response = await fetchRandomMoveNames(requested, existingNames, currentLanguage);
      const appended = response.names.map((name) => ({ id: createClientId(), name }));
      setDraft((prev) => [...prev, ...appended]);
      setLastLocale(response.localeUsed);
    } catch (err) {
      if (err instanceof ApiError) {
        const key = `errors.${err.code}`;
        setGenerateError(t(key, { defaultValue: t('settings.generateError') }));
      } else {
        setGenerateError(t('settings.generateError'));
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleReset = () => {
    setDraft(defaultMoves.map((name) => ({ id: createClientId(), name })));
    setGenerateError(null);
    setLastLocale(null);
  };

  const handleApply = () => {
    if (!validation.isValid) return;
    onApply(validation.normalizedMoves);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={t('settings.title')}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 flex h-full w-full max-w-xl flex-col border-s border-slate-700/80 bg-slate-900 shadow-2xl shadow-black/70"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                  <SlidersHorizontal className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-100">{t('settings.title')}</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {t('settings.subtitle', { half: Math.max(1, half) })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('settings.close')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/70 text-slate-400 transition hover:bg-slate-700 hover:text-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-2.5">
              <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/80 p-1">
                <button
                  type="button"
                  onClick={() => setTab('moves')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    tab === 'moves'
                      ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/35'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('settings.tabMoves', { count: draft.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('rules')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    tab === 'rules'
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/35'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('settings.tabRules')}
                </button>
              </div>
              <span className="hidden text-[11px] text-slate-500 sm:inline">
                {limits.minMoves}–{limits.maxMoves}
              </span>
            </div>

            {/* Body */}
            <div className="custom-scrollbar flex-1 overflow-y-auto px-5 py-4">
              {tab === 'moves' ? (
                <div className="space-y-4">
                  {/* Action toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isGenerating || draft.length >= limits.maxMoves}
                      onClick={() => void handleAddRandom(1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
                    >
                      {isGenerating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isGenerating ? t('settings.generating') : t('settings.addOne')}
                    </button>

                    <button
                      type="button"
                      disabled={isGenerating || draft.length + 2 > limits.maxMoves}
                      onClick={() => void handleAddRandom(2)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('settings.addPair')}
                    </button>

                    <button
                      type="button"
                      onClick={handleReset}
                      className="ms-auto inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-slate-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('settings.resetDefault')}
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-400">{t('settings.orderHint')}</p>

                  {lastLocale && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
                      {t('settings.localeNote', { locale: lastLocale })}
                    </div>
                  )}

                  {generateError && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                      <span>{generateError}</span>
                    </div>
                  )}

                  {/* Sortable list */}
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={draft.map((d) => d.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-2">
                        {draft.map((item, idx) => (
                          <SortableMoveRow
                            key={item.id}
                            item={item}
                            index={idx}
                            maxLength={limits.maxMoveNameLength}
                            onChange={handleChangeName}
                            onRemove={handleRemove}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                </div>
              ) : validation.isValid ? (
                <RulesVisualizer moves={validation.normalizedMoves} compact />
              ) : (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>
                    {validation.error
                      ? t(validation.error.i18nKey, validation.error.params)
                      : t('errors.INVALID_ODD_COUNT')}
                  </span>
                </div>
              )}
            </div>

            {/* Footer validation + buttons */}
            <div className="space-y-3 border-t border-slate-800 bg-slate-950/75 px-5 py-4">
              {validation.isValid ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>
                    {t('settings.validStatus', {
                      count: validation.normalizedMoves.length,
                      half: Math.floor((validation.normalizedMoves.length - 1) / 2),
                    })}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>
                    {validation.error
                      ? t(validation.error.i18nKey, validation.error.params)
                      : t('errors.INVALID_ODD_COUNT')}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
                >
                  {t('settings.cancel')}
                </button>
                <button
                  type="button"
                  disabled={!validation.isValid || isGenerating}
                  onClick={handleApply}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t('settings.apply')}
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
