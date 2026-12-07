import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Mail,
  Save,
  Send,
  SlidersHorizontal,
  XOctagon,
} from 'lucide-react';
import {
  sendHourlySummaryNow,
  sendTestAlertEmail,
  updateHourlyReportSchedule,
  updateThresholds,
} from '../services/waterApi';
import type {
  AlertsPayload,
  SensorThresholds,
  Severity,
} from '../shared/waterQuality';

interface AlertsPageProps {
  alertsData: AlertsPayload | null;
  onThresholdsUpdated: (updated: SensorThresholds) => void;
  onRefreshAlerts: () => Promise<void>;
}

type SeverityFilter = 'All' | 'Critical' | 'Warning' | 'Normal';

export function AlertsPage({
  alertsData,
  onThresholdsUpdated,
  onRefreshAlerts,
}: AlertsPageProps) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('All');
  const [draftThresholds, setDraftThresholds] = useState<SensorThresholds | null>(
    alertsData?.thresholds ?? null
  );
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [testingEmail, setTestingEmail] = useState(false);
  const [sendingHourly, setSendingHourly] = useState(false);
  const [togglingHourly, setTogglingHourly] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const currentThresholds = draftThresholds ?? alertsData?.thresholds ?? null;

  const handleFieldChange = <K extends keyof SensorThresholds>(
    key: K,
    value: SensorThresholds[K]
  ) => {
    if (!currentThresholds) return;
    setDraftThresholds({
      ...currentThresholds,
      [key]: value,
    });
    setSaveMessage(null);
  };

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentThresholds) return;
    setSavingThresholds(true);
    setSaveMessage(null);
    try {
      const res = await updateThresholds(currentThresholds);
      setDraftThresholds(res.thresholds);
      onThresholdsUpdated(res.thresholds);
      await onRefreshAlerts();
      setSaveMessage('Project thresholds and calibration settings saved.');
    } catch (err: unknown) {
      setSaveMessage(
        err instanceof Error ? err.message : 'Unable to save threshold settings.'
      );
    } finally {
      setSavingThresholds(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    setEmailFeedback(null);
    try {
      const result = await sendTestAlertEmail();
      setEmailFeedback({ ok: result.ok, text: result.message });
    } catch (err: unknown) {
      setEmailFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Test email request failed.',
      });
    } finally {
      setTestingEmail(false);
    }
  };

  const handleSendHourlyNow = async () => {
    setSendingHourly(true);
    setEmailFeedback(null);
    try {
      const result = await sendHourlySummaryNow();
      setEmailFeedback({ ok: result.ok, text: result.message });
      await onRefreshAlerts();
    } catch (err: unknown) {
      setEmailFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Hourly summary request failed.',
      });
    } finally {
      setSendingHourly(false);
    }
  };

  const handleToggleHourly = async () => {
    const currentlyEnabled = alertsData?.hourlyReport.enabled ?? true;
    setTogglingHourly(true);
    setEmailFeedback(null);
    try {
      await updateHourlyReportSchedule(!currentlyEnabled);
      await onRefreshAlerts();
    } catch (err: unknown) {
      setEmailFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to update hourly schedule.',
      });
    } finally {
      setTogglingHourly(false);
    }
  };

  const history = alertsData?.history ?? [];
  const filteredHistory =
    severityFilter === 'All'
      ? history
      : history.filter((item) => item.severity === severityFilter);

  const activeIncidents = alertsData?.activeIncidents ?? [];

  const renderSeverityLabel = (severity: Severity) => {
    if (severity === 'Critical') {
      return (
        <span className="inline-flex items-center gap-1.5 text-rose-400 font-semibold">
          <XOctagon className="h-3.5 w-3.5 shrink-0" />
          Critical
        </span>
      );
    }
    if (severity === 'Warning') {
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Warning
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Normal
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top 2-Column Split: Active Incidents & Gmail SMTP Alert Engine */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Active Abnormal Conditions */}
        <section className="xl:col-span-7 glass-surface rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-50">
                  Active Abnormal Conditions
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tracked continuously with server-side duplicate email suppression
                </p>
              </div>
              <div className="font-mono tabular-nums text-xs text-slate-400">
                {activeIncidents.length} active
              </div>
            </div>

            {activeIncidents.length > 0 ? (
              <div className="divide-y divide-slate-800/80">
                {activeIncidents.map((incident) => (
                  <div
                    key={incident.sensorKey}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        {renderSeverityLabel(incident.severity)}
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-semibold text-slate-100">
                          {incident.sensorName}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {incident.latestValue} ({incident.classification})
                        </span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-400">
                        First detected {new Date(incident.firstDetectedAt).toLocaleString()} ·{' '}
                        {incident.consecutiveReadings} consecutive reading(s)
                      </div>
                    </div>
                    <div className="text-xs font-mono text-slate-400 shrink-0">
                      {incident.lastEmailSentAt
                        ? `Emailed ${new Date(incident.lastEmailSentAt).toLocaleTimeString()}`
                        : 'Email pending SMTP setup'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-slate-800/80 bg-slate-900/40 p-5 flex items-center gap-3 text-sm text-slate-300">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                <span>
                  No ongoing abnormal sensor conditions detected. Alerts trigger automatically when live ThingSpeak values exceed configured thresholds.
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Automated Gmail Notification Architecture */}
        <section className="xl:col-span-5 glass-surface rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Mail className="h-5 w-5 text-emerald-400" />
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  Automated Gmail Alerts
                </h3>
              </div>
              <span
                className={`text-xs font-mono ${
                  alertsData?.emailConfigured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {alertsData?.emailConfigured
                  ? alertsData.emailTransport
                  : 'Awaiting Env Vars'}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              Dispatches secure backend notifications via HTTPS (Resend / Gmail Relay) or Gmail SMTP when pH, temperature, turbidity, or TDS crosses Warning or Critical thresholds. Duplicate emails for the same ongoing condition are suppressed until severity escalates, resolves, or the{' '}
              <span className="font-mono text-slate-100">
                {alertsData?.cooldownMinutes ?? 60}-minute
              </span>{' '}
              cooldown expires.
            </p>

            <div className="pt-2 border-t border-slate-800/80 space-y-2 text-xs font-mono text-slate-400">
              <div>
                Recipient:{' '}
                <span className="text-slate-200">
                  {alertsData?.recipientMasked ?? 'Not configured (ALERT_RECIPIENT_EMAIL)'}
                </span>
              </div>
              <div>
                Transport:{' '}
                <span className="text-slate-300">
                  {alertsData?.emailTransport ?? 'Not Configured'}
                </span>
              </div>
            </div>

            {/* Scheduled 1-Hour Water Quality Summary Control */}
            <div className="pt-3 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>Every 1 Hour Summary Email</span>
                </div>
                <button
                  type="button"
                  disabled={togglingHourly}
                  onClick={() => void handleToggleHourly()}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    alertsData?.hourlyReport.enabled
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {alertsData?.hourlyReport.enabled ? 'Active (1h)' : 'Paused'}
                </button>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 space-y-0.5">
                {alertsData?.hourlyReport.nextScheduledAt && (
                  <div>
                    Next scheduled:{' '}
                    <span className="text-slate-200">
                      {new Date(alertsData.hourlyReport.nextScheduledAt).toLocaleTimeString()}
                    </span>
                  </div>
                )}
                {alertsData?.hourlyReport.lastSentAt && (
                  <div>
                    Last sent:{' '}
                    <span className="text-emerald-300">
                      {new Date(alertsData.hourlyReport.lastSentAt).toLocaleTimeString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={sendingHourly}
                onClick={() => void handleSendHourlyNow()}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{sendingHourly ? 'Sending...' : 'Send Hourly Report'}</span>
              </button>

              <button
                type="button"
                disabled={testingEmail}
                onClick={() => void handleTestEmail()}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-100 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{testingEmail ? 'Sending...' : 'Send Test Email'}</span>
              </button>
            </div>

            {emailFeedback && (
              <p
                className={`text-xs leading-relaxed ${
                  emailFeedback.ok ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {emailFeedback.text}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Alert History Log */}
      <section className="glass-surface rounded-xl overflow-hidden">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between px-6 py-4 border-b border-slate-800/80">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-100">
              Alert & Notification History
            </h3>
            <p className="text-xs text-slate-400">
              Recorded threshold excursions, recovery events, and duplicate suppression logs
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter alerts by severity"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800"
          >
            {(['All', 'Critical', 'Warning', 'Normal'] as SeverityFilter[]).map((sev) => (
              <button
                key={sev}
                role="tab"
                aria-selected={severityFilter === sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  severityFilter === sev
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400 bg-slate-900/40">
                <th className="py-3 px-6 font-medium">Severity</th>
                <th className="py-3 px-4 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium">Sensor</th>
                <th className="py-3 px-4 font-medium text-right">Reading</th>
                <th className="py-3 px-4 font-medium">Condition</th>
                <th className="py-3 px-6 font-medium">Email Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs">
              {filteredHistory.length > 0 ? (
                filteredHistory.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      {renderSeverityLabel(evt.severity)}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {new Date(evt.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-slate-100 font-medium whitespace-nowrap">
                      {evt.sensorName}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-right text-slate-100 whitespace-nowrap">
                      {evt.measuredValue}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 max-w-xs">
                      <div className="font-medium text-slate-200">{evt.classification}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{evt.message}</div>
                    </td>
                    <td className="py-3.5 px-6 text-slate-400 max-w-xs">
                      <div className="font-mono text-[11px] text-slate-300">
                        {evt.emailStatus === 'sent'
                          ? 'Gmail Sent'
                          : evt.emailStatus === 'suppressed_duplicate'
                            ? 'Suppressed (Duplicate)'
                            : evt.emailStatus === 'smtp_not_configured'
                              ? 'SMTP Unconfigured'
                              : evt.emailStatus === 'failed'
                                ? 'Delivery Failed'
                                : 'Recovery Event'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{evt.emailNote}</div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-10 px-6 text-center text-slate-500 text-sm">
                    No alert events recorded for this filter yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Configurable Project Thresholds & Turbidity Calibration */}
      {currentThresholds && (
        <form onSubmit={(e) => void handleSaveThresholds(e)} className="glass-surface rounded-xl p-6 space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800/80 pb-4">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  Project Thresholds & Turbidity Calibration
                </h3>
                <p className="text-xs text-slate-400">
                  Deterministic limits used by dashboard status, alert triggers, and Gemini analysis grounding
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingThresholds}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingThresholds ? 'Saving...' : 'Save Thresholds'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
            {/* pH Thresholds */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-200">pH Range (Field 1)</h4>
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Normal Min (Acidic below)</span>
                <input
                  type="number"
                  step="0.1"
                  value={currentThresholds.phMin}
                  onChange={(e) => handleFieldChange('phMin', Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Normal Max (Basic above)</span>
                <input
                  type="number"
                  step="0.1"
                  value={currentThresholds.phMax}
                  onChange={(e) => handleFieldChange('phMax', Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            {/* Temperature Thresholds */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-200">Temperature °C (Field 2)</h4>
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Cool Below (°C)</span>
                <input
                  type="number"
                  step="0.5"
                  value={currentThresholds.tempCoolThreshold}
                  onChange={(e) =>
                    handleFieldChange('tempCoolThreshold', Number(e.target.value))
                  }
                  className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Hot Above (°C)</span>
                <input
                  type="number"
                  step="0.5"
                  value={currentThresholds.tempHotThreshold}
                  onChange={(e) =>
                    handleFieldChange('tempHotThreshold', Number(e.target.value))
                  }
                  className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            {/* Turbidity ADC / NTU Configuration */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-200">Turbidity (Field 3)</h4>
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Display & Evaluation Unit</span>
                <select
                  value={currentThresholds.turbidityMode}
                  onChange={(e) =>
                    handleFieldChange(
                      'turbidityMode',
                      e.target.value === 'ntu' ? 'ntu' : 'adc'
                    )
                  }
                  className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="adc">Raw ADC (0–4095)</option>
                  <option value="ntu">Calibrated NTU</option>
                </select>
              </label>

              {currentThresholds.turbidityMode === 'adc' ? (
                <>
                  <label className="block space-y-1 text-xs text-slate-400">
                    <span>ADC Clear/Dirty Threshold</span>
                    <input
                      type="number"
                      step="50"
                      value={currentThresholds.turbidityAdcThreshold}
                      onChange={(e) =>
                        handleFieldChange('turbidityAdcThreshold', Number(e.target.value))
                      }
                      className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-slate-400">
                    <span>Mark Dirty When ADC Is</span>
                    <select
                      value={currentThresholds.turbidityDirtyCondition}
                      onChange={(e) =>
                        handleFieldChange(
                          'turbidityDirtyCondition',
                          e.target.value === 'above' ? 'above' : 'below'
                        )
                      }
                      className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="below">Below Threshold (Standard Sensor)</option>
                      <option value="above">Above Threshold (Inverted)</option>
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <label className="block space-y-1 text-xs text-slate-400">
                    <span>NTU Clear Limit (≤ NTU)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={currentThresholds.turbidityNtuThreshold}
                      onChange={(e) =>
                        handleFieldChange('turbidityNtuThreshold', Number(e.target.value))
                      }
                      className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1 text-xs text-slate-400">
                      <span>Slope (m)</span>
                      <input
                        type="number"
                        step="0.001"
                        value={currentThresholds.turbidityCalibrationSlope}
                        onChange={(e) =>
                          handleFieldChange('turbidityCalibrationSlope', Number(e.target.value))
                        }
                        className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-slate-400">
                      <span>Offset (b)</span>
                      <input
                        type="number"
                        step="1"
                        value={currentThresholds.turbidityCalibrationOffset}
                        onChange={(e) =>
                          handleFieldChange('turbidityCalibrationOffset', Number(e.target.value))
                        }
                        className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                      />
                    </label>
                  </div>
                </>
              )}
            </div>

            {/* TDS Thresholds */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-200">TDS ppm (Field 4)</h4>
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Good Max Limit (ppm)</span>
                <input
                  type="number"
                  step="10"
                  value={currentThresholds.tdsGoodMax}
                  onChange={(e) => handleFieldChange('tdsGoodMax', Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Critical Alert Limit (ppm)</span>
                <input
                  type="number"
                  step="10"
                  value={currentThresholds.tdsCriticalMax}
                  onChange={(e) =>
                    handleFieldChange('tdsCriticalMax', Number(e.target.value))
                  }
                  className="w-full rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 font-mono text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>
          </div>

          {saveMessage && (
            <p className="text-xs text-emerald-300 font-medium">{saveMessage}</p>
          )}
        </form>
      )}
    </div>
  );
}
