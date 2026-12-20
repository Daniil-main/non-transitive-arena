import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { verifyHmacSha256 } from '../lib/crypto.ts';
import type { PlayMoveResponse } from '../types/api.ts';

interface FairnessPanelProps {
  hmac: string | null;
  roundResult: PlayMoveResponse | null;
}

type VerifyState = 'idle' | 'verifying' | 'verified' | 'mismatch' | 'unavailable';

export function FairnessPanel({ hmac, roundResult }: FairnessPanelProps) {
  const { t } = useTranslation();
  const [verifyState, setVerifyState] = useState<VerifyState>('idle');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const displayedHmac = roundResult?.hmac ?? hmac ?? '';

  useEffect(() => {
    setVerifyState('idle');
    setCopiedField(null);
  }, [roundResult?.roundId, hmac]);

  const handleCopy = async (field: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API may be unavailable on non-secure contexts
    }
  };

  const handleVerify = async () => {
    if (!roundResult) return;
    setVerifyState('verifying');
    try {
      const outcome = await verifyHmacSha256(
        roundResult.secretKey,
        roundResult.message,
        roundResult.hmac,
      );
      setVerifyState(outcome.status);
    } catch {
      setVerifyState('unavailable');
    }
  };

  const statusBadge = () => {
    if (verifyState === 'verified') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t('fairness.statusVerified')}
        </span>
      );
    }
    if (verifyState === 'mismatch') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-300">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          {t('fairness.statusMismatch')}
        </span>
      );
    }
    if (roundResult) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-0.5 text-xs font-medium text-cyan-200">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          {t('fairness.statusRevealed')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-200">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        {t('fairness.statusLocked')}
      </span>
    );
  };

  return (
    <section className="rounded-3xl border border-slate-800/85 bg-slate-900/65 p-5 shadow-xl shadow-black/30 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-cyan-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-100">{t('fairness.title')}</h2>
        </div>
        {statusBadge()}
      </div>

      <p className="mt-2 inline-flex rounded-lg border border-slate-800 bg-slate-950/65 px-2.5 py-1 font-mono text-[11px] text-slate-400">
        {t('fairness.encodingBadge')}
      </p>

      <div className="mt-4 space-y-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">{t('fairness.hmacLabel')}</span>
            {displayedHmac && (
              <button
                type="button"
                onClick={() => void handleCopy('hmac', displayedHmac)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/10"
              >
                {copiedField === 'hmac' ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('fairness.copied')}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('fairness.copy')}
                  </>
                )}
              </button>
            )}
          </div>
          <code
            dir="ltr"
            className="block break-all text-start font-mono text-xs leading-relaxed text-cyan-200/95"
          >
            {displayedHmac || '—'}
          </code>
        </div>

        {roundResult && (
          <>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400">
                  {t('fairness.secretKeyLabel')}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy('key', roundResult.secretKey)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/10"
                >
                  {copiedField === 'key' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('fairness.copied')}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('fairness.copy')}
                    </>
                  )}
                </button>
              </div>
              <code
                dir="ltr"
                className="block break-all text-start font-mono text-xs leading-relaxed text-emerald-300"
              >
                {roundResult.secretKey}
              </code>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400">
                  {t('fairness.messageLabel')}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy('msg', roundResult.message)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
                >
                  {copiedField === 'msg' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('fairness.copied')}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('fairness.copy')}
                    </>
                  )}
                </button>
              </div>
              <code dir="auto" className="block break-all font-mono text-xs text-slate-100">
                {roundResult.message}
              </code>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void handleVerify()}
                disabled={verifyState === 'verifying'}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-500/20 px-4 py-2 text-sm font-semibold text-cyan-200 ring-1 ring-cyan-500/40 transition hover:bg-cyan-500/30 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {verifyState === 'verifying'
                  ? t('fairness.verifying')
                  : t('fairness.verifyButton')}
              </button>
            </div>

            {verifyState === 'verified' && (
              <div className="flex items-start gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>{t('fairness.verifiedOk')}</span>
              </div>
            )}

            {verifyState === 'mismatch' && (
              <div className="flex items-start gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{t('fairness.verifiedFail')}</span>
              </div>
            )}

            {verifyState === 'unavailable' && (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>{t('fairness.cryptoUnavailable')}</span>
              </div>
            )}
          </>
        )}
      </div>

      <div className="mt-4 border-t border-slate-800/80 pt-3">
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-200"
        >
          {showGuide ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              {t('fairness.hideGuide')}
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              {t('fairness.showGuide')}
            </>
          )}
        </button>

        {showGuide && (
          <div className="mt-3 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3.5 text-xs leading-relaxed text-slate-300">
            <p>{t('fairness.guideIntro')}</p>
            <ol className="mt-2 list-decimal space-y-1 ps-4 text-slate-400">
              <li>{t('fairness.guideStep1')}</li>
              <li>{t('fairness.guideStep2')}</li>
              <li>{t('fairness.guideStep3')}</li>
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
