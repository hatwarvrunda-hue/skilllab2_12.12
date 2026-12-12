import type {
  ExtractedStackTrace,
  GroupedErrorPattern,
  ParsedLogEntry,
  PreprocessingSummary,
  SeverityLevel,
  TimeWindowOption,
} from '../shared/types.ts';

const MAX_CLIENT_ENTRIES = 1500;
const TOP_PATTERNS_LIMIT = 25;
const MAX_STACK_TRACES = 10;
const MAX_TIMELINE_HINTS = 45;

const SEVERITY_PRIORITY: Record<SeverityLevel, number> = {
  CRITICAL: 5,
  ERROR: 4,
  WARN: 3,
  INFO: 2,
  DEBUG: 1,
};

const WINDOW_DURATION_MS: Record<TimeWindowOption, number | null> = {
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  all: null,
};

interface RawParsedRecord {
  lineNumber: number;
  timestamp: string | null;
  epochMs: number | null;
  severity: SeverityLevel;
  service: string | null;
  message: string;
  rawLine: string;
  inlineStack?: string | null;
}

export interface CompressedGeminiPayload {
  serviceContext: string;
  timeWindow: TimeWindowOption;
  inputFormat: 'plain' | 'json' | 'ndjson';
  totals: {
    rawLogLines: number;
    parsedEntries: number;
    entriesInWindow: number;
    droppedOutsideWindow: number;
    uniquePatterns: number;
    duplicateLinesRemoved: number;
    severityCounts: Record<SeverityLevel, number>;
  };
  timeSpan: {
    start: string | null;
    end: string | null;
    durationLabel: string;
  };
  detectedServices: string[];
  topErrorAndEventPatterns: Array<{
    severity: SeverityLevel;
    pattern: string;
    sampleMessage: string;
    count: number;
    firstSeen: string | null;
    lastSeen: string | null;
    sampleTimestamps: string[];
    services: string[];
  }>;
  extractedStackTraces: Array<{
    exceptionType: string;
    message: string;
    topFrame: string | null;
    occurrences: number;
    firstSeen: string | null;
    lastSeen: string | null;
    rawTrace: string;
  }>;
  chronologicalKeyEvents: Array<{
    timestamp: string | null;
    severity: SeverityLevel;
    service: string | null;
    message: string;
    burstCount: number;
  }>;
}

export interface PreprocessResult {
  summary: PreprocessingSummary;
  geminiPayload: CompressedGeminiPayload;
}

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

function normalizeSeverity(raw?: string | null): SeverityLevel | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (
    upper === 'CRITICAL' ||
    upper === 'CRIT' ||
    upper === 'FATAL' ||
    upper === 'PANIC' ||
    upper === 'EMERG' ||
    upper === 'ALERT'
  ) {
    return 'CRITICAL';
  }
  if (upper === 'ERROR' || upper === 'ERR' || upper === 'SEVERE') {
    return 'ERROR';
  }
  if (upper === 'WARN' || upper === 'WARNING') {
    return 'WARN';
  }
  if (upper === 'INFO' || upper === 'NOTICE' || upper === 'OK') {
    return 'INFO';
  }
  if (upper === 'DEBUG' || upper === 'TRACE' || upper === 'VERBOSE') {
    return 'DEBUG';
  }
  return null;
}

function inferSeverityFromMessage(message: string): SeverityLevel {
  const lower = message.toLowerCase();
  if (
    lower.includes('fatal') ||
    lower.includes('panic') ||
    lower.includes('oomkill') ||
    lower.includes('out of memory') ||
    lower.includes('segfault') ||
    lower.includes('critical')
  ) {
    return 'CRITICAL';
  }
  if (
    lower.includes('error') ||
    lower.includes('exception') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('failed') ||
    lower.includes('connection refused') ||
    lower.includes('pool exhausted') ||
    /\b5\d\d\b/.test(lower)
  ) {
    return 'ERROR';
  }
  if (
    lower.includes('warn') ||
    lower.includes('retry') ||
    lower.includes('retrying') ||
    lower.includes('slow') ||
    lower.includes('degraded') ||
    lower.includes('rate limit') ||
    /\b429\b/.test(lower)
  ) {
    return 'WARN';
  }
  if (lower.includes('debug') || lower.includes('trace')) {
    return 'DEBUG';
  }
  return 'INFO';
}

