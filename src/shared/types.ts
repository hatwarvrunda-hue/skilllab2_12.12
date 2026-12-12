export type SeverityLevel = 'CRITICAL' | 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';

export type TimelineSeverity = 'ERROR' | 'WARN' | 'INFO' | 'RECOVERY';

export type TimeWindowOption = '15m' | '1h' | '6h' | '24h' | 'all';

export interface ParsedLogEntry {
  id: string;
  lineNumber: number;
  timestamp: string | null;
  epochMs: number | null;
  severity: SeverityLevel;
  service: string | null;
  message: string;
  normalizedPattern: string;
  rawLine: string;
  stackTraceId?: string;
}

export interface GroupedErrorPattern {
  id: string;
  signature: string;
  sampleMessage: string;
  severity: SeverityLevel;
  count: number;
  firstSeen: string | null;
  lastSeen: string | null;
  timestamps: string[];
  services: string[];
  stackTraceIds: string[];
}

export interface ExtractedStackTrace {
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

export interface PreprocessingSummary {
  inputFormat: 'plain' | 'json' | 'ndjson';
  totalRawLines: number;
  parsedEntryCount: number;
  filteredEntryCount: number;
  droppedByTimeWindow: number;
  timeWindowApplied: TimeWindowOption;
  timeSpan: {
    start: string | null;
    end: string | null;
    durationLabel: string;
  };
  detectedServices: string[];
  severityCounts: Record<SeverityLevel, number>;
  totalErrorsAndWarnings: number;
  uniquePatternCount: number;
  duplicateLinesRemoved: number;
  estimatedRawTokens: number;
  estimatedCompressedTokens: number;
  tokenReductionPercent: number;
  topPatterns: GroupedErrorPattern[];
  stackTraces: ExtractedStackTrace[];
  entries: ParsedLogEntry[];
  entriesTruncated: boolean;
  compressedPayloadPreview: string;
}

export interface IncidentSummary {
  headline: string;
  whatHappened: string;
  affectedService: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INDETERMINATE';
  impact: string;
  confirmedObservations: string[];
  confidenceStatus:
    | 'HIGH_CONFIDENCE'
    | 'MODERATE_CONFIDENCE'
    | 'LOW_CONFIDENCE'
    | 'INSUFFICIENT_EVIDENCE';
  uncertaintyNote: string | null;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  title: string;
  description: string;
  severity: TimelineSeverity;
  occurrenceCount: number;
  rawEvidence: string;
  service: string | null;
}

export interface RootCauseHypothesis {
  rank: number;
  title: string;
  confidence: number;
  classification:
    | 'PRIMARY_HYPOTHESIS'
    | 'CONTRIBUTING_FACTOR'
    | 'ALTERNATIVE_HYPOTHESIS';
  explanation: string;
  supportingEvidence: string[];
  verificationHint: string;
}

export interface NextStepRecommendation {
  id: string;
  title: string;
  details: string;
  priority: 'IMMEDIATE' | 'HIGH' | 'MEDIUM';
  category:
    | 'DATABASE'
    | 'DEPLOYMENT'
    | 'NETWORK'
    | 'RESOURCES'
    | 'APPLICATION'
    | 'DEPENDENCIES';
}

export interface GeminiIncidentAnalysis {
  summary: IncidentSummary;
  timeline: TimelineEvent[];
  rootCauses: RootCauseHypothesis[];
  nextSteps: NextStepRecommendation[];
}

export interface AnalyzeRequestPayload {
  rawLogs: string;
  service: string;
  timeWindow: TimeWindowOption;
  fileName?: string | null;
}

export interface AnalyzeResponsePayload {
  preprocessing: PreprocessingSummary;
  analysis: GeminiIncidentAnalysis;
  meta: {
    analyzedAt: string;
    model: string;
    processingMs: number;
    serviceSelected: string;
    timeWindow: TimeWindowOption;
    fileName: string | null;
  };
}
