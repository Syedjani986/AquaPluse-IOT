import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { HistoryChartCard, type AnalyticsChartPoint } from '../components/HistoryChartCard';
import { fetchThingSpeakFeeds } from '../services/waterApi';
import type {
  SensorThresholds,
  ThingSpeakFeedResponse,
  TimeRangeKey,
} from '../shared/waterQuality';

const TIME_RANGES: Array<{ key: TimeRangeKey; label: string }> = [
  { key: '1h', label: 'Last 1 Hour' },
  { key: '6h', label: 'Last 6 Hours' },
  { key: '24h', label: 'Last 24 Hours' },
  { key: '7d', label: 'Last 7 Days' },
];

interface AnalyticsPageProps {
  fallbackThresholds?: SensorThresholds;
}

function formatAxisLabel(iso: string, range: TimeRangeKey): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (range === '7d') {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AnalyticsPage({ fallbackThresholds }: AnalyticsPageProps) {
  const [range, setRange] = useState<TimeRangeKey>('24h');
  const [data, setData] = useState<ThingSpeakFeedResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const loadRange = async (selectedRange: TimeRangeKey) => {
    setLoading(true);
    setFetchError(null);
    try {
      const response = await fetchThingSpeakFeeds(selectedRange);
      setData(response);
      if (response.error && !response.connected) {
        setFetchError(response.error);
      }
    } catch (err: unknown) {
      setFetchError(err instanceof Error ? err.message : 'Unable to load ThingSpeak history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRange(range);
  }, [range]);

  const feeds = data?.feeds ?? [];
  const thresholds = data?.thresholds ?? fallbackThresholds;
  const turbidityMode = thresholds?.turbidityMode ?? 'adc';

  const buildSeries = (
    pick: (pt: ThingSpeakFeedResponse['feeds'][number]) => number | null
  ): AnalyticsChartPoint[] =>
    feeds.map((pt) => ({
      timeLabel: formatAxisLabel(pt.createdAt, range),
      fullTime: new Date(pt.createdAt).toLocaleString(),
      value: pick(pt),
    }));

  return (
    <div className="space-y-6">
      {/* Toolbar: Time Range Segmented Filter + Sample Metadata */}
      <div className="glass-surface rounded-xl p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-50">
            Historical Sensor Analytics
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Interactive time-series trends queried directly from ThingSpeak Channel Read API
            {data?.connected ? ` · ${feeds.length} samples in window` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Analytics time range"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800"
          >
            {TIME_RANGES.map((item) => {
              const active = range === item.key;
              return (
                <button
                  key={item.key}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setRange(item.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    active
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void loadRange(range)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200 hover:border-slate-700 hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Reload</span>
          </button>
        </div>
      </div>

      {fetchError && (
        <div className="glass-surface rounded-xl p-4 border-amber-500/30 text-sm text-amber-200">
          {fetchError}
        </div>
      )}

      {/* Four Separate Interactive Sensor Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <HistoryChartCard
          title="1. pH Variations"
          subtitle={`Field 1 · Configured normal band ${thresholds?.phMin ?? 6.5}–${thresholds?.phMax ?? 8.5} pH`}
          unit="pH"
          strokeColor="#10b981"
          data={buildSeries((pt) => pt.ph)}
          referenceLines={
            thresholds
              ? [
                  { value: thresholds.phMin, label: `Min ${thresholds.phMin}`, color: '#10b981' },
                  { value: thresholds.phMax, label: `Max ${thresholds.phMax}`, color: '#10b981' },
                ]
              : []
          }
          loading={loading}
        />

        <HistoryChartCard
          title="2. Temperature Variations"
          subtitle={`Field 2 · Normal operating range ${thresholds?.tempCoolThreshold ?? 15}–${thresholds?.tempHotThreshold ?? 30} °C`}
          unit="°C"
          strokeColor="#38bdf8"
          data={buildSeries((pt) => pt.temperature)}
          referenceLines={
            thresholds
              ? [
                  {
                    value: thresholds.tempCoolThreshold,
                    label: `Cool ${thresholds.tempCoolThreshold}°C`,
                    color: '#38bdf8',
                  },
                  {
                    value: thresholds.tempHotThreshold,
                    label: `Hot ${thresholds.tempHotThreshold}°C`,
                    color: '#f59e0b',
                  },
                ]
              : []
          }
          loading={loading}
        />

        <HistoryChartCard
          title="3. Turbidity Variations"
          subtitle={
            turbidityMode === 'ntu'
              ? `Field 3 (Calibrated NTU) · Clear ≤ ${thresholds?.turbidityNtuThreshold ?? 5} NTU`
              : `Field 3 (Raw ESP32 ADC) · Threshold ${thresholds?.turbidityAdcThreshold ?? 2000} ADC`
          }
          unit={turbidityMode === 'ntu' ? 'NTU' : 'ADC'}
          strokeColor="#f59e0b"
          data={buildSeries((pt) =>
            turbidityMode === 'ntu' ? pt.turbidityNtu : pt.turbidityRaw
          )}
          referenceLines={
            thresholds
              ? [
                  {
                    value:
                      turbidityMode === 'ntu'
                        ? thresholds.turbidityNtuThreshold
                        : thresholds.turbidityAdcThreshold,
                    label:
                      turbidityMode === 'ntu'
                        ? `Limit ${thresholds.turbidityNtuThreshold} NTU`
                        : `Threshold ${thresholds.turbidityAdcThreshold}`,
                    color: '#f59e0b',
                  },
                ]
              : []
          }
          loading={loading}
        />

        <HistoryChartCard
          title="4. TDS Variations"
          subtitle={`Field 4 · Good threshold ≤ ${thresholds?.tdsGoodMax ?? 500} ppm`}
          unit="ppm"
          strokeColor="#34d399"
          data={buildSeries((pt) => pt.tds)}
          referenceLines={
            thresholds
              ? [
                  {
                    value: thresholds.tdsGoodMax,
                    label: `Good Max ${thresholds.tdsGoodMax} ppm`,
                    color: '#10b981',
                  },
                  {
                    value: thresholds.tdsCriticalMax,
                    label: `Critical ${thresholds.tdsCriticalMax} ppm`,
                    color: '#f43f5e',
                  },
                ]
              : []
          }
          loading={loading}
        />
      </div>
    </div>
  );
}
