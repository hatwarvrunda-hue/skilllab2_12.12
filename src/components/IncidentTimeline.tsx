import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { TimelineEvent, TimelineSeverity } from '../shared/types';

interface IncidentTimelineProps {
  events: TimelineEvent[];
}

type FilterOption = 'ALL' | TimelineSeverity;

const SEVERITY_STYLES: Record<
  TimelineSeverity,
  { dot: string; text: string; label: string }
> = {
  ERROR: {
    dot: 'bg-red-600 ring-red-100',
    text: 'text-red-700',
    label: 'Error',
  },
  WARN: {
    dot: 'bg-amber-500 ring-amber-100',
    text: 'text-amber-700',
    label: 'Warning',
  },
  INFO: {
    dot: 'bg-blue-600 ring-blue-100',
    text: 'text-blue-700',
    label: 'Info',
  },
  RECOVERY: {
    dot: 'bg-emerald-600 ring-emerald-100',
    text: 'text-emerald-700',
    label: 'Recovery',
  },
};

export function IncidentTimeline({ events }: IncidentTimelineProps) {
  const [sectionCollapsed, setSectionCollapsed] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<FilterOption>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    // Expand first error event by default so evidence is immediately visible
    const firstErr = events.find((e) => e.severity === 'ERROR') ?? events[0];
    return firstErr ? { [firstErr.id]: true } : {};
  });

  const filteredEvents = useMemo(() => {
    if (severityFilter === 'ALL') return events;
    return events.filter((e) => e.severity === severityFilter);
  }, [events, severityFilter]);

  const counts = useMemo(() => {
    const map: Record<FilterOption, number> = {
      ALL: events.length,
      ERROR: 0,
      WARN: 0,
      INFO: 0,
      RECOVERY: 0,
    };
    for (const e of events) {
      map[e.severity] += 1;
    }
    return map;
  }, [events]);

  const toggleEvent = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allExpanded =
    filteredEvents.length > 0 &&
    filteredEvents.every((e) => Boolean(expandedIds[e.id]));

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const e of filteredEvents) {
        next[e.id] = true;
      }
      setExpandedIds(next);
    }
  };

  return (
    <section
      id="timeline-section"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSectionCollapsed((prev) => !prev)}
          className="flex items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded cursor-pointer"
        >
          {sectionCollapsed ? (
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Incident Timeline
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {events.length} chronological milestone{events.length === 1 ? '' : 's'}
            </p>
          </div>
        </button>

        {!sectionCollapsed && filteredEvents.length > 0 && (
          <button
            type="button"
            onClick={toggleAll}
            className="text-xs font-medium text-blue-700 hover:text-blue-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {allExpanded ? 'Collapse details' : 'Expand details'}
          </button>
        )}
      </div>

      {!sectionCollapsed && (
        <>
          {/* Severity Filter Segmented Control */}
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50 overflow-x-auto">
            <div
              role="group"
              aria-label="Filter timeline by severity"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'ERROR', label: 'Error' },
                  { id: 'WARN', label: 'Warn' },
                  { id: 'INFO', label: 'Info' },
                  { id: 'RECOVERY', label: 'Recovery' },
                ] as const
              ).map((tab) => {
                const isActive = severityFilter === tab.id;
                const count = counts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSeverityFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vertical Timeline */}
          <div className="p-5">
            {filteredEvents.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No timeline events match the selected severity filter.
              </p>
            ) : (
              <ol className="relative space-y-0">
                {filteredEvents.map((event, idx) => {
                  const style = SEVERITY_STYLES[event.severity];
                  const isExpanded = Boolean(expandedIds[event.id]);
                  const isLast = idx === filteredEvents.length - 1;

                  return (
                    <li key={event.id} className="relative pl-6 pb-6 last:pb-0">
                      {/* Vertical connector rail */}
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[5px] top-3 bottom-0 w-px bg-slate-200"
                        />
                      )}

                      {/* Severity indicator node */}
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1.5 w-[11px] h-[11px] rounded-full ring-4 ${style.dot}`}
                      />

                      <div className="space-y-1.5">
                        {/* Clickable event row */}
                        <button
                          type="button"
                          onClick={() => toggleEvent(event.id)}
                          aria-expanded={isExpanded}
                          className="w-full text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-mono tabular-nums">
                              <span className="font-semibold text-slate-900">
                                {event.timestamp}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className={`font-sans font-semibold ${style.text}`}>
                                {style.label}
                              </span>
                              {event.occurrenceCount > 1 && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300">
                                    ·
                                  </span>
                                  <span className="text-slate-500">
                                    {event.occurrenceCount}x
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="text-slate-400 group-hover:text-slate-700 transition-colors">
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </span>
                          </div>

                          <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors mt-1">
                            {event.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-0.5">
                            {event.description}
                          </p>
                        </button>

                        {/* Expandable Evidence Details */}
                        {isExpanded && (
                          <div className="pt-2 space-y-2">
                            {event.service && (
                              <p className="text-xs text-slate-500">
                                Component:{' '}
                                <span className="font-mono text-slate-700">
                                  {event.service}
                                </span>
                              </p>
                            )}
                            {event.rawEvidence && (
                              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 overflow-x-auto">
                                <p className="text-[11px] font-medium text-slate-500 mb-1">
                                  Supporting log evidence
                                </p>
                                <pre className="font-mono text-xs text-slate-800 whitespace-pre-wrap break-words leading-5">
                                  {event.rawEvidence}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </>
      )}
    </section>
  );
}
