import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Search,
  X,
} from 'lucide-react';
import type {
  PreprocessingSummary,
  SeverityLevel,
} from '../shared/types';

interface LogExplorerProps {
  preprocessing: PreprocessingSummary;
}

type ExplorerTab = 'patterns' | 'logs' | 'stacks';
type SeverityFilter = 'ALL' | SeverityLevel;

const SEVERITY_TEXT_CLASS: Record<SeverityLevel, string> = {
  CRITICAL: 'text-red-800 font-bold',
  ERROR: 'text-red-700 font-semibold',
  WARN: 'text-amber-700 font-semibold',
  INFO: 'text-blue-700 font-medium',
  DEBUG: 'text-slate-500 font-medium',
};

export function LogExplorer({ preprocessing }: LogExplorerProps) {
  const [activeTab, setActiveTab] = useState<ExplorerTab>('patterns');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedStacks, setExpandedStacks] = useState<Record<string, boolean>>(
    () => {
      const first = preprocessing.stackTraces[0];
      return first ? { [first.id]: true } : {};
    },
  );
  const [copiedStackId, setCopiedStackId] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPatterns = useMemo(() => {
    return preprocessing.topPatterns.filter((pat) => {
      if (severityFilter !== 'ALL' && pat.severity !== severityFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        pat.signature.toLowerCase().includes(normalizedQuery) ||
        pat.sampleMessage.toLowerCase().includes(normalizedQuery) ||
        pat.services.some((s) => s.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [preprocessing.topPatterns, severityFilter, normalizedQuery]);

  const filteredEntries = useMemo(() => {
    return preprocessing.entries.filter((entry) => {
      if (severityFilter !== 'ALL' && entry.severity !== severityFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        entry.message.toLowerCase().includes(normalizedQuery) ||
        entry.rawLine.toLowerCase().includes(normalizedQuery) ||
        (entry.service?.toLowerCase().includes(normalizedQuery) ?? false)
      );
    });
  }, [preprocessing.entries, severityFilter, normalizedQuery]);

  const filteredStacks = useMemo(() => {
    if (!normalizedQuery) return preprocessing.stackTraces;
    return preprocessing.stackTraces.filter(
      (st) =>
        st.exceptionType.toLowerCase().includes(normalizedQuery) ||
        st.message.toLowerCase().includes(normalizedQuery) ||
        st.rawTrace.toLowerCase().includes(normalizedQuery),
    );
  }, [preprocessing.stackTraces, normalizedQuery]);

  const toggleStack = (id: string) => {
    setExpandedStacks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyStack = async (id: string, rawTrace: string) => {
    try {
      await navigator.clipboard.writeText(rawTrace);
      setCopiedStackId(id);
      setTimeout(() => setCopiedStackId(null), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <section
      id="log-explorer-section"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header & Tabs */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Preprocessed Log Explorer
            </h2>
            <p className="text-xs text-slate-500">
              Search log messages, filter by severity, and inspect grouped patterns and stack traces
            </p>
          </div>
        </div>

        {/* View Mode Segmented Control */}
        <div
          role="tablist"
          aria-label="Log explorer views"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'patterns'}
            onClick={() => setActiveTab('patterns')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
              activeTab === 'patterns'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Grouped Patterns ({preprocessing.topPatterns.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'logs'}
            onClick={() => setActiveTab('logs')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Log Lines ({preprocessing.entries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stacks'}
            onClick={() => setActiveTab('stacks')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
              activeTab === 'stacks'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Stack Traces ({preprocessing.stackTraces.length})
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search log messages, patterns, or stack traces..."
            aria-label="Search log messages"
            className="w-full h-9 pl-9 pr-8 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Severity Filter Buttons (for patterns & logs tabs) */}
        {activeTab !== 'stacks' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              ['ALL', 'CRITICAL', 'ERROR', 'WARN', 'INFO', 'DEBUG'] as const
            ).map((sev) => {
              const isActive = severityFilter === sev;
              const count =
                sev === 'ALL'
                  ? preprocessing.filteredEntryCount
                  : preprocessing.severityCounts[sev];
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sev === 'ALL' ? 'All' : sev} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Tab 1: Grouped Error Patterns Table */}
      {activeTab === 'patterns' && (
        <div className="overflow-x-auto">
          {filteredPatterns.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              No grouped patterns match your current search and severity filter.
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-5 w-24">Severity</th>
                  <th className="py-2.5 px-4 text-right w-20">Count</th>
                  <th className="py-2.5 px-4">Grouped Pattern &amp; Sample</th>
                  <th className="py-2.5 px-5 text-right whitespace-nowrap">
                    First → Last Seen
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPatterns.map((pattern) => (
                  <tr
                    key={pattern.id}
                    className="hover:bg-slate-50/80 transition-colors align-top"
                  >
                    <td className="py-3 px-5 whitespace-nowrap">
                      <span
                        className={`font-mono text-xs ${SEVERITY_TEXT_CLASS[pattern.severity]}`}
                      >
                        {pattern.severity}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {pattern.count}x
                    </td>
                    <td className="py-3 px-4 space-y-1">
                      <p className="font-mono text-xs sm:text-[13px] text-slate-900 break-words">
                        {pattern.signature}
                      </p>
                      {pattern.sampleMessage !== pattern.signature && (
                        <p className="font-mono text-xs text-slate-500 break-words">
                          Sample: {pattern.sampleMessage}
                        </p>
                      )}
                      {pattern.stackTraceIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('stacks');
                            setExpandedStacks((prev) => ({
                              ...prev,
                              [pattern.stackTraceIds[0]]: true,
                            }));
                          }}
                          className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                        >
                          View linked stack trace ({pattern.stackTraceIds.length})
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {pattern.firstSeen ? (
                        <>
                          <span>{pattern.firstSeen}</span>
                          {pattern.lastSeen &&
                            pattern.lastSeen !== pattern.firstSeen && (
                              <span className="block text-slate-400">
                                → {pattern.lastSeen}
                              </span>
                            )}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 2: Searchable Filtered Log Lines */}
      {activeTab === 'logs' && (
        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          {filteredEntries.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              No log lines match your current search and severity filter.
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 text-right w-14">#</th>
                  <th className="py-2.5 px-3 w-44">Timestamp</th>
                  <th className="py-2.5 px-3 w-24">Level</th>
                  <th className="py-2.5 px-4">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-xs">
                {filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50 transition-colors align-top"
                  >
                    <td className="py-2 px-4 text-right text-slate-400 tabular-nums select-none">
                      {entry.lineNumber}
                    </td>
                    <td className="py-2 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                      {entry.timestamp ?? '—'}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className={SEVERITY_TEXT_CLASS[entry.severity]}>
                        {entry.severity}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-slate-800 break-words">
                      {entry.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {preprocessing.entriesTruncated && (
            <p className="px-5 py-2.5 text-xs text-slate-500 bg-slate-50 border-t border-slate-200">
              Showing first {preprocessing.entries.length.toLocaleString()} parsed lines in the interactive table. All{' '}
              {preprocessing.filteredEntryCount.toLocaleString()} lines were included in pattern grouping.
            </p>
          )}
        </div>
      )}

      {/* Tab 3: Expandable Extracted Stack Traces */}
      {activeTab === 'stacks' && (
        <div className="p-5 space-y-3">
          {filteredStacks.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              {preprocessing.stackTraces.length === 0
                ? 'No multi-line stack traces were detected in these logs.'
                : 'No stack traces match your search query.'}
            </p>
          ) : (
            filteredStacks.map((st) => {
              const isOpen = Boolean(expandedStacks[st.id]);
              return (
                <div
                  key={st.id}
                  className="border border-slate-200 rounded-lg overflow-hidden"
                >
                  <div className="px-4 py-3 bg-slate-50/70 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleStack(st.id)}
                      aria-expanded={isOpen}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-red-700">
                            {st.exceptionType}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {st.count} occurrence{st.count === 1 ? '' : 's'}
                          </span>
                          {st.firstSeen && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="font-mono text-slate-500 tabular-nums">
                                {st.firstSeen}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-sm font-medium text-slate-900 mt-0.5 break-words">
                          {st.message}
                        </p>
                        {st.topFrame && (
                          <p className="font-mono text-xs text-slate-500 mt-0.5 truncate">
                            {st.topFrame}
                          </p>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyStack(st.id, st.rawTrace)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedStackId === st.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedStackId === st.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  {isOpen && (
                    <div className="p-4 bg-slate-900 text-slate-100 border-t border-slate-200 overflow-x-auto">
                      <pre className="font-mono text-xs leading-6 whitespace-pre">
                        {st.rawTrace}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
