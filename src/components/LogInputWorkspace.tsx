import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  FileCode2,
  FileUp,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  SAMPLE_DATASETS,
  SERVICE_OPTIONS,
  TIME_WINDOW_OPTIONS,
  type SampleDataset,
} from '../data/sampleLogs';
import type { TimeWindowOption } from '../shared/types';

interface LogInputWorkspaceProps {
  rawLogs: string;
  service: string;
  timeWindow: TimeWindowOption;
  fileName: string | null;
  error: string | null;
  isAnalyzing: boolean;
  onRawLogsChange: (value: string) => void;
  onServiceChange: (value: string) => void;
  onTimeWindowChange: (value: TimeWindowOption) => void;
  onFileLoaded: (content: string, name: string) => void;
  onClearFile: () => void;
  onLoadSample: (dataset: SampleDataset) => void;
  onAnalyze: () => void;
  onDismissError: () => void;
}

const ACCEPTED_EXTENSIONS = ['.log', '.txt', '.json'];

export function LogInputWorkspace({
  rawLogs,
  service,
  timeWindow,
  fileName,
  error,
  isAnalyzing,
  onRawLogsChange,
  onServiceChange,
  onTimeWindowChange,
  onFileLoaded,
  onClearFile,
  onLoadSample,
  onAnalyze,
  onDismissError,
}: LogInputWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const trimmed = rawLogs.trim();
    if (!trimmed) return { lines: 0, chars: 0, estTokens: 0 };
    const lines = rawLogs.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
    const chars = rawLogs.length;
    const estTokens = Math.ceil(chars / 4);
    return { lines, chars, estTokens };
  }, [rawLogs]);

  const handleFile = async (file: File) => {
    setUploadError(null);
    const lowerName = file.name.toLowerCase();
    const validExt = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      setUploadError(
        `Unsupported file format "${file.name}". Please upload a .log, .txt, or .json file.`,
      );
      return;
    }
    if (file.size > 2_500_000) {
      setUploadError(
        'File exceeds the 2.5 MB limit. Please upload a smaller log slice.',
      );
      return;
    }
    try {
      const content = await file.text();
      if (!content.trim()) {
        setUploadError('The uploaded file is empty.');
        return;
      }
      onFileLoaded(content, file.name);
    } catch {
      setUploadError('Could not read the selected file. Please try again.');
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-8">
      {/* Main Dashboard Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="max-w-2xl space-y-2.5">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Incident Log Analyzer
          </h1>
          <p className="text-base sm:text-lg font-medium text-slate-700">
            AI-powered incident investigation for on-call engineers
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            Paste raw server logs or upload a log archive. Our preprocessing engine parses timestamps, extracts stack traces, and deduplicates repetitive errors before sending a compressed summary to Gemini AI for timeline reconstruction and root-cause ranking.
          </p>
        </div>

        {/* Concise workflow steps legend (unboxed typography) */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 shrink-0">
          <span>
            <strong className="font-mono text-slate-700">01.</strong> Ingest &amp; parse
          </span>
          <span aria-hidden="true" className="text-slate-300">/</span>
          <span>
            <strong className="font-mono text-slate-700">02.</strong> Deduplicate &amp; compress
          </span>
          <span aria-hidden="true" className="text-slate-300">/</span>
          <span>
            <strong className="font-mono text-slate-700">03.</strong> Rank root causes
          </span>
        </div>
      </section>

      {/* Error alerts */}
      {(error || uploadError) && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 p-4 rounded-xl bg-red-50 border border-red-200 text-red-900"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="w-5 h-5 text-red-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-sm space-y-1">
              <p className="font-semibold text-red-800">
                {uploadError ? 'File upload error' : 'Analysis failed'}
              </p>
              <p className="text-red-700 leading-relaxed">
                {uploadError ?? error}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              onDismissError();
            }}
            aria-label="Dismiss error"
            className="p-1.5 text-red-600 hover:text-red-900 rounded-md hover:bg-red-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary Log Input Workspace Card (Single Elevation) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Controls Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Service selector */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="service-select"
                className="text-xs font-medium text-slate-600"
              >
                Service
              </label>
              <select
                id="service-select"
                value={service}
                onChange={(e) => onServiceChange(e.target.value)}
                className="h-10 px-3 pr-8 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
              >
                {SERVICE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Time window selector */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="window-select"
                className="text-xs font-medium text-slate-600"
              >
                Time window
              </label>
              <select
                id="window-select"
                value={timeWindow}
                onChange={(e) =>
                  onTimeWindowChange(e.target.value as TimeWindowOption)
                }
                className="h-10 px-3 pr-8 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
              >
                {TIME_WINDOW_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Upload & Sample actions */}
          <div className="flex flex-wrap items-center gap-2.5 lg:self-end">
            <input
              ref={fileInputRef}
              type="file"
              accept=".log,.txt,.json"
              onChange={handleFileInputChange}
              className="hidden"
              aria-label="Upload log file"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Upload Log File</span>
            </button>

            <button
              type="button"
              onClick={() => onLoadSample(SAMPLE_DATASETS[0])}
              className="inline-flex items-center gap-2 h-10 px-4 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Load Sample Logs</span>
            </button>

            {rawLogs.trim().length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onRawLogsChange('');
                  onClearFile();
                }}
                className="inline-flex items-center gap-1.5 h-10 px-3 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* File indicator bar when a file is loaded */}
        {fileName && (
          <div className="px-4 sm:px-5 py-2.5 bg-blue-50/60 border-b border-blue-100 flex items-center justify-between gap-4 text-xs text-slate-700">
            <div className="flex items-center gap-2 min-w-0">
              <FileCode2
                className="w-4 h-4 text-blue-600 shrink-0"
                aria-hidden="true"
              />
              <span className="font-mono font-medium text-slate-900 truncate">
                {fileName}
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-slate-600 whitespace-nowrap">
                Ready for preprocessing
              </span>
            </div>
            <button
              type="button"
              onClick={onClearFile}
              className="text-slate-500 hover:text-slate-800 font-medium whitespace-nowrap cursor-pointer"
            >
              Detach filename
            </button>
          </div>
        )}

        {/* Log Editor Area with Drag & Drop */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative transition-colors ${
            isDragging ? 'bg-blue-50/40' : 'bg-white'
          }`}
        >
          <label htmlFor="raw-logs-editor" className="sr-only">
            Raw application and server logs
          </label>
          <textarea
            id="raw-logs-editor"
            value={rawLogs}
            onChange={(e) => onRawLogsChange(e.target.value)}
            placeholder={`Paste raw application, container, or JSON logs here — or drag and drop a .log, .txt, or .json file...\n\nExample:\n2026-12-02 10:14:03 ERROR db timeout after 30s\n2026-12-02 10:14:08 WARN retry 3 of 5 payments-api`}
            spellCheck={false}
            rows={14}
            className="w-full p-4 sm:p-5 font-mono text-[13px] leading-6 text-slate-800 placeholder:text-slate-400 bg-transparent resize-y min-h-[300px] focus:outline-none"
          />

          {isDragging && (
            <div className="absolute inset-0 bg-blue-50/90 border-2 border-dashed border-blue-400 rounded-b-xl flex items-center justify-center pointer-events-none">
              <p className="text-sm font-semibold text-blue-800">
                Drop .log, .txt, or .json file to load into editor
              </p>
            </div>
          )}
        </div>

        {/* Editor Footer & Primary CTA */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
            <span>{stats.lines.toLocaleString()} non-empty lines</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>{stats.chars.toLocaleString()} chars</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>~{stats.estTokens.toLocaleString()} raw tokens</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-sans text-slate-500">
              Supports .log, .txt, .json
            </span>
          </div>

          <button
            type="button"
            disabled={stats.lines === 0 || isAnalyzing}
            onClick={onAnalyze}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>{isAnalyzing ? 'Analyzing Incident...' : 'Analyze Incident'}</span>
          </button>
        </div>
      </section>

      {/* Scenario Presets Strip (for testing different log formats & high-volume compression) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">
            Example Incident Scenarios
          </h2>
          <span className="text-xs text-slate-500">
            Select a dataset to populate the editor
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SAMPLE_DATASETS.map((dataset) => {
            const isLoaded = rawLogs.trim() === dataset.content.trim();
            return (
              <button
                key={dataset.id}
                type="button"
                onClick={() => onLoadSample(dataset)}
                className={`text-left p-4 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
                  isLoaded
                    ? 'bg-blue-50/50 border-blue-300'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-semibold text-slate-900">
                    {dataset.label}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed mb-2.5">
                  {dataset.description}
                </p>
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                  <span>{dataset.service}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dataset.fileName}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
