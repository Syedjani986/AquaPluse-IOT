import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  XOctagon,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ComponentType } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SensorEvaluation, Severity } from '../shared/waterQuality';

export interface MiniChartPoint {
  timeLabel: string;
  fullTime: string;
  value: number | null;
}

interface SensorCardProps {
  evaluation: SensorEvaluation;
  fieldLabel: string;
  icon: ComponentType<{ className?: string }>;
  strokeColor: string;
  chartData: MiniChartPoint[];
  lastTimestamp: string | null;
  loading: boolean;
  index: number;
  headerAction?: React.ReactNode;
}

function getSeverityVisuals(severity: Severity): {
  textClass: string;
  Icon: ComponentType<{ className?: string }>;
} {
  switch (severity) {
    case 'Normal':
      return { textClass: 'text-emerald-400', Icon: CheckCircle2 };
    case 'Warning':
      return { textClass: 'text-amber-400', Icon: AlertTriangle };
    case 'Critical':
      return { textClass: 'text-rose-400', Icon: XOctagon };
    default:
      return { textClass: 'text-slate-400', Icon: HelpCircle };
  }
}

export function SensorCard({
  evaluation,
  fieldLabel,
  icon: SensorIcon,
  strokeColor,
  chartData,
  lastTimestamp,
  loading,
  index,
  headerAction,
}: SensorCardProps) {
  const { textClass, Icon: SeverityIcon } = getSeverityVisuals(evaluation.severity);
  const validPoints = chartData.filter((pt) => pt.value !== null);

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: index * 0.05 }}
      className="glass-surface rounded-xl p-6 flex flex-col justify-between gap-5 transition-colors hover:border-slate-700/80"
    >
      {/* Top Row: Sensor Identity & Field Metadata */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{fieldLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{evaluation.rangeText}</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-slate-100 truncate">
            {evaluation.name}
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {headerAction}
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900/90 border border-slate-800 text-emerald-400">
            <SensorIcon className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Primary Numeric Readout + Text/Icon Classification */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        {loading && evaluation.value === null ? (
          <div className="h-11 w-32 rounded-md bg-slate-800/70 animate-pulse" />
        ) : (
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono tabular-nums text-4xl font-bold tracking-tight text-slate-50">
              {evaluation.formattedValue}
            </span>
            <span className="font-mono text-sm font-medium text-slate-400">
              {evaluation.unit}
            </span>
          </div>
        )}

        <div className="text-right space-y-0.5">
          <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${textClass}`}>
            <SeverityIcon className="h-4 w-4 shrink-0" />
            <span>{evaluation.classification}</span>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500">
            Severity: {evaluation.severity}
          </div>
        </div>
      </div>

      {/* Historical Line Chart */}
      <div className="h-36 w-full pt-2 border-t border-slate-800/70">
        {validPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="timeLabel"
                tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0a1428',
                  borderColor: 'rgba(148,163,184,0.2)',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontFamily: 'JetBrains Mono',
                  color: '#f1f5f9',
                }}
                labelFormatter={(_label, payload) => {
                  const first = payload?.[0]?.payload as MiniChartPoint | undefined;
                  return first?.fullTime ?? '';
                }}
                formatter={(val: unknown) => [
                  val !== null && val !== undefined ? `${val} ${evaluation.unit}` : 'Missing',
                  evaluation.name,
                ]}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke={strokeColor}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: strokeColor, stroke: '#060d1a', strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-500 font-mono">
            {loading ? 'Loading ThingSpeak feed...' : 'No historical samples available'}
          </div>
        )}
      </div>

      {/* Concise Status Explanation & Timestamp */}
      <div className="flex flex-col gap-1 text-xs text-slate-400">
        <p className="leading-relaxed text-slate-300">{evaluation.detail}</p>
        <div className="font-mono tabular-nums text-slate-500">
          {lastTimestamp
            ? `Updated ${new Date(lastTimestamp).toLocaleTimeString()}`
            : 'Awaiting ThingSpeak sample'}
        </div>
      </div>
    </motion.article>
  );
}
