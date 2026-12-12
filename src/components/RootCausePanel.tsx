import { Check, CheckSquare, Square } from 'lucide-react';
import type {
  NextStepRecommendation,
  RootCauseHypothesis,
} from '../shared/types';

interface RootCausePanelProps {
  rootCauses: RootCauseHypothesis[];
  nextSteps: NextStepRecommendation[];
  completedStepIds: Record<string, boolean>;
  onToggleStep: (stepId: string) => void;
}

const CLASSIFICATION_LABEL: Record<RootCauseHypothesis['classification'], string> = {
  PRIMARY_HYPOTHESIS: 'Primary hypothesis',
  CONTRIBUTING_FACTOR: 'Contributing factor',
  ALTERNATIVE_HYPOTHESIS: 'Alternative hypothesis',
};

const PRIORITY_STYLE: Record<NextStepRecommendation['priority'], string> = {
  IMMEDIATE: 'text-red-700 font-semibold',
  HIGH: 'text-amber-700 font-semibold',
  MEDIUM: 'text-slate-600 font-medium',
};

function getConfidenceBarColor(confidence: number, isPrimary: boolean): string {
  if (confidence >= 70) return isPrimary ? 'bg-blue-600' : 'bg-blue-500';
  if (confidence >= 45) return 'bg-amber-500';
  return 'bg-slate-400';
}

export function RootCausePanel({
  rootCauses,
  nextSteps,
  completedStepIds,
  onToggleStep,
}: RootCausePanelProps) {
  const completedCount = nextSteps.filter((s) => completedStepIds[s.id]).length;

  return (
    <div className="space-y-6">
      {/* Ranked Root Causes Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Likely Root Causes
            </h2>
            <p className="text-xs text-slate-500">
              Ranked diagnostic hypotheses — verify against runtime metrics before confirming
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Top {rootCauses.length} ranked
          </span>
        </div>

        <div className="p-5 space-y-4">
          {rootCauses.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              No root cause hypotheses could be generated from the provided logs.
            </p>
          ) : (
            rootCauses.map((cause) => {
              const isPrimary = cause.rank === 1;
              const barColor = getConfidenceBarColor(cause.confidence, isPrimary);

              return (
                <article
                  key={`${cause.rank}-${cause.title}`}
                  className={`p-5 rounded-xl border transition-colors ${
                    isPrimary
                      ? 'bg-blue-50/40 border-blue-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  {/* Header Row: Rank, Title & Confidence */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            isPrimary ? 'text-blue-700' : 'text-slate-500'
                          }`}
                        >
                          #{cause.rank}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={
                            isPrimary
                              ? 'font-semibold text-blue-700'
                              : 'font-medium text-slate-500'
                          }
                        >
                          {CLASSIFICATION_LABEL[cause.classification]}
                        </span>
                        {isPrimary && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-medium text-slate-600">
                              Most likely
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {cause.title}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-xl font-bold tabular-nums leading-none ${
                          isPrimary ? 'text-blue-700' : 'text-slate-800'
                        }`}
                      >
                        {cause.confidence}%
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        confidence
                      </p>
                    </div>
                  </div>

                  {/* Confidence Bar Visualization */}
                  <div
                    className="mt-3 h-1.5 w-full bg-slate-200/80 rounded-full overflow-hidden"
                    role="progressbar"
                    aria-valuenow={cause.confidence}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${cause.title} confidence ${cause.confidence}%`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${cause.confidence}%` }}
                    />
                  </div>

                  {/* Explanation */}
                  <p className="mt-3.5 text-sm text-slate-700 leading-relaxed">
                    {cause.explanation}
                  </p>

                  {/* Supporting Evidence */}
                  {cause.supportingEvidence.length > 0 && (
                    <div className="mt-4 pt-3.5 border-t border-slate-200/70 space-y-2">
                      <p className="text-xs font-semibold text-slate-600">
                        Supporting log evidence
                      </p>
                      <ul className="space-y-1.5">
                        {cause.supportingEvidence.map((ev, idx) => (
                          <li
                            key={idx}
                            className="font-mono text-xs text-slate-700 bg-slate-50 border border-slate-200/70 rounded-md px-2.5 py-1.5 break-words"
                          >
                            {ev}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Verification Hint */}
                  {cause.verificationHint && (
                    <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">
                        How to verify:{' '}
                      </span>
                      {cause.verificationHint}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* Suggested Next Steps Interactive Checklist */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Suggested Next Steps
            </h2>
            <p className="text-xs text-slate-500">
              Actionable debugging checklist derived from the incident logs
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600 shrink-0">
            {completedCount === nextSteps.length && nextSteps.length > 0 && (
              <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            )}
            <span>
              {completedCount} / {nextSteps.length} completed
            </span>
          </div>
        </div>

        <ul className="divide-y divide-slate-100">
          {nextSteps.map((step) => {
            const isChecked = Boolean(completedStepIds[step.id]);
            return (
              <li key={step.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  onClick={() => onToggleStep(step.id)}
                  className={`w-full text-left px-5 py-4 flex items-start gap-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer ${
                    isChecked ? 'bg-emerald-50/40' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {isChecked ? (
                      <CheckSquare
                        className="w-4 h-4 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="w-4 h-4 text-slate-400"
                        aria-hidden="true"
                      />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold transition-colors ${
                          isChecked
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {step.title}
                      </span>

                      <div className="flex items-center gap-2 text-xs shrink-0">
                        <span className={PRIORITY_STYLE[step.priority]}>
                          {step.priority.charAt(0) +
                            step.priority.slice(1).toLowerCase()}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">
                          {step.category.charAt(0) +
                            step.category.slice(1).toLowerCase()}
                        </span>
                      </div>
                    </div>

                    <p
                      className={`text-xs sm:text-sm leading-relaxed ${
                        isChecked ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {step.details}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
