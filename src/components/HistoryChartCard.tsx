import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface AnalyticsChartPoint {
  timeLabel: string;
  fullTime: string;
  value: number | null;
}

interface ReferenceBound {
  value: number;
  label: string;
  color: string;
}

interface HistoryChartCardProps {
  title: string;
  subtitle: string;
  unit: string;
  strokeColor: string;
  data: AnalyticsChartPoint[];
  referenceLines?: ReferenceBound[];
  loading: boolean;
}

export function HistoryChartCard({
  title,
  subtitle,
  unit,
  strokeColor,
  data,
  referenceLines = [],
  loading,
}: HistoryChartCardProps) {
  const numericValues = data
    .map((d) => d.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const minVal = numericValues.length > 0 ? Math.min(...numericValues) : null;
  const maxVal = numericValues.length > 0 ? Math.max(...numericValues) : null;
  const avgVal =
    numericValues.length > 0
      ? numericValues.reduce((sum, v) => sum + v, 0) / numericValues.length
      : null;

  const formatStat = (v: number | null): string => {
    if (v === null) return '--';
    return unit === 'pH' ? v.toFixed(2) : unit === '°C' || unit === 'NTU' ? v.toFixed(1) : Math.round(v).toString();
  };

  return (
    <section className="glass-surface rounded-xl p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-100">{title}</h3>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-400">
          <span>
            Min: <strong className="text-slate-200">{formatStat(minVal)}</strong> {unit}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Avg: <strong className="text-emerald-300">{formatStat(avgVal)}</strong> {unit}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Max: <strong className="text-slate-200">{formatStat(maxVal)}</strong> {unit}
          </span>
        </div>
      </div>

      <div className="h-64 w-full">
        {numericValues.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.09)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="timeLabel"
                tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                axisLine={{ stroke: 'rgba(148,163,184,0.18)' }}
                tickLine={false}
                minTickGap={32}
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0a1428',
                  borderColor: 'rgba(148,163,184,0.25)',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontFamily: 'JetBrains Mono',
                  color: '#f1f5f9',
                }}
                labelFormatter={(_label, payload) => {
                  const first = payload?.[0]?.payload as AnalyticsChartPoint | undefined;
                  return first?.fullTime ?? '';
                }}
                formatter={(val: unknown) => [
                  val !== null && val !== undefined ? `${val} ${unit}` : 'Missing sample',
                  title,
                ]}
              />
              {referenceLines.map((ref) => (
                <ReferenceLine
                  key={ref.label}
                  y={ref.value}
                  stroke={ref.color}
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                  label={{
                    value: ref.label,
                    position: 'insideTopRight',
                    fill: ref.color,
                    fontSize: 10,
                    fontFamily: 'JetBrains Mono',
                  }}
                />
              ))}
              <Line
                type="monotone"
                dataKey="value"
                stroke={strokeColor}
                strokeWidth={2.25}
                dot={numericValues.length <= 24 ? { r: 2.5, fill: strokeColor } : false}
                activeDot={{ r: 5, fill: strokeColor, stroke: '#060d1a', strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-800 text-center px-4">
            <p className="text-sm font-medium text-slate-300">
              {loading ? 'Fetching historical ThingSpeak entries...' : 'No measurements in this time window'}
            </p>
            <p className="text-xs text-slate-500 max-w-md">
              Verify that your ESP32 is publishing readings to ThingSpeak and try selecting a wider range (e.g., 24 Hours or 7 Days).
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
