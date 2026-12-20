import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Bot,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { ApiError, askAssistant } from '../lib/api.ts';
import type { AssistantChatMessageDto, LastRoundContextDto } from '../types/api.ts';

interface ChatItem extends AssistantChatMessageDto {
  id: string;
  usedTools?: boolean;
  toolsInvoked?: string[];
}

interface AiChatDrawerProps {
  open: boolean;
  aiEnabled: boolean;
  moves: string[];
  currentLanguage: string;
  lastRound: LastRoundContextDto | null;
  onClose: () => void;
}

const MAX_QUESTION_LENGTH = 500;
const MAX_HISTORY_TO_SEND = 12;

/**
 * Safely renders simple inline bold (**text**) and code (`text`) without dangerouslySetInnerHTML.
 */
function renderInlineTokens(line: string, keyPrefix: string): ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] text-cyan-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={key}>{part}</span>;
  });
}

function SafeMessageText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={`sp-${idx}`} className="h-1" />;
        const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={`li-${idx}`} className="flex items-start gap-2 ps-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">{renderInlineTokens(bulletMatch[1], `l-${idx}`)}</div>
            </div>
          );
        }
        return <p key={`p-${idx}`}>{renderInlineTokens(line, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

export function AiChatDrawer({
  open,
  aiEnabled,
  moves,
  currentLanguage,
  lastRound,
  onClose,
}: AiChatDrawerProps) {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [question, setQuestion] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const attachedLastRound = useMemo(() => {
    if (!lastRound) return null;
    const set = new Set(moves);
    if (set.has(lastRound.playerMove) && set.has(lastRound.computerMove)) {
      return lastRound;
    }
    return null;
  }, [lastRound, moves]);

  const suggestions = useMemo(() => {
    if (moves.length === 0) return [];
    const list: string[] = [
      t('assistant.suggestionCounter', { move: moves[0] }),
      t('assistant.suggestionMatchup', {
        moveA: moves[0],
        moveB: moves[1] ?? moves[0],
      }),
      t('assistant.suggestionStrategy'),
    ];
    if (attachedLastRound) {
      list.push(t('assistant.suggestionLastRound'));
    }
    return list;
  }, [t, moves, attachedLastRound]);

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

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending]);

  const submitQuestion = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !aiEnabled || isSending) return;

    const historyPayload: AssistantChatMessageDto[] = messages
      .slice(-MAX_HISTORY_TO_SEND)
      .map((m) => ({ role: m.role, content: m.content }));

    const userMsg: ChatItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setErrorMsg(null);
    setIsSending(true);

    try {
      const response = await askAssistant({
        moves,
        question: trimmed,
        language: currentLanguage,
        history: historyPayload,
        lastRound: attachedLastRound,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: response.answer,
          usedTools: response.usedTools,
          toolsInvoked: response.toolsInvoked,
        },
      ]);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(t(`errors.${err.code}`, { defaultValue: t('assistant.errorFallback') }));
      } else {
        setErrorMsg(t('assistant.errorFallback'));
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  const charsLeft = MAX_QUESTION_LENGTH - question.length;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={t('assistant.title')}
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
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-s border-slate-700/80 bg-slate-900 shadow-2xl shadow-black/70"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/35">
                  <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-100">{t('assistant.title')}</h2>
                  <p className="mt-0.5 text-xs text-slate-400">{t('assistant.subtitle')}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setErrorMsg(null);
                    }}
                    aria-label={t('assistant.clear')}
                    title={t('assistant.clear')}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/70 text-slate-400 transition hover:bg-slate-700 hover:text-slate-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('assistant.close')}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/70 text-slate-400 transition hover:bg-slate-700 hover:text-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Context badges */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/70 bg-slate-950/50 px-5 py-2.5 text-[11px]">
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 font-medium text-cyan-200">
                {t('assistant.contextBadge', { count: moves.length })}
              </span>
              {attachedLastRound && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-medium text-emerald-200">
                  {t('assistant.lastRoundBadge')}
                </span>
              )}
            </div>

            {/* Chat history */}
            <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {!aiEnabled ? (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
                  <div className="flex items-center gap-2 font-semibold text-amber-200">
                    <AlertCircle className="h-4.5 w-4.5 shrink-0 text-amber-400" aria-hidden="true" />
                    <span>{t('assistant.disabledTitle')}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-amber-200/90">
                    {t('assistant.disabledBody')}
                  </p>
                </div>
              ) : messages.length === 0 ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-2xl border border-slate-800 bg-slate-950/65 p-4">
                    <Bot className="mt-0.5 h-5 w-5 shrink-0 text-indigo-300" aria-hidden="true" />
                    <p className="text-sm leading-relaxed text-slate-300">
                      {t('assistant.welcome')}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((text, idx) => (
                      <button
                        key={`sug-${idx}`}
                        type="button"
                        onClick={() => void submitQuestion(text)}
                        className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-start text-xs font-medium text-indigo-200 transition hover:border-indigo-400/60 hover:bg-indigo-500/20"
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1.5 ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <span className="px-1 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                      {msg.role === 'user' ? t('assistant.you') : t('assistant.bot')}
                    </span>
                    <div
                      className={`max-w-[90%] rounded-2xl border px-3.5 py-2.5 ${
                        msg.role === 'user'
                          ? 'border-cyan-500/35 bg-cyan-500/15 text-cyan-50'
                          : 'border-slate-800 bg-slate-950/80 text-slate-200'
                      }`}
                    >
                      <SafeMessageText text={msg.content} />
                      {msg.role === 'assistant' && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              msg.usedTools
                                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : 'border border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                            }`}
                          >
                            {msg.usedTools ? (
                              <Wrench className="h-2.5 w-2.5" aria-hidden="true" />
                            ) : (
                              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                            )}
                            {msg.usedTools
                              ? t('assistant.toolsBadge')
                              : t('assistant.summaryBadge')}
                          </span>
                          {msg.toolsInvoked && msg.toolsInvoked.length > 0 && (
                            <span dir="ltr" className="font-mono text-[10px] text-slate-500">
                              {msg.toolsInvoked.join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {isSending && (
                <div className="flex items-center gap-2 px-1 text-xs text-indigo-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{t('assistant.thinking')}</span>
                </div>
              )}

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-slate-800 bg-slate-950/75 px-5 py-3.5"
            >
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={question}
                  maxLength={MAX_QUESTION_LENGTH}
                  disabled={!aiEnabled || isSending}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void submitQuestion(question);
                    }
                  }}
                  placeholder={t('assistant.placeholder')}
                  className="min-h-[44px] flex-1 resize-none rounded-2xl border border-slate-700/80 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500/70 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!aiEnabled || isSending || question.trim().length === 0}
                  aria-label={t('assistant.send')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500 text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-end text-[10px] text-slate-500">
                <span>{t('assistant.charsLeft', { count: charsLeft })}</span>
              </div>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
