import { Activity, Plus, Play } from 'lucide-react';

export type ActiveView = 'ingest' | 'results';

interface TopBarProps {
  activeView: ActiveView;
  hasResults: boolean;
  isAnalyzing: boolean;
  canAnalyze: boolean;
  onNavigateView: (view: ActiveView) => void;
  onScrollToSection: (sectionId: string) => void;
  onPrimaryAction: () => void;
}

export function TopBar({
  activeView,
  hasResults,
  isAnalyzing,
  canAnalyze,
  onNavigateView,
  onScrollToSection,
  onPrimaryAction,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigateView('ingest')}
          className="flex items-center gap-2.5 text-slate-900 hover:text-blue-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-7 h-7 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            Incident Log Analyzer
          </span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onNavigateView('ingest')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeView === 'ingest'
                ? 'text-slate-900 border-blue-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Log Input
          </button>

          <button
            type="button"
            disabled={!hasResults}
            onClick={() => onNavigateView('results')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              !hasResults
                ? 'text-slate-300 border-transparent cursor-not-allowed'
                : activeView === 'results'
                  ? 'text-slate-900 border-blue-600 cursor-pointer'
                  : 'border-transparent hover:text-slate-900 cursor-pointer'
            }`}
          >
            Incident Report
          </button>

          <button
            type="button"
            disabled={!hasResults}
            onClick={() => {
              onNavigateView('results');
              setTimeout(() => onScrollToSection('timeline-section'), 50);
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 border-transparent ${
              !hasResults
                ? 'text-slate-300 cursor-not-allowed'
                : 'hover:text-slate-900 cursor-pointer'
            }`}
          >
            Timeline
          </button>

          <button
            type="button"
            disabled={!hasResults}
            onClick={() => {
              onNavigateView('results');
              setTimeout(() => onScrollToSection('log-explorer-section'), 50);
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 border-transparent ${
              !hasResults
                ? 'text-slate-300 cursor-not-allowed'
                : 'hover:text-slate-900 cursor-pointer'
            }`}
          >
            Log Explorer
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {activeView === 'results' ? (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Investigation</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!canAnalyze || isAnalyzing}
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>{isAnalyzing ? 'Analyzing...' : 'Analyze Incident'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
