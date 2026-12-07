import { useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ClipboardList,
  Info,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { requestAIWaterAnalysis } from '../services/waterApi';
import type { AIReportResult, ThingSpeakFeedResponse } from '../shared/waterQuality';

interface AIAnalysisPageProps {
  data: ThingSpeakFeedResponse | null;
}

export function AIAnalysisPage({ data }: AIAnalysisPageProps) {
  const [reports, setReports] = useState<AIReportResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const latest = data?.latest ?? null;
  const evaluation = data?.evaluation ?? null;
  const hasLiveReadings = Boolean(
    data?.connected &&
      latest &&
      (latest.ph !== null ||
        latest.temperature !== null ||
        latest.turbidityRaw !== null ||
        latest.tds !== null)
  );

  const handleAnalyze = async () => {
    if (!latest || !data) return;
    setAnalyzing(true);
    setError(null);

    try {
      const result = await requestAIWaterAnalysis({
        latest,
        recentSampleCount: data.feeds.length,
        channelName: data.channel?.name || 'ESP32 Water Quality Channel',
      });
      setReports((prev) => [result.report, ...prev].slice(0, 10));
      setSelectedIndex(0);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to complete Gemini water quality analysis.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const activeReport = reports[selectedIndex] ?? null;

  return (
    <div className="space-y-6">
      {/* Header & Analysis Trigger */}
      <section className="glass-surface rounded-xl p-6 space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs text-slate-400">
              Server-Side Gemini Analysis · Predefined Threshold Grounding
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-50">
              AI Water Quality Analysis
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Evaluates your live ESP32 pH, temperature, turbidity, and TDS readings against configured project thresholds, explains potential physical or sensor causes, and generates actionable maintenance recommendations.
            </p>
          </div>

          <button
            type="button"
            disabled={!hasLiveReadings || analyzing}
            onClick={() => void handleAnalyze()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 text-slate-950 text-sm font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing Readings...</span>
              </>
            ) : (
              <>
                <BrainCircuit className="h-4 w-4" />
                <span>Generate AI Report</span>
              </>
            )}
          </button>
        </div>

        {/* Live Telemetry Snapshot passed into Gemini */}
        {evaluation && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-800/80">
            {Object.values(evaluation.sensors).map((sensor) => (
              <div key={sensor.key} className="space-y-1">
                <div className="text-xs text-slate-400">{sensor.name}</div>
                <div className="font-mono tabular-nums text-xl font-bold text-slate-100">
                  {sensor.formattedValue}{' '}
                  <span className="text-xs font-normal text-slate-400">{sensor.unit}</span>
                </div>
                <div
                  className={`text-xs font-medium ${
                    sensor.severity === 'Normal'
                      ? 'text-emerald-400'
                      : sensor.severity === 'Warning'
                        ? 'text-amber-400'
                        : sensor.severity === 'Critical'
                          ? 'text-rose-400'
                          : 'text-slate-500'
                  }`}
                >
                  {sensor.classification} · {sensor.severity}
                </div>
              </div>
            ))}
          </div>
        )}

        {!hasLiveReadings && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 flex items-start gap-3 text-xs text-slate-300">
            <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <p className="leading-relaxed">
              Live ThingSpeak telemetry is required before generating an AI report. Configure{' '}
              <span className="font-mono text-slate-100">THINGSPEAK_CHANNEL_ID</span> on the server so your ESP32 readings stream into the dashboard without simulated placeholder data.
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-950/30 p-4 flex items-start gap-3 text-sm text-rose-200">
            <ShieldAlert className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
            <p>{error}</p>
          </div>
        )}
      </section>

      {/* Active AI Report Output */}
      {activeReport ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <article className="lg:col-span-8 glass-surface rounded-xl p-6 space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800/80 pb-4">
              <div>
                <div className="text-xs text-slate-400">
                  Deterministic Classification ·{' '}
                  <span className="text-emerald-300 font-medium">
                    {activeReport.deterministicStatus}
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold text-slate-50 mt-0.5">
                  Water Quality Diagnostic Report
                </h3>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-400">
                Sample {new Date(activeReport.readingTimestamp).toLocaleString()}
              </div>
            </div>

            {/* Overall Summary */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-slate-200">Executive Summary</h4>
              <p className="text-sm leading-relaxed text-slate-300">
                {activeReport.overallSummary}
              </p>
            </div>

            {/* Abnormal Findings */}
            <div className="space-y-3 pt-4 border-t border-slate-800/70">
              <h4 className="text-sm font-semibold text-slate-200">
                Abnormal & Missing Parameter Findings
              </h4>
              {activeReport.abnormalFindings.length > 0 ? (
                <div className="divide-y divide-slate-800/70">
                  {activeReport.abnormalFindings.map((finding, idx) => (
                    <div key={`${finding.parameter}-${idx}`} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                        <span className="font-semibold text-slate-100">{finding.parameter}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono tabular-nums text-amber-300">
                          {finding.measuredValue}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-xs text-slate-400">{finding.classification}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-300 pl-6">
                        {finding.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>No abnormal sensor deviations detected in this sample.</span>
                </div>
              )}
            </div>

            {/* Possible Causes */}
            <div className="space-y-3 pt-4 border-t border-slate-800/70">
              <h4 className="text-sm font-semibold text-slate-200">
                Potential Physical & Sensor Causes
              </h4>
              <ul className="space-y-2 text-sm text-slate-300 list-disc pl-5">
                {activeReport.possibleCauses.map((cause, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {cause}
                  </li>
                ))}
              </ul>
            </div>

            {/* Recommendations */}
            <div className="space-y-3 pt-4 border-t border-slate-800/70">
              <h4 className="text-sm font-semibold text-slate-200">
                Recommended Engineering Actions
              </h4>
              <div className="divide-y divide-slate-800/70">
                {activeReport.recommendations.map((rec, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center gap-2 text-sm">
                      <span
                        className={`font-mono text-xs font-semibold ${
                          rec.priority === 'High'
                            ? 'text-rose-400'
                            : rec.priority === 'Medium'
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                        }`}
                      >
                        {rec.priority} Priority
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="font-medium text-slate-100">{rec.action}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{rec.rationale}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Safety Boundary Notice */}
            <div className="pt-4 border-t border-slate-800/80 flex items-start gap-2.5 text-xs text-slate-400">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-slate-400" />
              <p className="leading-relaxed">{activeReport.thresholdAlignmentNote}</p>
            </div>
          </article>

          {/* Session Report History */}
          <aside className="lg:col-span-4 glass-surface rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-100">
                Session Reports
              </h3>
              <span className="font-mono tabular-nums text-xs text-slate-400">
                {reports.length} saved
              </span>
            </div>

            <div className="space-y-2">
              {reports.map((rep, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={rep.generatedAt}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`w-full text-left rounded-lg p-3 transition-colors border ${
                      isSelected
                        ? 'bg-emerald-500/12 border-emerald-500/30'
                        : 'bg-slate-900/40 border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-200 truncate">
                      {rep.deterministicStatus}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                      {new Date(rep.generatedAt).toLocaleTimeString()} ·{' '}
                      {rep.abnormalFindings.length} finding(s)
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      ) : (
        <section className="glass-surface rounded-xl p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-emerald-400">
            <ClipboardList className="h-6 w-6" />
          </div>
          <h3 className="font-display text-lg font-semibold text-slate-100">
            No AI Report Generated Yet
          </h3>
          <p className="text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
            Once live sensor values are streaming from ThingSpeak, click{' '}
            <strong className="text-slate-200">Generate AI Report</strong> to produce a threshold-grounded engineering diagnostic report via the server-side Gemini API.
          </p>
        </section>
      )}
    </div>
  );
}
