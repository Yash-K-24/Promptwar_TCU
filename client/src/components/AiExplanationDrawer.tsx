import { useEffect } from 'react';
import { Bot, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import type { AiExplanationResult } from '../types/api';

interface AiExplanationDrawerProps {
  isOpen: boolean;
  isLoading: boolean;
  error: string | null;
  result: AiExplanationResult | null;
  onClose: () => void;
}

export function AiExplanationDrawer({
  isOpen,
  isLoading,
  error,
  result,
  onClose,
}: AiExplanationDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-dialog-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-teal-50 p-2 text-teal-800">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="ai-dialog-title" className="text-lg font-bold text-slate-900">
                Decision Intelligence Explanation
              </h2>
              <p className="text-xs text-slate-600">
                Advisory explanation grounded strictly in deterministic engine facts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation dialog"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {isLoading ? (
            <p className="py-8 text-center text-sm font-medium text-slate-600" role="status">
              Generating explanation from verified supply-chain facts...
            </p>
          ) : error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
            >
              {error}
            </div>
          ) : result ? (
            <>
              <div
                className={`flex items-start gap-2 rounded-lg border p-3 text-xs font-medium ${
                  result.status === 'generated'
                    ? 'border-teal-200 bg-teal-50 text-teal-900'
                    : 'border-amber-200 bg-amber-50 text-amber-950'
                }`}
              >
                {result.status === 'generated' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <p>{result.notice}</p>
                  <p className="mt-0.5 text-[11px] opacity-80">Engine / Model: {result.model}</p>
                </div>
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900">{result.headline}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">{result.explanation}</p>
              </div>

              {result.keyFactors.length > 0 ? (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Supporting Evidence
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                    {result.keyFactors.map((factor, idx) => (
                      <li key={idx}>{factor}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Recommended Action
                </h4>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {result.recommendedNextStep}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Verified Deterministic Inputs
                </h4>
                <dl className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
                  {Object.entries(result.verifiedFacts).map(([k, v]) => (
                    <div key={k} className="overflow-hidden">
                      <dt className="truncate font-medium text-slate-500">{k}</dt>
                      <dd className="truncate font-semibold text-slate-900">
                        {v === null ? 'N/A' : String(v)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
