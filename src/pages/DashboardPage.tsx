import { Droplet, Eye, FlaskConical, Thermometer } from 'lucide-react';
import { OverallStatusBanner } from '../components/OverallStatusBanner';
import { SensorCard, type MiniChartPoint } from '../components/SensorCard';
import type {
  SensorThresholds,
  ThingSpeakFeedResponse,
  TurbidityMode,
} from '../shared/waterQuality';

interface DashboardPageProps {
  data: ThingSpeakFeedResponse | null;
  loading: boolean;
  onToggleTurbidityMode: (mode: TurbidityMode) => Promise<void>;
  onNavigateAlerts: () => void;
  onNavigateAbout: () => void;
  updatingMode: boolean;
}

function formatChartTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function DashboardPage({
  data,
  loading,
  onToggleTurbidityMode,
  onNavigateAlerts,
  onNavigateAbout,
  updatingMode,
}: DashboardPageProps) {
  const feeds = data?.feeds ?? [];
  const thresholds: SensorThresholds | undefined = data?.thresholds;
  const turbidityMode = thresholds?.turbidityMode ?? 'adc';

  const toSeries = (
    extractor: (pt: ThingSpeakFeedResponse['feeds'][number]) => number | null
  ): MiniChartPoint[] =>
    feeds.map((pt) => ({
      timeLabel: formatChartTime(pt.createdAt),
      fullTime: new Date(pt.createdAt).toLocaleString(),
      value: extractor(pt),
    }));

  const phSeries = toSeries((pt) => pt.ph);
  const tempSeries = toSeries((pt) => pt.temperature);
  const turbiditySeries = toSeries((pt) =>
    turbidityMode === 'ntu' ? pt.turbidityNtu : pt.turbidityRaw
  );
  const tdsSeries = toSeries((pt) => pt.tds);

  const lastTimestamp = data?.latest?.createdAt ?? null;

  return (
    <div className="space-y-6">
      {/* Overall Water Quality Status Banner */}
      {data && (
        <OverallStatusBanner
          evaluation={data.evaluation}
          channel={data.channel}
          lastReadingAt={lastTimestamp}
          isConnected={data.connected}
          isConfigured={data.configured}
          error={data.error}
          onNavigateAlerts={onNavigateAlerts}
          onNavigateAbout={onNavigateAbout}
        />
      )}

      {/* Four Large Primary Sensor Cards */}
      <section aria-label="Live sensor telemetry" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {data && (
          <>
            <SensorCard
              index={0}
              evaluation={data.evaluation.sensors.ph}
              fieldLabel={`Field 1 · ${data.channel?.field1 || 'pH'}`}
              icon={FlaskConical}
              strokeColor="#10b981"
              chartData={phSeries}
              lastTimestamp={lastTimestamp}
              loading={loading}
            />

            <SensorCard
              index={1}
              evaluation={data.evaluation.sensors.temperature}
              fieldLabel={`Field 2 · ${data.channel?.field2 || 'Temperature'}`}
              icon={Thermometer}
              strokeColor="#38bdf8"
              chartData={tempSeries}
              lastTimestamp={lastTimestamp}
              loading={loading}
            />

            <SensorCard
              index={2}
              evaluation={data.evaluation.sensors.turbidity}
              fieldLabel={`Field 3 · ${data.channel?.field3 || 'Turbidity'}`}
              icon={Eye}
              strokeColor="#f59e0b"
              chartData={turbiditySeries}
              lastTimestamp={lastTimestamp}
              loading={loading}
              headerAction={
                <div
                  role="group"
                  aria-label="Turbidity unit mode"
                  className="inline-flex items-center rounded-lg bg-slate-900/90 border border-slate-800 p-0.5"
                >
                  <button
                    type="button"
                    disabled={updatingMode}
                    onClick={() => void onToggleTurbidityMode('adc')}
                    className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      turbidityMode === 'adc'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    ADC
                  </button>
                  <button
                    type="button"
                    disabled={updatingMode}
                    onClick={() => void onToggleTurbidityMode('ntu')}
                    className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      turbidityMode === 'ntu'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    NTU
                  </button>
                </div>
              }
            />

            <SensorCard
              index={3}
              evaluation={data.evaluation.sensors.tds}
              fieldLabel={`Field 4 · ${data.channel?.field4 || 'TDS'}`}
              icon={Droplet}
              strokeColor="#34d399"
              chartData={tdsSeries}
              lastTimestamp={lastTimestamp}
              loading={loading}
            />
          </>
        )}
      </section>

      {/* Recent ThingSpeak Entries Table (clean high-density grid) */}
      <section className="glass-surface rounded-xl overflow-hidden">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-6 py-4 border-b border-slate-800/80">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Recent ThingSpeak Telemetry Log
            </h3>
            <p className="text-xs text-slate-400">
              Latest entries polled from ThingSpeak REST API (60-sample rolling window)
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            {feeds.length} samples loaded
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400 bg-slate-900/40">
                <th className="py-3 px-6 font-medium">Entry ID</th>
                <th className="py-3 px-4 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium text-right">pH (Field 1)</th>
                <th className="py-3 px-4 font-medium text-right">Temp °C (Field 2)</th>
                <th className="py-3 px-4 font-medium text-right">
                  Turbidity {turbidityMode === 'ntu' ? 'NTU' : 'ADC'} (Field 3)
                </th>
                <th className="py-3 px-6 font-medium text-right">TDS ppm (Field 4)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
              {feeds.length > 0 ? (
                [...feeds]
                  .reverse()
                  .slice(0, 8)
                  .map((row) => (
                    <tr
                      key={row.entryId}
                      className="hover:bg-slate-800/35 transition-colors text-slate-200"
                    >
                      <td className="py-3 px-6 text-slate-400">#{row.entryId}</td>
                      <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {row.ph !== null ? row.ph.toFixed(2) : '--'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {row.temperature !== null ? row.temperature.toFixed(1) : '--'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {turbidityMode === 'ntu'
                          ? row.turbidityNtu !== null
                            ? row.turbidityNtu.toFixed(1)
                            : '--'
                          : row.turbidityRaw !== null
                            ? Math.round(row.turbidityRaw)
                            : '--'}
                      </td>
                      <td className="py-3 px-6 text-right">
                        {row.tds !== null ? Math.round(row.tds) : '--'}
                      </td>
                    </tr>
                  ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-10 px-6 text-center text-slate-500 font-sans text-sm">
                    {loading
                      ? 'Polling ThingSpeak REST API...'
                      : 'No live ThingSpeak entries available. Set THINGSPEAK_CHANNEL_ID in server environment variables to stream ESP32 readings.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
