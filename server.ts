import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { analyzeWithGemini, GeminiServiceError } from './src/server/geminiAnalyzer.ts';
import { preprocessLogs } from './src/server/logPreprocessor.ts';
import type { AnalyzeResponsePayload, TimeWindowOption } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_RAW_LOG_CHARS = 2_500_000;
const VALID_TIME_WINDOWS = new Set<TimeWindowOption>([
  '15m',
  '1h',
  '6h',
  '24h',
  'all',
]);

function validateAnalyzeInput(body: unknown): {
  rawLogs: string;
  service: string;
  timeWindow: TimeWindowOption;
  fileName: string | null;
} {
  if (!body || typeof body !== 'object') {
    throw new GeminiServiceError('Request body must be a JSON object.', 400, 'BAD_REQUEST');
  }
  const obj = body as Record<string, unknown>;
  if (typeof obj.rawLogs !== 'string' || obj.rawLogs.trim().length === 0) {
    throw new GeminiServiceError(
      'Please paste or upload log data before running an analysis.',
      400,
      'EMPTY_LOGS',
    );
  }
  if (obj.rawLogs.length > MAX_RAW_LOG_CHARS) {
    throw new GeminiServiceError(
      'Log payload exceeds the 2.5 MB limit. Trim the log window and try again.',
      413,
      'PAYLOAD_TOO_LARGE',
    );
  }

  const service =
    typeof obj.service === 'string' && obj.service.trim().length > 0
      ? obj.service.trim().slice(0, 80)
      : 'auto';

  const requestedWindow =
    typeof obj.timeWindow === 'string' ? (obj.timeWindow as TimeWindowOption) : '1h';
  const timeWindow: TimeWindowOption = VALID_TIME_WINDOWS.has(requestedWindow)
    ? requestedWindow
    : '1h';

  const fileName =
    typeof obj.fileName === 'string' && obj.fileName.trim().length > 0
      ? obj.fileName.trim().slice(0, 120)
      : null;

  return {
    rawLogs: obj.rawLogs,
    service,
    timeWindow,
    fileName,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/preprocess', (req, res) => {
    try {
      const { rawLogs, service, timeWindow } = validateAnalyzeInput(req.body);
      const { summary } = preprocessLogs(rawLogs, { service, timeWindow });
      res.json({ preprocessing: summary });
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Failed to preprocess the provided log data.',
        code: 'PREPROCESS_ERROR',
      });
    }
  });

  app.post('/api/analyze', async (req, res) => {
    const startTime = Date.now();
    try {
      const { rawLogs, service, timeWindow, fileName } = validateAnalyzeInput(
        req.body,
      );

      // Step 1: Run deterministic log preprocessing & compression pipeline
      const { summary, geminiPayload } = preprocessLogs(rawLogs, {
        service,
        timeWindow,
      });

      if (summary.filteredEntryCount === 0) {
        res.status(400).json({
          error:
            'No log entries remained after applying the selected time window. Try widening the time window or selecting All.',
          code: 'NO_ENTRIES_IN_WINDOW',
        });
        return;
      }

      // Step 2: Analyze condensed payload with Google Gemini
      const { analysis, model } = await analyzeWithGemini(geminiPayload);

      const responsePayload: AnalyzeResponsePayload = {
        preprocessing: summary,
        analysis,
        meta: {
          analyzedAt: new Date().toISOString(),
          model,
          processingMs: Date.now() - startTime,
          serviceSelected: service,
          timeWindow,
          fileName,
        },
      };

      res.json(responsePayload);
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
        return;
      }
      console.error('Unexpected error in /api/analyze:', err);
      res.status(500).json({
        error: 'An unexpected server error occurred while analyzing logs.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProduction) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Incident Log Analyzer server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Incident Log Analyzer server:', err);
  process.exit(1);
});