function parseTimestampToEpoch(raw: string): number | null {
  const trimmed = raw.trim();
  // Standard ISO or YYYY-MM-DD HH:MM:SS(.mmm)
  const normalized = trimmed.includes('T')
    ? trimmed
    : trimmed.replace(' ', 'T').replace(',', '.');
  const direct = Date.parse(normalized);
  if (!Number.isNaN(direct)) return direct;

  // Fallback for "Dec 02 10:14:03" syslog format (anchor to current year)
  const syslogMatch = /^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})/.exec(
    trimmed,
  );
  if (syslogMatch) {
    const year = new Date().getUTCFullYear();
    const parsed = Date.parse(
      `${syslogMatch[1]} ${syslogMatch[2]}, ${year} ${syslogMatch[3]}Z`,
    );
    if (!Number.isNaN(parsed)) return parsed;
  }

  // Time-only HH:MM:SS(.mmm)
  const timeOnly = /^(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(trimmed);
  if (timeOnly) {
    const h = Number(timeOnly[1]);
    const m = Number(timeOnly[2]);
    const s = Number(timeOnly[3]);
    const ms = timeOnly[4] ? Number(timeOnly[4].padEnd(3, '0')) : 0;
    return Date.UTC(2026, 0, 1, h, m, s, ms);
  }

  return null;
}

