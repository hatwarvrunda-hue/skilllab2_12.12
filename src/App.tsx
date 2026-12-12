import { useState } from 'react';
import { AnalyzingState } from './components/AnalyzingState';
import { IncidentSummaryHeader } from './components/IncidentSummaryHeader';
import { IncidentTimeline } from './components/IncidentTimeline';
import { LogExplorer } from './components/LogExplorer';
import { LogInputWorkspace } from './components/LogInputWorkspace';
import { RootCausePanel } from './components/RootCausePanel';
import { TopBar, type ActiveView } from './components/TopBar';
import type { SampleDataset } from './data/sampleLogs';
import type {
  AnalyzeResponsePayload,
  TimeWindowOption,
} from './shared/types';

function formatAnalysisMarkdown(data: AnalyzeResponsePayload): string {
  const { analysis, preprocessing, meta } = data;
  const lines: string[] = [
    `# Incident Analysis Report`,
    ``,
    `**Headline:** ${analysis.summary.headline}`,
    `**Affected Service:** ${analysis.summary.affectedService}`,
    `**Severity:** ${analysis.summary.severity}`,
    `**Analyzed At:** ${meta.analyzedAt}`,
    `**Log Compression:** ${preprocessing.totalRawLines} raw lines -> ${preprocessing.uniquePatternCount} unique patterns (${preprocessing.tokenReductionPercent}% reduced)`,
    ``,
    `## Incident Summary`,
    analysis.summary.whatHappened,
    ``,
    `**Impact:** ${analysis.summary.impact}`,
    ``,
    `## Confirmed Observations`,
    ...analysis.summary.confirmedObservations.map((o) => `- ${o}`),
    ``,
    `## Incident Timeline`,
    ...analysis.timeline.map(
      (evt) =>
        `- [${evt.timestamp}] (${evt.severity}) **${evt.title}**: ${evt.description}`,
    ),
    ``,
    `## Likely Root Causes (Ranked Hypotheses)`,
    ...analysis.rootCauses.map(
      (rc) =>
        `${rc.rank}. **${rc.title}** (${rc.confidence}% confidence)\n   ${rc.explanation}\n   Evidence: ${rc.supportingEvidence.join('; ')}`,
    ),
    ``,
    `## Suggested Next Steps`,
    ...analysis.nextSteps.map(
      (step) => `- [ ] [${step.priority}] **${step.title}**: ${step.details}`,
    ),
  ];

  return lines.join('\n');
}

export default function App() {
  const [rawLogs, setRawLogs] = useState('');
  const [service, setService] = useState('auto');
  const [timeWindow, setTimeWindow] = useState<TimeWindowOption>('1h');
  const [fileName, setFileName] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('ingest');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponsePayload | null>(null);
  const [completedStepIds, setCompletedStepIds] = useState<
    Record<string, boolean>
  >({});
  const [copied, setCopied] = useState(false);

  const handleLoadSample = (dataset: SampleDataset) => {
    setRawLogs(dataset.content);
    setService(dataset.service);
    setTimeWindow(dataset.timeWindow);
    setFileName(dataset.fileName);
    setError(null);
  };

  const handleFileLoaded = (content: string, name: string) => {
    setRawLogs(content);
    setFileName(name);
    setError(null);
  };

  const handleAnalyze = async () => {
    if (!rawLogs.trim() || isAnalyzing) return;

    setError(null);
    setIsAnalyzing(true);
    setActiveView('results');

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawLogs,
          service,
          timeWindow,
          fileName,
        }),
      });

      const payload = (await response.json()) as
        | AnalyzeResponsePayload
        | { error?: string };

      if (!response.ok) {
        const errorMsg =
          'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : `Analysis request failed with HTTP ${response.status}.`;
        throw new Error(errorMsg);
      }

      setResult(payload as AnalyzeResponsePayload);
      setCompletedStepIds({});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not complete incident analysis. Please retry.';
      setError(message);
      setActiveView('ingest');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCopyAnalysis = async () => {
    if (!result) return;
    try {
      const markdown = formatAnalysisMarkdown(result);
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Unable to access clipboard in this browser context.');
    }
  };

  const handleDownloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeService = result.analysis.summary.affectedService
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 40);
    link.href = url;
    link.download = `incident-report-${safeService || 'analysis'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    setResult(null);
    setCompletedStepIds({});
    setError(null);
    setActiveView('ingest');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleStep = (stepId: string) => {
    setCompletedStepIds((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const handleScrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeView={activeView}
        hasResults={Boolean(result)}
        isAnalyzing={isAnalyzing}
        canAnalyze={rawLogs.trim().length > 0}
        onNavigateView={(view) => {
          if (view === 'results' && !result) return;
          setActiveView(view);
        }}
        onScrollToSection={handleScrollToSection}
        onPrimaryAction={() => {
          if (activeView === 'results') {
            setActiveView('ingest');
          } else {
            void handleAnalyze();
          }
        }}
      />

      <main className="flex-1">
        {isAnalyzing ? (
          <AnalyzingState />
        ) : activeView === 'results' && result ? (
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
            <IncidentSummaryHeader
              data={result}
              onCopyAnalysis={() => void handleCopyAnalysis()}
              copied={copied}
              onDownloadJson={handleDownloadJson}
              onReset={handleReset}
            />

            {/* Two-Column Core Results Interface */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Incident Timeline */}
              <div className="lg:col-span-5">
                <IncidentTimeline events={result.analysis.timeline} />
              </div>

              {/* Right Column: Ranked Root Causes & Suggested Next Steps */}
              <div className="lg:col-span-7">
                <RootCausePanel
                  rootCauses={result.analysis.rootCauses}
                  nextSteps={result.analysis.nextSteps}
                  completedStepIds={completedStepIds}
                  onToggleStep={handleToggleStep}
                />
              </div>
            </div>

            {/* Preprocessed Log Explorer & Stack Traces */}
            <LogExplorer preprocessing={result.preprocessing} />
          </div>
        ) : (
          <LogInputWorkspace
            rawLogs={rawLogs}
            service={service}
            timeWindow={timeWindow}
            fileName={fileName}
            error={error}
            isAnalyzing={isAnalyzing}
            onRawLogsChange={setRawLogs}
            onServiceChange={setService}
            onTimeWindowChange={setTimeWindow}
            onFileLoaded={handleFileLoaded}
            onClearFile={() => setFileName(null)}
            onLoadSample={handleLoadSample}
            onAnalyze={() => void handleAnalyze()}
            onDismissError={() => setError(null)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Incident Log Analyzer · On-Call Root-Cause Workspace</span>
          <span>Log preprocessing runs server-side prior to AI synthesis</span>
        </div>
      </footer>
    </div>
  );
}
