import {
  convertAdcToNtu,
  evaluateOverallReading,
  parseNumericField,
  type SensorReadingPoint,
  type SensorThresholds,
  type ThingSpeakChannelInfo,
  type ThingSpeakFeedResponse,
  type TimeRangeKey,
} from '../src/shared/waterQuality.ts';

interface RawThingSpeakChannel {
  id?: number;
  name?: string;
  description?: string;
  field1?: string;
  field2?: string;
  field3?: string;
  field4?: string;
  updated_at?: string;
  last_entry_id?: number;
}

interface RawThingSpeakFeed {
  created_at?: string;
  entry_id?: number;
  field1?: string | number | null;
  field2?: string | number | null;
  field3?: string | number | null;
  field4?: string | number | null;
}

interface RawThingSpeakPayload {
  channel?: RawThingSpeakChannel;
  feeds?: RawThingSpeakFeed[];
}

const VALID_CHANNEL_ID_REGEX = /^\d{1,12}$/;

const RANGE_QUERY_MAP: Record<TimeRangeKey, { results: number; minutes?: number; days?: number }> = {
  latest: { results: 60 },
  '1h': { minutes: 60, results: 240 },
  '6h': { minutes: 360, results: 720 },
  '24h': { minutes: 1440, results: 1440 },
  '7d': { days: 7, results: 2000 },
};

export function maskChannelId(channelId: string): string {
  if (channelId.length <= 4) return channelId;
  return `${'•'.repeat(channelId.length - 4)}${channelId.slice(-4)}`;
}

export function getThingSpeakEnvConfig(): {
  channelId: string;
  readApiKey: string;
  isConfigured: boolean;
  validationError: string | null;
} {
  const channelId = (process.env.THINGSPEAK_CHANNEL_ID ?? '').trim();
  const readApiKey = (process.env.THINGSPEAK_READ_API_KEY ?? '').trim();

  if (!channelId) {
    return {
      channelId: '',
      readApiKey,
      isConfigured: false,
      validationError:
        'THINGSPEAK_CHANNEL_ID is not set in environment variables. Configure your ThingSpeak Channel ID (and optional THINGSPEAK_READ_API_KEY for private channels) on the server to stream live ESP32 readings.',
    };
  }

  if (!VALID_CHANNEL_ID_REGEX.test(channelId)) {
    return {
      channelId: '',
      readApiKey,
      isConfigured: false,
      validationError:
        'THINGSPEAK_CHANNEL_ID must be a numeric ThingSpeak Channel ID (digits only).',
    };
  }

  return {
    channelId,
    readApiKey,
    isConfigured: true,
    validationError: null,
  };
}