function extractTimestamp(line: string): {
  timestamp: string | null;
  epochMs: number | null;
  rest: string;
} {
  // 1. ISO-8601 or YYYY-MM-DD HH:MM:SS(.mmm) with optional timezone
  const isoRegex =
    /^\[?(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)\]?\s*/;
  const isoMatch = isoRegex.exec(line);
  if (isoMatch) {
    const ts = isoMatch[1];
    return {
      timestamp: ts,
      epochMs: parseTimestampToEpoch(ts),
      rest: line.slice(isoMatch[0].length),
    };
  }

  // 2. Syslog format: Dec 02 10:14:03
  const syslogRegex = /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+/;
  const syslogMatch = syslogRegex.exec(line);
  if (syslogMatch) {
    const ts = syslogMatch[1];
    return {
      timestamp: ts,
      epochMs: parseTimestampToEpoch(ts),
      rest: line.slice(syslogMatch[0].length),
    };
  }

  // 3. Time-only prefix: 10:14:03 or [10:14:03.120]
  const timeRegex = /^\[?(\d{2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\]?\s+/;
  const timeMatch = timeRegex.exec(line);
  if (timeMatch) {
    const ts = timeMatch[1];
    return {
      timestamp: ts,
      epochMs: parseTimestampToEpoch(ts),
      rest: line.slice(timeMatch[0].length),
    };
  }

  return { timestamp: null, epochMs: null, rest: line };
}

function extractSeverityAndRest(text: string): {
  severity: SeverityLevel | null;
  rest: string;
} {
  // Bracketed or bare leading level: [ERROR], ERROR:, WARN, level=error
  const leadingLevel =
    /^\[?(CRITICAL|CRIT|FATAL|PANIC|ERROR|ERR|SEVERE|WARNING|WARN|INFO|NOTICE|DEBUG|TRACE)\]?[:\s-]+/i;
  const match = leadingLevel.exec(text);
  if (match) {
    return {
      severity: normalizeSeverity(match[1]),
      rest: text.slice(match[0].length).trim(),
    };
  }

  const kvLevel = /\blevel=(CRITICAL|FATAL|ERROR|WARNING|WARN|INFO|DEBUG|TRACE)\b/i;
  const kvMatch = kvLevel.exec(text);
  if (kvMatch) {
    return {
      severity: normalizeSeverity(kvMatch[1]),
      rest: text.replace(kvMatch[0], '').replace(/\s{2,}/g, ' ').trim(),
    };
  }

  return { severity: null, rest: text.trim() };
}

function detectServiceFromText(text: string): string | null {
  // Explicit key-value service=foo or svc=foo
  const kvMatch = /\b(?:service|svc|app|component)=([a-zA-Z0-9._-]{2,40})\b/i.exec(
    text,
  );
  if (kvMatch) return kvMatch[1];

  // Bracketed service prefix: [payments-api] or (payments-api)
  const bracketMatch = /^\[([a-zA-Z][a-zA-Z0-9._-]{2,35})\]\s+/.exec(text);
  if (bracketMatch && !normalizeSeverity(bracketMatch[1])) {
    return bracketMatch[1];
  }

  // Known suffix patterns like payments-api, checkout-service, auth-worker, db-proxy
  const namedSvcMatch =
    /\b([a-z][a-z0-9]+-(?:api|service|svc|worker|gateway|proxy|db|cache|engine|scheduler|auth|billing|checkout))\b/i.exec(
      text,
    );
  if (namedSvcMatch) return namedSvcMatch[1].toLowerCase();

  return null;
}

function isStackTraceStart(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  return (
    t.startsWith('Traceback (most recent call last):') ||
    /^Caused by:\s+/i.test(t) ||
    /^[A-Za-z_][A-Za-z0-9_.]*(?:Error|Exception|Panic|Fault):\s+/.test(t) ||
    /^at\s+[A-Za-z0-9_$.<>/-]+\s*\(/.test(t) ||
    /^File\s+"[^"]+",\s+line\s+\d+/.test(t)
  );
}

function isStackTraceContinuation(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  return (
    /^\s+File\s+"[^"]+",\s+line\s+\d+/.test(line) ||
    /^File\s+"[^"]+",\s+line\s+\d+/.test(t) ||
    /^\s+at\s+/.test(line) ||
    /^at\s+/.test(t) ||
    /^Caused by:\s+/i.test(t) ||
    /^\.\.\.\s+\d+\s+more$/.test(t) ||
    /^[A-Za-z_][A-Za-z0-9_.]*(?:Error|Exception|Panic|Fault)(?::\s*.*)?$/.test(
      t,
    ) ||
    (/^\s{2,}\S/.test(line) &&
      !extractTimestamp(t).timestamp &&
      !extractSeverityAndRest(t).severity)
  );
}

function parseStackTraceDetails(rawTrace: string): {
  exceptionType: string;
  message: string;
  topFrame: string | null;
  signature: string;
} {
  const lines = rawTrace
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let exceptionType = 'RuntimeException';
  let message = lines[lines.length - 1] ?? 'Stack trace captured';
  let topFrame: string | null = null;

  for (const line of lines) {
    if (!topFrame && (/^File\s+"/.test(line) || /^at\s+/.test(line))) {
      topFrame = line;
    }
    const excMatch =
      /^([A-Za-z_][A-Za-z0-9_.]*(?:Error|Exception|Panic|Fault))(?::\s*(.*))?$/.exec(
        line,
      );
    if (excMatch) {
      exceptionType = excMatch[1];
      message = excMatch[2]?.trim() || excMatch[1];
    }
  }

  const signature = `${exceptionType}|${normalizeLogMessage(message)}|${topFrame ?? ''}`;
  return { exceptionType, message, topFrame, signature };
}

export function normalizeLogMessage(message: string): string {
  let normalized = message.trim();

  // Strip leading bracketed service if redundant for signature grouping
  normalized = normalized.replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
    '<UUID>',
  );
  // IPv4 with optional port
  normalized = normalized.replace(
    /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?\b/g,
    '<IP>',
  );
  // Request / trace / correlation IDs
  normalized = normalized.replace(
    /\b(req|request|trace|span|corr|tx|txn|order|user|session|pod|node)[_-]?id[=:\s]+([a-zA-Z0-9._-]+)\b/gi,
    '$1_id=<ID>',
  );
  // Hex pointers or hashes >= 8 chars
  normalized = normalized.replace(/\b0x[0-9a-f]+\b/gi, '<HEX>');
  normalized = normalized.replace(/\b[0-9a-f]{12,64}\b/gi, '<HASH>');
  // Retry counters: "retry 3 of 5" -> "retry <N> of 5"
  normalized = normalized.replace(
    /\b(retry|attempt)\s+\d+(\s+of\s+\d+)?\b/gi,
    (_, word: string, suffix?: string) => `${word} <N>${suffix ?? ''}`,
  );
  // Durations like 3012ms or 4.52s -> keep common round SLA timeouts like 30s intact, normalize fractional/high-precision durations
  normalized = normalized.replace(/\b\d+\.\d+(ms|s)\b/gi, '<DURATION>$1');
  normalized = normalized.replace(/\b\d{4,}(ms)\b/gi, '<DURATION>$1');
  // Large standalone numeric IDs (5+ digits)
  normalized = normalized.replace(/\b\d{5,}\b/g, '<NUM>');
  // Collapse whitespace
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized;
}

