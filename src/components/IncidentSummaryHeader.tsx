import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  RotateCcw,
} from 'lucide-react';
import type { AnalyzeResponsePayload, IncidentSummary } from '../shared/types';

interface IncidentSummaryHeaderProps {
  data: AnalyzeResponsePayload;
  onCopyAnalysis: () => void;
  copied: boolean;
  onDownloadJson: () => void;
  onReset: () => void;
}

function getSeverityMeta(severity: IncidentSummary['severity']) {
  switch (severity) {
    case 'CRITICAL':
      return {
        label: 'Critical Severity',
        textClass: 'text-red-700',
        dotClass: 'bg-red-600',
      };
    case 'HIGH':
      return {
        label: 'High Severity',
        textClass: 'text-red-700',
        dotClass: 'bg-red-500',
      };
    case 'MEDIUM':
      return {
        label: 'Medium Severity',
        textClass: 'text-amber-700',
        dotClass: 'bg-amber-500',
      };
    case 'LOW':
      return {
        label: 'Low Severity',
        textClass: 'text-blue-700',
        dotClass: 'bg-blue-600',
      };
    default:
      return {
        label: 'Indeterminate Severity',
        textClass: 'text-slate-600',
        dotClass: 'bg-slate-400',
      };
  }
}

export function IncidentSummaryHeader({
  data,
  onCopyAnalysis,
  copied,
  onDownloadJson,
  onReset,
}: IncidentSummaryHeaderProps) {
  const [showCompressedPayload, setShowCompressedPayload] = useState(false);
  const { analysis, preprocessing, meta } = data;
  const { summary } = analysis;
  const sevMeta = getSeverityMeta(summary.severity);

  const isLowConfidence =
    summary.confidenceStatus === 'LOW_CONFIDENCE' ||
    summary.confidenceStatus === 'INSUFFICIENT_EVIDENCE';

  return (
    <section className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${sevMeta.textClass}`}>
              <span
                className={`w-2 h-2 rounded-full ${sevMeta.dotClass}`}
                aria-hidden="true"
              />
              {sevMeta.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{summary.affectedService}</span>
            {preprocessing.timeSpan.start && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {preprocessing.timeSpan.start}
                  {preprocessing.timeSpan.end &&
                  preprocessing.timeSpan.end !== preprocessing.timeSpan.start
                    ? ` → ${preprocessing.timeSpan.end}`
                    : ''}
                </span>
              </>
            )}
            {meta.fileName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{meta.fileName}</span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {summary.headline}
          </h1>
        </div>

        {/* Report Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCopyAnalysis}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied Summary' : 'Copy AI Analysis'}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadJson}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Download JSON</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Analysis</span>
          </button>
        </div>
      </div>

      {/* Low Confidence / Insufficient Evidence Banner */}
      {isLowConfidence && (
        <div
          role="status"
          className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950"
        >
          <AlertTriangle
            className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-amber-900">
              Insufficient log evidence for high-confidence root cause determination
            </p>
            <p className="text-amber-800 leading-relaxed">
              {summary.uncertaintyNote ??
                'The analyzed logs do not contain decisive error signals. Treat the ranked hypotheses below as preliminary leads and gather surrounding service traces or metrics.'}
            </p>
          </div>
        </div>
      )}

      {/* Incident Summary Surface */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* What Happened & Impact */}
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500">
                Incident Summary
              </h2>
              <p className="text-sm sm:text-[15px] text-slate-800 leading-relaxed">
                {summary.whatHappened}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">
                  Operational Impact
                </p>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {summary.impact}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">
                  Affected Service &amp; Window
                </p>
                <p className="text-sm text-slate-800 font-mono">
                  {summary.affectedService}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {preprocessing.timeSpan.durationLabel} · format:{' '}
                  {preprocessing.inputFormat.toUpperCase()}
                </p>
              </div>
            </div>
          </div>

          {/* Confirmed Log Observations (distinct from Hypotheses) */}
          <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-6 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500">
                Confirmed Observations from Logs
              </h2>
              <span className="text-xs text-slate-400">Verified facts</span>
            </div>
            {summary.confirmedObservations.length > 0 ? (
              <ul className="space-y-2 text-sm text-slate-700">
                {summary.confirmedObservations.map((obs, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 leading-snug">
                    <span
                      className="font-mono text-xs text-blue-600 font-semibold mt-0.5 shrink-0 tabular-nums"
                      aria-hidden="true"
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{obs}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">
                See grouped patterns below for observed log records.
              </p>
            )}
          </div>
        </div>

        {/* Log Compression Pipeline Metrics Strip (flat hairline dividers) */}
        <div className="border-t border-slate-200 bg-slate-50/70">
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Raw Log Lines</p>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                {preprocessing.totalRawLines.toLocaleString()}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Errors &amp; Warnings</p>
              <p className="font-mono text-lg font-semibold text-red-700 tabular-nums mt-0.5">
                {preprocessing.totalErrorsAndWarnings.toLocaleString()}
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  ({preprocessing.severityCounts.CRITICAL + preprocessing.severityCounts.ERROR}E /{' '}
                  {preprocessing.severityCounts.WARN}W)
                </span>
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Unique Patterns</p>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                {preprocessing.uniquePatternCount.toLocaleString()}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Duplicates Grouped</p>
              <p className="font-mono text-lg font-semibold text-blue-700 tabular-nums mt-0.5">
                {preprocessing.duplicateLinesRemoved.toLocaleString()}
              </p>
            </div>
            <div className="px-5 py-3.5 col-span-2 sm:col-span-1">
              <p className="text-xs text-slate-500">Log Compression</p>
              <p className="font-mono text-lg font-semibold text-emerald-700 tabular-nums mt-0.5">
                {preprocessing.tokenReductionPercent}%
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  reduced
                </span>
              </p>
            </div>
          </div>

          {/* Toggle to inspect exact compressed payload sent to Gemini */}
          <div className="px-5 py-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <button
              type="button"
              onClick={() => setShowCompressedPayload((prev) => !prev)}
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:text-blue-900 transition-colors cursor-pointer"
            >
              {showCompressedPayload ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {showCompressedPayload
                  ? 'Hide preprocessed payload sent to Gemini'
                  : 'Inspect preprocessed JSON payload sent to Gemini'}
              </span>
            </button>

            <div className="flex items-center gap-2 font-mono text-slate-500 tabular-nums">
              <span>{preprocessing.stackTraces.length} stack trace(s) extracted</span>
              {preprocessing.droppedByTimeWindow > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {preprocessing.droppedByTimeWindow} outside {preprocessing.timeWindowApplied} window
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{(meta.processingMs / 1000).toFixed(2)}s total</span>
            </div>
          </div>

          {showCompressedPayload && (
            <div className="border-t border-slate-200 bg-slate-900 text-slate-100 p-4 overflow-x-auto max-h-80">
              <pre className="font-mono text-xs leading-5">
                {preprocessing.compressedPayloadPreview}
              </pre>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
