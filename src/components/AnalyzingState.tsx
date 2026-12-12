import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

const STAGES = [
  'Parsing timestamps, severity levels, and multi-line stack traces',
  'Grouping repeated error patterns and compressing token payload',
  'Running Gemini AI root-cause analysis and timeline reconstruction',
];

export function AnalyzingState() {
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setActiveStage(1), 650);
    const t2 = setTimeout(() => setActiveStage(2), 1400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-5">
          <Loader2
            className="w-5 h-5 text-blue-600 animate-spin shrink-0"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Investigating Incident Logs
            </h2>
            <p className="text-sm text-slate-600">
              Compressing raw log volume before invoking Gemini AI analysis.
            </p>
          </div>
        </div>

        <ol className="space-y-3 border-t border-slate-100 pt-5">
          {STAGES.map((label, idx) => {
            const isComplete = idx < activeStage;
            const isCurrent = idx === activeStage;
            return (
              <li
                key={label}
                className="flex items-center gap-3 text-sm"
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-mono shrink-0 ${
                    isComplete
                      ? 'bg-emerald-100 text-emerald-700'
                      : isCurrent
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {isComplete ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span
                  className={
                    isComplete
                      ? 'text-slate-500'
                      : isCurrent
                        ? 'font-medium text-slate-900'
                        : 'text-slate-400'
                  }
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Structural Skeleton matching two-column Results Dashboard */}
      <div
        aria-hidden="true"
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 opacity-60"
      >
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex gap-4">
              <div className="h-4 w-16 bg-slate-200 rounded animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 bg-slate-200 rounded animate-pulse" />
                <div className="h-3 w-full bg-slate-100 rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="p-4 border border-slate-100 rounded-lg space-y-2.5"
              >
                <div className="h-4 w-2/3 bg-slate-200 rounded animate-pulse" />
                <div className="h-2 w-full bg-slate-100 rounded animate-pulse" />
                <div className="h-3 w-5/6 bg-slate-100 rounded animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
