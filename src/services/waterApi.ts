import type {
  AIReportResult,
  AlertsPayload,
  SensorReadingPoint,
  SensorThresholds,
  ThingSpeakFeedResponse,
  TimeRangeKey,
} from '../shared/waterQuality';

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed with HTTP ${response.status}`);
  }
  return data;
}

export async function fetchThingSpeakFeeds(
  range: TimeRangeKey = 'latest'
): Promise<ThingSpeakFeedResponse> {
  const response = await fetch(`/api/thingspeak/feeds?range=${encodeURIComponent(range)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return parseJsonResponse<ThingSpeakFeedResponse>(response);
}

export async function fetchAlertsData(): Promise<AlertsPayload> {
  const response = await fetch('/api/alerts', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return parseJsonResponse<AlertsPayload>(response);
}

export async function updateThresholds(
  partial: Partial<SensorThresholds>
): Promise<{ thresholds: SensorThresholds }> {
  const response = await fetch('/api/config/thresholds', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(partial),
  });
  return parseJsonResponse<{ thresholds: SensorThresholds }>(response);
}

export async function sendTestAlertEmail(): Promise<{ ok: boolean; message: string }> {
  const response = await fetch('/api/alerts/test-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  const data = (await response.json()) as { ok?: boolean; message?: string; error?: string };
  return {
    ok: Boolean(data.ok),
    message: data.message || data.error || 'Unable to verify email transport.',
  };
}

export async function updateHourlyReportSchedule(
  enabled: boolean
): Promise<{ hourlyReport: AlertsPayload['hourlyReport'] }> {
  const response = await fetch('/api/alerts/hourly-schedule', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  return parseJsonResponse<{ hourlyReport: AlertsPayload['hourlyReport'] }>(response);
}

export async function sendHourlySummaryNow(): Promise<{ ok: boolean; message: string }> {
  const response = await fetch('/api/alerts/send-hourly-now', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  const data = (await response.json()) as { ok?: boolean; message?: string; error?: string };
  return {
    ok: Boolean(data.ok),
    message: data.message || data.error || 'Unable to send hourly email summary.',
  };
}

export async function requestAIWaterAnalysis(payload: {
  latest: SensorReadingPoint;
  recentSampleCount: number;
  channelName: string;
}): Promise<{ report: AIReportResult }> {
  const response = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ report: AIReportResult }>(response);
}
