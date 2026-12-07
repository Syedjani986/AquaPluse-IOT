import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  evaluateOverallReading,
  type SensorReadingPoint,
  type SensorThresholds,
  type TimeRangeKey,
} from './src/shared/waterQuality.ts';
import { fetchThingSpeakData, getThingSpeakEnvConfig } from './server/thingspeakService.ts';
import { alertManager } from './server/alertService.ts';
import { generateWaterQualityAnalysis } from './server/aiAnalysisService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_RANGES = new Set<TimeRangeKey>(['latest', '1h', '6h', '24h', '7d']);

async function startServer(): Promise<void> {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Health & environment status (never exposes actual keys)
  app.get('/api/health', (_req: Request, res: Response) => {
    const tsConfig = getThingSpeakEnvConfig();
    const gmailCfg = alertManager.getGmailConfig();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      integrations: {
        thingspeakConfigured: tsConfig.isConfigured,
        thingspeakPrivateKeySet: Boolean(tsConfig.readApiKey),
        geminiConfigured: Boolean((process.env.GEMINI_API_KEY ?? '').trim()),
        gmailAlertsConfigured: gmailCfg.configured,
        gmailUserSet: gmailCfg.hasUser,
        gmailAppPasswordSet: gmailCfg.hasAppPassword,
      },
    });
  });

  // ThingSpeak live telemetry proxy + automated alert evaluation
  app.get('/api/thingspeak/feeds', async (req: Request, res: Response) => {
    const rawRange = typeof req.query.range === 'string' ? req.query.range : 'latest';
    const range: TimeRangeKey = VALID_RANGES.has(rawRange as TimeRangeKey)
      ? (rawRange as TimeRangeKey)
      : 'latest';

    const thresholds = alertManager.getThresholds();
    const payload = await fetchThingSpeakData(range, thresholds);

    if (payload.connected && payload.latest) {
      // Evaluate latest entry through deduplicated alert manager without blocking response
      void alertManager.processReading(payload.latest);
    }

    res.json(payload);
  });

  // Threshold & turbidity calibration configuration
  app.get('/api/config/thresholds', (_req: Request, res: Response) => {
    res.json({ thresholds: alertManager.getThresholds() });
  });

  app.put('/api/config/thresholds', (req: Request, res: Response) => {
    const body = req.body as Partial<SensorThresholds> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid threshold configuration payload.' });
      return;
    }
    const updated = alertManager.updateThresholds(body);
    res.json({ thresholds: updated });
  });

  // Alerts history & Gmail notification status
  app.get('/api/alerts', (_req: Request, res: Response) => {
    res.json(alertManager.getAlertsPayload());
  });

  app.post('/api/alerts/test-email', async (_req: Request, res: Response) => {
    const result = await alertManager.sendTestEmail();
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.put('/api/alerts/hourly-schedule', (req: Request, res: Response) => {
    const body = req.body as { enabled?: unknown } | undefined;
    if (!body || typeof body.enabled !== 'boolean') {
      res.status(400).json({ error: 'Expected boolean field "enabled".' });
      return;
    }
    const hourlyReport = alertManager.setHourlyReportEnabled(body.enabled);
    res.json({ hourlyReport });
  });

  app.post('/api/alerts/send-hourly-now', async (_req: Request, res: Response) => {
    const payload = await fetchThingSpeakData('1h', alertManager.getThresholds());
    const result = await alertManager.sendHourlySummaryEmail(payload);
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Server-side Gemini AI water quality analysis
  app.post('/api/ai/analyze', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        latest?: SensorReadingPoint;
        recentSampleCount?: number;
        channelName?: string;
      } | undefined;

      if (!body?.latest || typeof body.latest !== 'object') {
        res.status(400).json({
          error:
            'Live ThingSpeak sensor readings are required before running AI analysis. Connect your ESP32 ThingSpeak channel first.',
        });
        return;
      }

      const latest = body.latest;
      const hasAnyValue =
        latest.ph !== null ||
        latest.temperature !== null ||
        latest.turbidityRaw !== null ||
        latest.tds !== null;

      if (!hasAnyValue) {
        res.status(400).json({
          error:
            'The latest ThingSpeak entry contains no valid numeric readings to analyze.',
        });
        return;
      }

      const thresholds = alertManager.getThresholds();
      const evaluation = evaluateOverallReading(latest, thresholds);

      const report = await generateWaterQualityAnalysis({
        latest,
        evaluation,
        thresholds,
        recentSampleCount:
          typeof body.recentSampleCount === 'number' && Number.isFinite(body.recentSampleCount)
            ? Math.max(1, Math.min(2000, Math.round(body.recentSampleCount)))
            : 1,
        channelName:
          typeof body.channelName === 'string' && body.channelName.trim()
            ? body.channelName.trim().slice(0, 100)
            : 'ESP32 Water Quality Channel',
      });

      res.json({ report });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to generate AI water quality analysis.';
      res.status(502).json({ error: message });
    }
  });

  // Background ThingSpeak monitor for headless automated Gmail alerting every 60s
  if (getThingSpeakEnvConfig().isConfigured) {
    setInterval(async () => {
      try {
        const payload = await fetchThingSpeakData('latest', alertManager.getThresholds());
        if (payload.connected && payload.latest) {
          await alertManager.processReading(payload.latest);
        }
      } catch {
        // Silent retry on next interval
      }
    }, 60_000);

    // Scheduled 1-hour Gmail water quality summary notification
    setInterval(async () => {
      try {
        if (!alertManager.isHourlyReportEnabled()) return;
        const payload = await fetchThingSpeakData('1h', alertManager.getThresholds());
        await alertManager.sendHourlySummaryEmail(payload);
        alertManager.advanceNextHourlySchedule();
      } catch {
        alertManager.advanceNextHourlySchedule();
      }
    }, 60 * 60 * 1000);
  }

  // Mount Vite middleware in development or serve production static bundle
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AquaPulse IoT server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