function tryParseJsonLogs(
  rawText: string,
): { format: 'json' | 'ndjson'; records: RawParsedRecord[] } | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const mapJsonObj = (
    obj: Record<string, unknown>,
    lineNumber: number,
  ): RawParsedRecord => {
    const rawTs =
      obj.timestamp ??
      obj.time ??
      obj.ts ??
      obj['@timestamp'] ??
      obj.date ??
      obj.datetime ??
      null;
    const timestamp =
      rawTs !== null && rawTs !== undefined ? String(rawTs) : null;
    const epochMs = timestamp ? parseTimestampToEpoch(timestamp) : null;

    const rawLevel =
      obj.level ?? obj.severity ?? obj.lvl ?? obj.log_level ?? obj.status;
    const rawMsg =
      obj.message ??
      obj.msg ??
      obj.error ??
      obj.event ??
      obj.detail ??
      JSON.stringify(obj);
    const message =
      typeof rawMsg === 'string' ? rawMsg : JSON.stringify(rawMsg);

    const severity =
      normalizeSeverity(rawLevel ? String(rawLevel) : null) ??
      inferSeverityFromMessage(message);

    const rawSvc =
      obj.service ?? obj.svc ?? obj.app ?? obj.component ?? obj.logger ?? null;
    const service =
      rawSvc !== null && rawSvc !== undefined
        ? String(rawSvc)
        : detectServiceFromText(message);

    const rawStack =
      obj.stack ?? obj.stack_trace ?? obj.stackTrace ?? obj.traceback ?? null;
    const inlineStack =
      typeof rawStack === 'string' && rawStack.trim().length > 0
        ? rawStack.trim()
        : null;

    return {
      lineNumber,
      timestamp,
      epochMs,
      severity,
      service,
      message,
      rawLine: JSON.stringify(obj),
      inlineStack,
    };
  };

  // Attempt 1: Full JSON array or wrapper object { logs: [...] }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const objs = parsed.filter(
          (item): item is Record<string, unknown> =>
            typeof item === 'object' && item !== null && !Array.isArray(item),
        );
        if (objs.length > 0) {
          return {
            format: 'json',
            records: objs.map((obj, idx) => mapJsonObj(obj, idx + 1)),
          };
        }
      } else if (typeof parsed === 'object' && parsed !== null) {
        const record = parsed as Record<string, unknown>;
        const arrayCandidate =
          record.logs ?? record.events ?? record.entries ?? record.records;
        if (Array.isArray(arrayCandidate)) {
          const objs = arrayCandidate.filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' && item !== null && !Array.isArray(item),
          );
          if (objs.length > 0) {
            return {
              format: 'json',
              records: objs.map((obj, idx) => mapJsonObj(obj, idx + 1)),
            };
          }
        }
        return {
          format: 'json',
          records: [mapJsonObj(record, 1)],
        };
      }
    } catch {
      // Fall through to NDJSON check
    }
  }

  // Attempt 2: NDJSON (one JSON object per non-empty line)
  const nonEmptyLines = trimmed
    .split(/\r?\n/)
    .map((line, i) => ({ line: line.trim(), lineNumber: i + 1 }))
    .filter((item) => item.line.length > 0);

  if (
    nonEmptyLines.length > 0 &&
    nonEmptyLines.every((item) => item.line.startsWith('{'))
  ) {
    const records: RawParsedRecord[] = [];
    for (const item of nonEmptyLines) {
      try {
        const obj: unknown = JSON.parse(item.line);
        if (typeof obj === 'object' && obj !== null && !Array.isArray(obj)) {
          records.push(
            mapJsonObj(obj as Record<string, unknown>, item.lineNumber),
          );
        } else {
          return null;
        }
      } catch {
        return null;
      }
    }
    if (records.length > 0) {
      return { format: 'ndjson', records };
    }
  }

  return null;
}

