import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  GeminiIncidentAnalysis,
  IncidentSummary,
  NextStepRecommendation,
  RootCauseHypothesis,
  TimelineEvent,
  TimelineSeverity,
} from '../shared/types.ts';
import type { CompressedGeminiPayload } from './logPreprocessor.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the server. Please add a valid Gemini API key in Settings > Secrets.',
      503,
      'API_KEY_MISSING',
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const SYSTEM_INSTRUCTION = `You are a Staff Site Reliability Engineer (SRE) performing incident triage and root-cause analysis from preprocessed, compressed production logs.

CRITICAL EPISTEMIC RULES:
1. Ground EVERY observation, timeline event, root cause, and recommendation strictly in the provided preprocessed log summary, error patterns, and stack traces. Never invent log lines, timestamps, files, or services not present in the input.
2. Strictly distinguish between CONFIRMED OBSERVATIONS (what directly appears in the logs) and POSSIBLE ROOT CAUSES (ranked diagnostic hypotheses). Never present a hypothesis as an unproven confirmed fact.
3. If the logs contain mostly normal INFO/DEBUG traffic, are too sparse, or lack sufficient error evidence to identify a root cause, set summary.confidenceStatus to "LOW_CONFIDENCE" or "INSUFFICIENT_EVIDENCE", populate summary.uncertaintyNote explaining clearly what evidence is missing, and assign appropriately low confidence scores (<45%).
4. Rank up to 3 distinct likely root causes in descending confidence order (rank 1 = most likely). Confidence percentages must be calibrated integers between 5 and 98 (never 100% since logs alone cannot guarantee causation without runtime verification).
5. Build a clean chronological Incident Timeline using exact timestamps from the logs. Preserve key sequence milestones (first occurrence, escalations, retries, HTTP 5xx impact, stack trace exceptions, or recovery events).
6. Suggested Next Steps must be concrete, operational, and specific to the actual evidence (e.g., connection pool sizing, slow query inspection, retry backoff config, recent deployment diffs, memory limits, or upstream dependency health).
7. Keep all prose crisp, scannable, and free of filler.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ['summary', 'timeline', 'rootCauses', 'nextSteps'],
  properties: {
    summary: {
      type: Type.OBJECT,
      required: [
        'headline',
        'whatHappened',
        'affectedService',
        'severity',
        'impact',
        'confirmedObservations',
        'confidenceStatus',
      ],
      properties: {
        headline: {
          type: Type.STRING,
          description: 'Concise single-sentence incident summary.',
        },
        whatHappened: {
          type: Type.STRING,
          description:
            '2-3 sentence summary of what happened based strictly on the log evidence.',
        },
        affectedService: {
          type: Type.STRING,
          description:
            'Primary service or component affected, inferred from logs or user context.',
        },
        severity: {
          type: Type.STRING,
          enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INDETERMINATE'],
          description: 'Overall incident severity.',
        },
        impact: {
          type: Type.STRING,
          description:
            'Operational or user-facing impact observed in the logs.',
        },
        confirmedObservations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            '2 to 5 concrete facts directly verified in the logs (not hypotheses).',
        },
        confidenceStatus: {
          type: Type.STRING,
          enum: [
            'HIGH_CONFIDENCE',
            'MODERATE_CONFIDENCE',
            'LOW_CONFIDENCE',
            'INSUFFICIENT_EVIDENCE',
          ],
          description:
            'Whether the log evidence is sufficient to confidently hypothesize a root cause.',
        },
        uncertaintyNote: {
          type: Type.STRING,
          nullable: true,
          description:
            'Required explanation when confidenceStatus is LOW_CONFIDENCE or INSUFFICIENT_EVIDENCE, or caveats on what telemetry is missing.',
        },
      },
    },
    timeline: {
      type: Type.ARRAY,
      description: 'Chronological list of important incident events.',
      items: {
        type: Type.OBJECT,
        required: [
          'timestamp',
          'title',
          'description',
          'severity',
          'occurrenceCount',
          'rawEvidence',
        ],
        properties: {
          timestamp: {
            type: Type.STRING,
            description: 'Timestamp from the logs (e.g. 10:14:03 or ISO timestamp).',
          },
          title: {
            type: Type.STRING,
            description: 'Short event title (4-8 words).',
          },
          description: {
            type: Type.STRING,
            description: 'Clear 1-2 sentence description of this timeline milestone.',
          },
          severity: {
            type: Type.STRING,
            enum: ['ERROR', 'WARN', 'INFO', 'RECOVERY'],
          },
          occurrenceCount: {
            type: Type.INTEGER,
            description: 'Number of log occurrences represented by this event (>= 1).',
          },
          rawEvidence: {
            type: Type.STRING,
            description: 'Verbatim log line or stack trace excerpt backing this event.',
          },
          service: {
            type: Type.STRING,
            nullable: true,
            description: 'Service or module associated with this event.',
          },
        },
      },
    },
    rootCauses: {
      type: Type.ARRAY,
      description: 'Top 3 ranked likely root cause hypotheses.',
      items: {
        type: Type.OBJECT,
        required: [
          'rank',
          'title',
          'confidence',
          'classification',
          'explanation',
          'supportingEvidence',
          'verificationHint',
        ],
        properties: {
          rank: {
            type: Type.INTEGER,
            description: 'Rank order: 1, 2, or 3.',
          },
          title: {
            type: Type.STRING,
            description: 'Concise root cause hypothesis title.',
          },
          confidence: {
            type: Type.INTEGER,
            description: 'Calibrated confidence percentage from 5 to 98.',
          },
          classification: {
            type: Type.STRING,
            enum: [
              'PRIMARY_HYPOTHESIS',
              'CONTRIBUTING_FACTOR',
              'ALTERNATIVE_HYPOTHESIS',
            ],
          },
          explanation: {
            type: Type.STRING,
            description:
              'Detailed causal explanation framed clearly as a hypothesis supported by log patterns.',
          },
          supportingEvidence: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Exact error patterns, counts, timestamps, or stack trace frames supporting this hypothesis.',
          },
          verificationHint: {
            type: Type.STRING,
            description:
              'Single concrete check an engineer can run to confirm or falsify this hypothesis.',
          },
        },
      },
    },
    nextSteps: {
      type: Type.ARRAY,
      description: '4 to 6 actionable debugging and resolution steps.',
      items: {
        type: Type.OBJECT,
        required: ['title', 'details', 'priority', 'category'],
        properties: {
          title: {
            type: Type.STRING,
            description: 'Actionable imperative step title.',
          },
          details: {
            type: Type.STRING,
            description:
              'Specific guidance tied to the observed logs, metrics, or stack trace.',
          },
          priority: {
            type: Type.STRING,
            enum: ['IMMEDIATE', 'HIGH', 'MEDIUM'],
          },
          category: {
            type: Type.STRING,
            enum: [
              'DATABASE',
              'DEPLOYMENT',
              'NETWORK',
              'RESOURCES',
              'APPLICATION',
              'DEPENDENCIES',
            ],
          },
        },
      },
    },
  },
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function validateAndNormalizeAnalysis(
  raw: unknown,
  fallbackService: string,
): GeminiIncidentAnalysis {
  if (!raw || typeof raw !== 'object') {
    throw new GeminiServiceError(
      'AI returned an unexpected response structure. Please retry the analysis.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }

  const obj = raw as Record<string, unknown>;
  const rawSummary = (obj.summary ?? {}) as Record<string, unknown>;

  const validSummarySeverities = new Set([
    'CRITICAL',
    'HIGH',
    'MEDIUM',
    'LOW',
    'INDETERMINATE',
  ]);
  const validConfidenceStatuses = new Set([
    'HIGH_CONFIDENCE',
    'MODERATE_CONFIDENCE',
    'LOW_CONFIDENCE',
    'INSUFFICIENT_EVIDENCE',
  ]);

  const summarySeverity = validSummarySeverities.has(
    String(rawSummary.severity ?? ''),
  )
    ? (String(rawSummary.severity) as IncidentSummary['severity'])
    : 'INDETERMINATE';

  const confidenceStatus = validConfidenceStatuses.has(
    String(rawSummary.confidenceStatus ?? ''),
  )
    ? (String(rawSummary.confidenceStatus) as IncidentSummary['confidenceStatus'])
    : 'MODERATE_CONFIDENCE';

  const summary: IncidentSummary = {
    headline:
      typeof rawSummary.headline === 'string' && rawSummary.headline.trim()
        ? rawSummary.headline.trim()
        : 'Incident log analysis completed',
    whatHappened:
      typeof rawSummary.whatHappened === 'string' &&
      rawSummary.whatHappened.trim()
        ? rawSummary.whatHappened.trim()
        : 'Review the grouped log patterns and timeline below for observed system behavior.',
    affectedService:
      typeof rawSummary.affectedService === 'string' &&
      rawSummary.affectedService.trim()
        ? rawSummary.affectedService.trim()
        : fallbackService,
    severity: summarySeverity,
    impact:
      typeof rawSummary.impact === 'string' && rawSummary.impact.trim()
        ? rawSummary.impact.trim()
        : 'Impact could not be fully quantified from the provided logs alone.',
    confirmedObservations: Array.isArray(rawSummary.confirmedObservations)
      ? rawSummary.confirmedObservations
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, 6)
      : [],
    confidenceStatus,
    uncertaintyNote:
      typeof rawSummary.uncertaintyNote === 'string' &&
      rawSummary.uncertaintyNote.trim()
        ? rawSummary.uncertaintyNote.trim()
        : null,
  };

  const validTimelineSeverities = new Set(['ERROR', 'WARN', 'INFO', 'RECOVERY']);
  const rawTimeline = Array.isArray(obj.timeline) ? obj.timeline : [];
  const timeline: TimelineEvent[] = rawTimeline
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .slice(0, 30)
    .map((item, idx) => ({
      id: `evt-${idx + 1}`,
      timestamp:
        typeof item.timestamp === 'string' && item.timestamp.trim()
          ? item.timestamp.trim()
          : 'Timestamp N/A',
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : 'Log event',
      description:
        typeof item.description === 'string' ? item.description.trim() : '',
      severity: validTimelineSeverities.has(String(item.severity ?? ''))
        ? (String(item.severity) as TimelineSeverity)
        : 'INFO',
      occurrenceCount:
        typeof item.occurrenceCount === 'number' && Number.isFinite(item.occurrenceCount)
          ? Math.max(1, Math.round(item.occurrenceCount))
          : 1,
      rawEvidence:
        typeof item.rawEvidence === 'string' ? item.rawEvidence.trim() : '',
      service:
        typeof item.service === 'string' && item.service.trim()
          ? item.service.trim()
          : null,
    }));

  const validClassifications = new Set([
    'PRIMARY_HYPOTHESIS',
    'CONTRIBUTING_FACTOR',
    'ALTERNATIVE_HYPOTHESIS',
  ]);
  const rawRootCauses = Array.isArray(obj.rootCauses) ? obj.rootCauses : [];
  const rootCauses: RootCauseHypothesis[] = rawRootCauses
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .slice(0, 3)
    .map((item, idx) => ({
      rank: idx + 1,
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : `Hypothesis #${idx + 1}`,
      confidence:
        typeof item.confidence === 'number' && Number.isFinite(item.confidence)
          ? clamp(item.confidence, 1, 98)
          : clamp(60 - idx * 15, 10, 95),
      classification: validClassifications.has(String(item.classification ?? ''))
        ? (String(item.classification) as RootCauseHypothesis['classification'])
        : idx === 0
          ? 'PRIMARY_HYPOTHESIS'
          : 'ALTERNATIVE_HYPOTHESIS',
      explanation:
        typeof item.explanation === 'string' ? item.explanation.trim() : '',
      supportingEvidence: Array.isArray(item.supportingEvidence)
        ? item.supportingEvidence
            .filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
            .slice(0, 5)
        : [],
      verificationHint:
        typeof item.verificationHint === 'string' && item.verificationHint.trim()
          ? item.verificationHint.trim()
          : 'Correlate against service metrics and recent deployment diffs.',
    }))
    .sort((a, b) => b.confidence - a.confidence)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const validPriorities = new Set(['IMMEDIATE', 'HIGH', 'MEDIUM']);
  const validCategories = new Set([
    'DATABASE',
    'DEPLOYMENT',
    'NETWORK',
    'RESOURCES',
    'APPLICATION',
    'DEPENDENCIES',
  ]);
  const rawNextSteps = Array.isArray(obj.nextSteps) ? obj.nextSteps : [];
  const nextSteps: NextStepRecommendation[] = rawNextSteps
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .slice(0, 8)
    .map((item, idx) => ({
      id: `step-${idx + 1}`,
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : `Investigation step ${idx + 1}`,
      details: typeof item.details === 'string' ? item.details.trim() : '',
      priority: validPriorities.has(String(item.priority ?? ''))
        ? (String(item.priority) as NextStepRecommendation['priority'])
        : 'HIGH',
      category: validCategories.has(String(item.category ?? ''))
        ? (String(item.category) as NextStepRecommendation['category'])
        : 'APPLICATION',
    }));

  // Ensure honesty when top hypothesis confidence is low
  if (
    rootCauses.length === 0 ||
    (rootCauses[0] && rootCauses[0].confidence < 45)
  ) {
    if (
      summary.confidenceStatus === 'HIGH_CONFIDENCE' ||
      summary.confidenceStatus === 'MODERATE_CONFIDENCE'
    ) {
      summary.confidenceStatus = 'LOW_CONFIDENCE';
    }
    if (!summary.uncertaintyNote) {
      summary.uncertaintyNote =
        'The provided logs do not contain strong enough failure signals to establish a high-confidence root cause. Additional traces, metrics, or surrounding log context are recommended.';
    }
  }

  return {
    summary,
    timeline,
    rootCauses,
    nextSteps,
  };
}

function classifyGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;

  const message =
    err instanceof Error ? err.message : 'Unknown Gemini API error';
  const lower = message.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return new GeminiServiceError(
      'Gemini API authentication failed. Please verify your API key in Settings > Secrets.',
      403,
      'API_KEY_INVALID',
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return new GeminiServiceError(
      'Gemini API rate limit or quota exceeded. Please wait a moment and try again, or check your quota in Settings > Secrets.',
      429,
      'RATE_LIMITED',
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new GeminiServiceError(
      `Configured Gemini model (${GEMINI_MODEL}) was not found or is unavailable.`,
      404,
      'MODEL_NOT_FOUND',
    );
  }

  return new GeminiServiceError(
    `AI analysis request failed: ${message}`,
    502,
    'UPSTREAM_ERROR',
  );
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function analyzeWithGemini(
  payload: CompressedGeminiPayload,
): Promise<{ analysis: GeminiIncidentAnalysis; model: string }> {
  const ai = getGeminiClient();

  const prompt = `Analyze the following preprocessed and compressed incident log summary. Produce a structured root-cause investigation report in JSON following the schema.

PREPROCESSED LOG PAYLOAD (JSON):
${JSON.stringify(payload, null, 2)}`;

  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new GeminiServiceError(
          'Gemini returned an empty response. Please try again.',
          502,
          'EMPTY_RESPONSE',
        );
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        // Attempt extracting JSON block if model wrapped it unexpectedly
        const jsonMatch = /\{[\s\S]*\}/.exec(rawText);
        if (!jsonMatch) {
          throw new GeminiServiceError(
            'Gemini returned malformed JSON that could not be validated.',
            502,
            'MALFORMED_JSON',
          );
        }
        parsed = JSON.parse(jsonMatch[0]);
      }

      const analysis = validateAndNormalizeAnalysis(
        parsed,
        payload.serviceContext,
      );
      return { analysis, model: GEMINI_MODEL };
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiError(err);
      const isRetryable =
        classified.statusCode >= 500 || classified.statusCode === 429;
      if (!isRetryable || attempt === maxAttempts) {
        throw classified;
      }
      await sleep(500 * Math.pow(2, attempt - 1));
    }
  }

  throw classifyGeminiError(lastError);
}