export async function fetchThingSpeakData(
  range: TimeRangeKey,
  thresholds: SensorThresholds
): Promise<ThingSpeakFeedResponse> {
  const fetchedAt = new Date().toISOString();
  const config = getThingSpeakEnvConfig();

  if (!config.isConfigured) {
    return {
      configured: false,
      connected: false,
      channelIdMasked: null,
      isPrivateKeyConfigured: Boolean(config.readApiKey),
      fetchedAt,
      range,
      channel: null,
      feeds: [],
      latest: null,
      evaluation: evaluateOverallReading(null, thresholds),
      thresholds,
      error: config.validationError,
    };
  }

  const queryParams = RANGE_QUERY_MAP[range] ?? RANGE_QUERY_MAP.latest;
  // Hardcoded ThingSpeak REST API origin prevents SSRF; channelId is strictly digits-only
  const endpointUrl = new URL(
    `https://api.thingspeak.com/channels/${config.channelId}/feeds.json`
  );
  endpointUrl.searchParams.set('results', String(queryParams.results));
  if (queryParams.minutes !== undefined) {
    endpointUrl.searchParams.set('minutes', String(queryParams.minutes));
  }
  if (queryParams.days !== undefined) {
    endpointUrl.searchParams.set('days', String(queryParams.days));
  }
  if (config.readApiKey) {
    endpointUrl.searchParams.set('api_key', config.readApiKey);
  }

  try {
    const response = await fetch(endpointUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      let friendlyError = `ThingSpeak API returned HTTP ${response.status}.`;
      if (response.status === 404) {
        friendlyError =
          'ThingSpeak channel not found (HTTP 404). Verify THINGSPEAK_CHANNEL_ID and ensure private channels include THINGSPEAK_READ_API_KEY.';
      } else if (response.status === 401 || response.status === 403) {
        friendlyError =
          'Access denied by ThingSpeak (HTTP 401/403). Add a valid THINGSPEAK_READ_API_KEY for private channels.';
      } else if (response.status === 429) {
        friendlyError =
          'ThingSpeak rate limit reached (HTTP 429). Retrying automatically on next poll cycle.';
      }

      return {
        configured: true,
        connected: false,
        channelIdMasked: maskChannelId(config.channelId),
        isPrivateKeyConfigured: Boolean(config.readApiKey),
        fetchedAt,
        range,
        channel: null,
        feeds: [],
        latest: null,
        evaluation: evaluateOverallReading(null, thresholds),
        thresholds,
        error: friendlyError,
      };
    }

    const raw = (await response.json()) as RawThingSpeakPayload;

    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.feeds)) {
      return {
        configured: true,
        connected: false,
        channelIdMasked: maskChannelId(config.channelId),
        isPrivateKeyConfigured: Boolean(config.readApiKey),
        fetchedAt,
        range,
        channel: null,
        feeds: [],
        latest: null,
        evaluation: evaluateOverallReading(null, thresholds),
        thresholds,
        error: 'Received an unexpected payload structure from ThingSpeak API.',
      };
    }

    const channel: ThingSpeakChannelInfo | null = raw.channel
      ? {
          id: Number(raw.channel.id ?? config.channelId),
          name: String(raw.channel.name ?? `Channel ${config.channelId}`),
          description: String(raw.channel.description ?? ''),
          field1: String(raw.channel.field1 ?? 'pH'),
          field2: String(raw.channel.field2 ?? 'Temperature (°C)'),
          field3: String(raw.channel.field3 ?? 'Turbidity'),
          field4: String(raw.channel.field4 ?? 'TDS (ppm)'),
          updatedAt: raw.channel.updated_at ?? null,
          lastEntryId:
            typeof raw.channel.last_entry_id === 'number'
              ? raw.channel.last_entry_id
              : null,
        }
      : null;

    const feeds: SensorReadingPoint[] = raw.feeds
      .map((item, idx) => {
        const createdAt = item.created_at ?? '';
        const parsedTime = Date.parse(createdAt);
        const turbidityRaw = parseNumericField(item.field3, 0, 4095);
        return {
          entryId: typeof item.entry_id === 'number' ? item.entry_id : idx + 1,
          createdAt,
          timestampMs: Number.isFinite(parsedTime) ? parsedTime : 0,
          ph: parseNumericField(item.field1, 0, 14),
          temperature: parseNumericField(item.field2, -20, 100),
          turbidityRaw,
          turbidityNtu: convertAdcToNtu(turbidityRaw, thresholds),
          tds: parseNumericField(item.field4, 0, 10000),
        };
      })
      .filter((point) => point.timestampMs > 0)
      .sort((a, b) => a.timestampMs - b.timestampMs);

    const latest = feeds.length > 0 ? feeds[feeds.length - 1] : null;
    const evaluation = evaluateOverallReading(latest, thresholds);

    return {
      configured: true,
      connected: true,
      channelIdMasked: maskChannelId(config.channelId),
      isPrivateKeyConfigured: Boolean(config.readApiKey),
      fetchedAt,
      range,
      channel,
      feeds,
      latest,
      evaluation,
      thresholds,
      error:
        feeds.length === 0
          ? `Connected to ThingSpeak channel, but no entries were found for the selected time window (${range}).`
          : null,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.name === 'TimeoutError'
        ? 'ThingSpeak API request timed out after 10 seconds.'
        : 'Unable to reach ThingSpeak REST API. Check network connectivity and server configuration.';

    return {
      configured: true,
      connected: false,
      channelIdMasked: maskChannelId(config.channelId),
      isPrivateKeyConfigured: Boolean(config.readApiKey),
      fetchedAt,
      range,
      channel: null,
      feeds: [],
      latest: null,
      evaluation: evaluateOverallReading(null, thresholds),
      thresholds,
      error: message,
    };
  }
}