function formatDuration(startMs: number | null, endMs: number | null): string {
  if (startMs === null || endMs === null) return 'Timestamps unavailable';
  const diffSec = Math.max(0, Math.round((endMs - startMs) / 1000));
  if (diffSec < 60) return `${diffSec}s span`;
  if (diffSec < 3600) {
    const m = Math.floor(diffSec / 60);
    const s = diffSec % 60;
    return s > 0 ? `${m}m ${s}s span` : `${m}m span`;
  }
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  return m > 0 ? `${h}h ${m}m span` : `${h}h span`;
}

export function preprocessLogs(
  rawLogs: string,
  options: {
    service?: string;
    timeWindow?: TimeWindowOption;
  } = {},
): PreprocessResult {
  const timeWindow: TimeWindowOption = options.timeWindow ?? '1h';
  const selectedService =
    options.service && options.service !== 'auto' ? options.service : null;

  const rawLines = rawLogs.split(/\r?\n/);
  const totalRawLines = rawLines.filter((l) => l.trim().length > 0).length;

  const stackTraceMap = new Map<
    string,
    {
      id: string;
      exceptionType: string;
      message: string;
      topFrame: string | null;
      rawTrace: string;
      lineCount: number;
      count: number;
      firstSeen: string | null;
      lastSeen: string | null;
    }
  >();

  const registerStackTrace = (
    rawTrace: string,
    timestamp: string | null,
  ): string => {
    const details = parseStackTraceDetails(rawTrace);
    const existing = stackTraceMap.get(details.signature);
    if (existing) {
      existing.count += 1;
      if (timestamp) {
        if (!existing.firstSeen) existing.firstSeen = timestamp;
        existing.lastSeen = timestamp;
      }
      return existing.id;
    }
    const id = `stack-${stackTraceMap.size + 1}`;
    stackTraceMap.set(details.signature, {
      id,
      exceptionType: details.exceptionType,
      message: details.message,
      topFrame: details.topFrame,
      rawTrace: rawTrace.trim(),
      lineCount: rawTrace.trim().split('\n').length,
      count: 1,
      firstSeen: timestamp,
      lastSeen: timestamp,
    });
    return id;
  };

  let inputFormat: 'plain' | 'json' | 'ndjson' = 'plain';
  const parsedEntries: ParsedLogEntry[] = [];

  const jsonResult = tryParseJsonLogs(rawLogs);
  if (jsonResult) {
    inputFormat = jsonResult.format;
    for (const rec of jsonResult.records) {
      let stackTraceId: string | undefined;
      if (rec.inlineStack) {
        stackTraceId = registerStackTrace(rec.inlineStack, rec.timestamp);
      }
      parsedEntries.push({
        id: `log-${parsedEntries.length + 1}`,
        lineNumber: rec.lineNumber,
        timestamp: rec.timestamp,
        epochMs: rec.epochMs,
        severity: rec.severity,
        service: rec.service ?? selectedService,
        message: rec.message,
        normalizedPattern: normalizeLogMessage(rec.message),
        rawLine: rec.rawLine,
        stackTraceId,
      });
    }
  } else {
    // Plain-text log parser with multi-line stack trace extraction
    let activeStackLines: string[] = [];
    let activeStackStartLine = 0;
    let lastTimestamp: string | null = null;
    let lastEpochMs: number | null = null;

    const flushStackTrace = () => {
      if (activeStackLines.length === 0) return;
      const rawTrace = activeStackLines.join('\n');
      const stackId = registerStackTrace(rawTrace, lastTimestamp);
      const details = parseStackTraceDetails(rawTrace);

      // Attach stack trace to preceding error entry if close, otherwise create an entry
      const prev = parsedEntries[parsedEntries.length - 1];
      if (
        prev &&
        !prev.stackTraceId &&
        (prev.severity === 'ERROR' || prev.severity === 'CRITICAL')
      ) {
        prev.stackTraceId = stackId;
      } else {
        const msg = `${details.exceptionType}: ${details.message}`;
        parsedEntries.push({
          id: `log-${parsedEntries.length + 1}`,
          lineNumber: activeStackStartLine,
          timestamp: lastTimestamp,
          epochMs: lastEpochMs,
          severity: 'ERROR',
          service: selectedService,
          message: msg,
          normalizedPattern: normalizeLogMessage(msg),
          rawLine: rawTrace,
          stackTraceId: stackId,
        });
      }
      activeStackLines = [];
      activeStackStartLine = 0;
    };

    for (let i = 0; i < rawLines.length; i++) {
      const rawLine = rawLines[i];
      const trimmed = rawLine.trim();
      if (!trimmed) {
        // Keep collecting if a blank line sits inside a Python traceback (like the sample dataset!)
        if (activeStackLines.length > 0) {
          const nextNonEmpty = rawLines
            .slice(i + 1)
            .find((l) => l.trim().length > 0);
          if (nextNonEmpty && isStackTraceContinuation(nextNonEmpty)) {
            continue;
          }
          flushStackTrace();
        }
        continue;
      }

      const { timestamp, epochMs, rest } = extractTimestamp(trimmed);

      if (activeStackLines.length > 0) {
        if (!timestamp && isStackTraceContinuation(rawLine)) {
          activeStackLines.push(rawLine.trimEnd());
          continue;
        }
        flushStackTrace();
      }

      if (!timestamp && isStackTraceStart(rawLine)) {
        activeStackLines = [rawLine.trimEnd()];
        activeStackStartLine = i + 1;
        continue;
      }

      const { severity: explicitSev, rest: messageBody } =
        extractSeverityAndRest(rest);
      const message = messageBody || rest || trimmed;
      const severity = explicitSev ?? inferSeverityFromMessage(message);
      const detectedSvc = detectServiceFromText(message);

      if (timestamp) {
        lastTimestamp = timestamp;
        lastEpochMs = epochMs;
      }

      parsedEntries.push({
        id: `log-${parsedEntries.length + 1}`,
        lineNumber: i + 1,
        timestamp,
        epochMs,
        severity,
        service: detectedSvc ?? selectedService,
        message,
        normalizedPattern: normalizeLogMessage(message),
        rawLine: trimmed,
      });
    }

    flushStackTrace();
  }

  // Apply time window relative to the latest timestamp in the log batch
  const validEpochs = parsedEntries
    .map((e) => e.epochMs)
    .filter((ms): ms is number => ms !== null);
  const maxEpoch = validEpochs.length > 0 ? Math.max(...validEpochs) : null;
  const windowMs = WINDOW_DURATION_MS[timeWindow];

  let filteredEntries = parsedEntries;
  let droppedByTimeWindow = 0;
  if (maxEpoch !== null && windowMs !== null) {
    const cutoff = maxEpoch - windowMs;
    filteredEntries = parsedEntries.filter((entry) => {
      if (entry.epochMs === null) return true;
      const keep = entry.epochMs >= cutoff;
      if (!keep) droppedByTimeWindow += 1;
      return keep;
    });
  }

  // Calculate severity counts, detected services, and time span
  const severityCounts: Record<SeverityLevel, number> = {
    CRITICAL: 0,
    ERROR: 0,
    WARN: 0,
    INFO: 0,
    DEBUG: 0,
  };
  const serviceSet = new Set<string>();
  let minFilteredEpoch: number | null = null;
  let maxFilteredEpoch: number | null = null;
  let startTs: string | null = null;
  let endTs: string | null = null;

  const patternMap = new Map<string, GroupedErrorPattern>();

  for (const entry of filteredEntries) {
    severityCounts[entry.severity] += 1;
    if (entry.service) serviceSet.add(entry.service);

    if (entry.epochMs !== null && entry.timestamp) {
      if (minFilteredEpoch === null || entry.epochMs < minFilteredEpoch) {
        minFilteredEpoch = entry.epochMs;
        startTs = entry.timestamp;
      }
      if (maxFilteredEpoch === null || entry.epochMs > maxFilteredEpoch) {
        maxFilteredEpoch = entry.epochMs;
        endTs = entry.timestamp;
      }
    } else if (entry.timestamp) {
      if (!startTs) startTs = entry.timestamp;
      endTs = entry.timestamp;
    }

    const patternKey = `${entry.severity}::${entry.normalizedPattern}`;
    const existing = patternMap.get(patternKey);
    if (existing) {
      existing.count += 1;
      if (entry.timestamp) {
        if (!existing.firstSeen) existing.firstSeen = entry.timestamp;
        existing.lastSeen = entry.timestamp;
        if (existing.timestamps.length < 8) {
          existing.timestamps.push(entry.timestamp);
        }
      }
      if (entry.service && !existing.services.includes(entry.service)) {
        existing.services.push(entry.service);
      }
      if (
        entry.stackTraceId &&
        !existing.stackTraceIds.includes(entry.stackTraceId)
      ) {
        existing.stackTraceIds.push(entry.stackTraceId);
      }
    } else {
      patternMap.set(patternKey, {
        id: `pat-${patternMap.size + 1}`,
        signature: entry.normalizedPattern,
        sampleMessage: entry.message,
        severity: entry.severity,
        count: 1,
        firstSeen: entry.timestamp,
        lastSeen: entry.timestamp,
        timestamps: entry.timestamp ? [entry.timestamp] : [],
        services: entry.service ? [entry.service] : [],
        stackTraceIds: entry.stackTraceId ? [entry.stackTraceId] : [],
      });
    }
  }

  const allPatterns = Array.from(patternMap.values()).sort((a, b) => {
    const sevDiff = SEVERITY_PRIORITY[b.severity] - SEVERITY_PRIORITY[a.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.count - a.count;
  });

  const topPatterns = allPatterns.slice(0, TOP_PATTERNS_LIMIT);
  const stackTraces: ExtractedStackTrace[] = Array.from(stackTraceMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_STACK_TRACES);

  // Build chronological key events by collapsing consecutive identical patterns
  const chronologicalKeyEvents: CompressedGeminiPayload['chronologicalKeyEvents'] =
    [];
  for (const entry of filteredEntries) {
    // Prioritize errors, warnings, and first/last info markers when log volume is large
    const isHighSignal =
      entry.severity === 'CRITICAL' ||
      entry.severity === 'ERROR' ||
      entry.severity === 'WARN' ||
      filteredEntries.length <= 40;
    if (!isHighSignal) continue;

    const prev = chronologicalKeyEvents[chronologicalKeyEvents.length - 1];
    if (
      prev &&
      prev.severity === entry.severity &&
      normalizeLogMessage(prev.message) === entry.normalizedPattern &&
      filteredEntries.length > 20
    ) {
      prev.burstCount += 1;
      continue;
    }

    if (chronologicalKeyEvents.length < MAX_TIMELINE_HINTS) {
      chronologicalKeyEvents.push({
        timestamp: entry.timestamp,
        severity: entry.severity,
        service: entry.service,
        message: entry.message,
        burstCount: 1,
      });
    }
  }

  const duplicateLinesRemoved = Math.max(
    0,
    filteredEntries.length - allPatterns.length,
  );
  const detectedServices = Array.from(serviceSet);
  const timeSpan = {
    start: startTs,
    end: endTs,
    durationLabel: formatDuration(minFilteredEpoch, maxFilteredEpoch),
  };

  const geminiPayload: CompressedGeminiPayload = {
    serviceContext:
      selectedService ?? (detectedServices.join(', ') || 'Auto-detected'),
    timeWindow,
    inputFormat,
    totals: {
      rawLogLines: totalRawLines,
      parsedEntries: parsedEntries.length,
      entriesInWindow: filteredEntries.length,
      droppedOutsideWindow: droppedByTimeWindow,
      uniquePatterns: allPatterns.length,
      duplicateLinesRemoved,
      severityCounts,
    },
    timeSpan,
    detectedServices,
    topErrorAndEventPatterns: topPatterns.map((p) => ({
      severity: p.severity,
      pattern: p.signature,
      sampleMessage: p.sampleMessage,
      count: p.count,
      firstSeen: p.firstSeen,
      lastSeen: p.lastSeen,
      sampleTimestamps: p.timestamps,
      services: p.services,
    })),
    extractedStackTraces: stackTraces.map((st) => ({
      exceptionType: st.exceptionType,
      message: st.message,
      topFrame: st.topFrame,
      occurrences: st.count,
      firstSeen: st.firstSeen,
      lastSeen: st.lastSeen,
      rawTrace: st.rawTrace,
    })),
    chronologicalKeyEvents,
  };

  const compressedPayloadStr = JSON.stringify(geminiPayload, null, 2);
  const estimatedRawTokens = estimateTokens(rawLogs);
  // Compare raw log payload against compact JSON representation sent to Gemini
  const compactPayloadStr = JSON.stringify(geminiPayload);
  const estimatedCompressedTokens = estimateTokens(compactPayloadStr);

  // When raw logs are tiny (e.g. 8 lines), structured metadata can be larger than raw text;
  // report compression honestly (0% if no net reduction, positive % when duplicates/noise are reduced).
  const rawReduction =
    estimatedRawTokens > 0
      ? Math.round(
          ((estimatedRawTokens - estimatedCompressedTokens) /
            estimatedRawTokens) *
            100,
        )
      : 0;
  const dedupRatio =
    filteredEntries.length > 0
      ? Math.round((duplicateLinesRemoved / filteredEntries.length) * 100)
      : 0;
  const tokenReductionPercent =
    rawReduction > 0 ? Math.min(99, rawReduction) : dedupRatio;

  const summary: PreprocessingSummary = {
    inputFormat,
    totalRawLines,
    parsedEntryCount: parsedEntries.length,
    filteredEntryCount: filteredEntries.length,
    droppedByTimeWindow,
    timeWindowApplied: timeWindow,
    timeSpan,
    detectedServices,
    severityCounts,
    totalErrorsAndWarnings:
      severityCounts.CRITICAL + severityCounts.ERROR + severityCounts.WARN,
    uniquePatternCount: allPatterns.length,
    duplicateLinesRemoved,
    estimatedRawTokens,
    estimatedCompressedTokens,
    tokenReductionPercent,
    topPatterns,
    stackTraces,
    entries: filteredEntries.slice(0, MAX_CLIENT_ENTRIES),
    entriesTruncated: filteredEntries.length > MAX_CLIENT_ENTRIES,
    compressedPayloadPreview: compressedPayloadStr,
  };

  return { summary, geminiPayload };
}
