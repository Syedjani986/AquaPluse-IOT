import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { OverallEvaluation, ThingSpeakChannelInfo } from '../shared/waterQuality';

interface OverallStatusBannerProps {
  evaluation: OverallEvaluation;
  channel: ThingSpeakChannelInfo | null;
  lastReadingAt: string | null;
  isConnected: boolean;
  isConfigured: boolean;
  error: string | null;
  onNavigateAlerts: () => void;
  onNavigateAbout: () => void;
}

export function OverallStatusBanner({
  evaluation,
  channel,
  lastReadingAt,
  isConnected,
  isConfigured,
  error,
  onNavigateAlerts,
  onNavigateAbout,
}: OverallStatusBannerProps) {
  const status = evaluation.overallStatus;

  const statusMeta =
    status === 'Normal readings'
      ? {
          icon: CheckCircle2,
          iconColor: 'text-emerald-400',
          titleColor: 'text-emerald-300',
          surfaceBorder: 'border-emerald-500/25',
        }
      : status === 'Abnormal readings detected'
        ? {
            icon: AlertTriangle,
            iconColor: 'text-amber-400',
            titleColor: 'text-amber-300',
            surfaceBorder: 'border-amber-500/30',
          }
        : {
            icon: ShieldAlert,
            iconColor: 'text-slate-300',
            titleColor: 'text-slate-200',
            surfaceBorder: 'border-slate-700/80',
          };

  const StatusIcon = statusMeta.icon;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      aria-label="Overall water quality monitoring status"
      className={`glass-surface rounded-xl p-6 ${statusMeta.surfaceBorder}`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Overall Water Quality Status</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {channel ? `${channel.name} (#${channel.id})` : 'ThingSpeak Channel'}
            </span>
            {lastReadingAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Last sample {new Date(lastReadingAt).toLocaleString()}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <StatusIcon className={`h-6 w-6 shrink-0 ${statusMeta.iconColor}`} />
            <h2 className={`font-display text-2xl font-bold tracking-tight ${statusMeta.titleColor}`}>
              {status}
            </h2>
          </div>

          <p className="text-sm leading-relaxed text-slate-300">
            {error && !isConnected ? error : evaluation.summaryText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {status === 'Abnormal readings detected' && (
            <button
              type="button"
              onClick={onNavigateAlerts}
              className="px-4 py-2.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs font-semibold hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Inspect Active Alerts
            </button>
          )}
          {!isConfigured && (
            <button
              type="button"
              onClick={onNavigateAbout}
              className="px-4 py-2.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              View Setup Guide
            </button>
          )}
        </div>
      </div>

      {/* Explicit non-potability scientific boundary notice */}
      <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-start gap-2.5 text-xs text-slate-400">
        <Info className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
        <p className="leading-relaxed">{evaluation.disclaimer}</p>
      </div>
    </motion.section>
  );
}
