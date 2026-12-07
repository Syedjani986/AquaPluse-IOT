import nodemailer from 'nodemailer';
import {
  DEFAULT_THRESHOLDS,
  evaluateOverallReading,
  type ActiveIncident,
  type AlertEvent,
  type AlertsPayload,
  type HourlyReportStatus,
  type SensorEvaluation,
  type SensorKey,
  type SensorReadingPoint,
  type SensorThresholds,
  type ThingSpeakFeedResponse,
} from '../src/shared/waterQuality.ts';

const MAX_HISTORY_EVENTS = 200;
const HOURLY_INTERVAL_MINUTES = 60;

class WaterAlertManager {
  private thresholds: SensorThresholds = { ...DEFAULT_THRESHOLDS };
  private activeIncidents = new Map<SensorKey, ActiveIncident>();
  private history: AlertEvent[] = [];
  private lastProcessedEntryId: number | null = null;
  private hourlyEnabled = true;
  private lastHourlySentAt: string | null = null;
  private nextHourlyScheduledAt: string | null = new Date(
    Date.now() + HOURLY_INTERVAL_MINUTES * 60 * 1000
  ).toISOString();
  private lastHourlyStatus: HourlyReportStatus['lastStatus'] = 'idle';
  private lastHourlyMessage = 'Scheduled to send a water quality summary email every 1 hour.';

  public getThresholds(): SensorThresholds {
    return { ...this.thresholds };
  }

  public updateThresholds(partial: Partial<SensorThresholds>): SensorThresholds {
    const next: SensorThresholds = { ...this.thresholds };

    const clampNumber = (val: unknown, min: number, max: number, fallback: number): number => {
      if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
      return Math.min(max, Math.max(min, val));
    };

    next.phMin = clampNumber(partial.phMin, 0, 13.5, next.phMin);
    next.phMax = clampNumber(partial.phMax, next.phMin + 0.2, 14, next.phMax);
    next.phCriticalLow = clampNumber(partial.phCriticalLow, 0, next.phMin, next.phCriticalLow);
    next.phCriticalHigh = clampNumber(partial.phCriticalHigh, next.phMax, 14, next.phCriticalHigh);

    next.tempCoolThreshold = clampNumber(partial.tempCoolThreshold, -5, 45, next.tempCoolThreshold);
    next.tempHotThreshold = clampNumber(
      partial.tempHotThreshold,
      next.tempCoolThreshold + 1,
      80,
      next.tempHotThreshold
    );
    next.tempCriticalLow = clampNumber(
      partial.tempCriticalLow,
      -10,
      next.tempCoolThreshold,
      next.tempCriticalLow
    );
    next.tempCriticalHigh = clampNumber(
      partial.tempCriticalHigh,
      next.tempHotThreshold,
      90,
      next.tempCriticalHigh
    );

    if (partial.turbidityMode === 'adc' || partial.turbidityMode === 'ntu') {
      next.turbidityMode = partial.turbidityMode;
    }
    if (partial.turbidityDirtyCondition === 'below' || partial.turbidityDirtyCondition === 'above') {
      next.turbidityDirtyCondition = partial.turbidityDirtyCondition;
    }

    next.turbidityAdcThreshold = clampNumber(
      partial.turbidityAdcThreshold,
      100,
      4000,
      next.turbidityAdcThreshold
    );
    next.turbidityAdcCriticalMargin = clampNumber(
      partial.turbidityAdcCriticalMargin,
      50,
      2000,
      next.turbidityAdcCriticalMargin
    );
    next.turbidityNtuThreshold = clampNumber(
      partial.turbidityNtuThreshold,
      0.5,
      500,
      next.turbidityNtuThreshold
    );
    next.turbidityNtuCritical = clampNumber(
      partial.turbidityNtuCritical,
      next.turbidityNtuThreshold + 1,
      1000,
      next.turbidityNtuCritical
    );
    next.turbidityCalibrationSlope = clampNumber(
      partial.turbidityCalibrationSlope,
      -5,
      5,
      next.turbidityCalibrationSlope
    );
    next.turbidityCalibrationOffset = clampNumber(
      partial.turbidityCalibrationOffset,
      -500,
      2000,
      next.turbidityCalibrationOffset
    );

    next.tdsGoodMax = clampNumber(partial.tdsGoodMax, 50, 5000, next.tdsGoodMax);
    next.tdsCriticalMax = clampNumber(
      partial.tdsCriticalMax,
      next.tdsGoodMax + 50,
      10000,
      next.tdsCriticalMax
    );

    this.thresholds = next;
    return this.getThresholds();
  }

  private getCooldownMinutes(): number {
    const parsed = Number(process.env.ALERT_COOLDOWN_MINUTES ?? '60');
    return Number.isFinite(parsed) && parsed >= 5 ? parsed : 60;
  }

  private findEnvValue(candidates: string[]): string {
    const normalizedTargets = new Set(candidates.map((c) => c.toUpperCase()));
    for (const [key, value] of Object.entries(process.env)) {
      if (!value) continue;
      if (normalizedTargets.has(key.trim().toUpperCase())) {
        const trimmed = value.trim();
        if (trimmed) return trimmed;
      }
    }
    return '';
  }

  private validateAppsScriptWebhook(rawUrl: string): string | null {
    if (!rawUrl) return null;
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.protocol === 'https:' &&
        parsed.hostname === 'script.google.com' &&
        parsed.pathname.startsWith('/macros/s/')
      ) {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  public getGmailConfig(): {
    configured: boolean;
    transport: AlertsPayload['emailTransport'];
    hasUser: boolean;
    hasAppPassword: boolean;
    user: string;
    appPassword: string;
    recipient: string;
    resendApiKey: string;
    resendFrom: string;
    gmailWebhookUrl: string | null;
    gmailWebhookSecret: string;
  } {
    const user = this.findEnvValue(['GMAIL_USER', 'GMAIL_EMAIL', 'EMAIL_USER']);
    const rawPassword = this.findEnvValue([
      'GMAIL_APP_PASSWORD',
      'GMAIL_PASSWORD',
      'APP_PASSWORD',
    ]);
    // Google displays App Passwords in 4-char groups with spaces; strip spaces safely
    const appPassword = rawPassword.replace(/\s+/g, '');
    const recipient =
      this.findEnvValue(['ALERT_RECIPIENT_EMAIL', 'RECIPIENT_EMAIL', 'ALERT_EMAIL']) || user;

    const resendApiKey = this.findEnvValue(['RESEND_API_KEY']);
    const resendFrom =
      this.findEnvValue(['RESEND_FROM_EMAIL']) || 'AquaPulse IoT <onboarding@resend.dev>';
    const gmailWebhookUrl = this.validateAppsScriptWebhook(
      this.findEnvValue(['GMAIL_WEBHOOK_URL'])
    );
    const gmailWebhookSecret = this.findEnvValue(['GMAIL_WEBHOOK_SECRET']);

    const smtpReady = Boolean(user && appPassword && recipient);
    const resendReady = Boolean(resendApiKey && recipient);
    const webhookReady = Boolean(gmailWebhookUrl && recipient);

    let transport: AlertsPayload['emailTransport'] = 'Not Configured';
    if (resendReady) {
      transport = 'Resend HTTPS';
    } else if (webhookReady) {
      transport = 'Gmail HTTPS Relay';
    } else if (smtpReady) {
      transport = 'Gmail SMTP';
    }

    return {
      configured: resendReady || webhookReady || smtpReady,
      transport,
      hasUser: Boolean(user),
      hasAppPassword: Boolean(appPassword),
      user,
      appPassword,
      recipient,
      resendApiKey,
      resendFrom,
      gmailWebhookUrl,
      gmailWebhookSecret,
    };
  }

  private maskEmail(email: string): string | null {
    if (!email || !email.includes('@')) return null;
    const [local, domain] = email.split('@');
    const visible = local.length <= 2 ? local[0] ?? '*' : `${local.slice(0, 2)}***`;
    return `${visible}@${domain}`;
  }

  private pushHistory(event: AlertEvent): void {
    this.history.unshift(event);
    if (this.history.length > MAX_HISTORY_EVENTS) {
      this.history = this.history.slice(0, MAX_HISTORY_EVENTS);
    }
  }

  private async dispatchGmailNotification(subject: string, textBody: string): Promise<{
    status: AlertEvent['emailStatus'];
    note: string;
  }> {
    const cfg = this.getGmailConfig();
    if (!cfg.configured) {
      const missing: string[] = [];
      if (!cfg.recipient) missing.push('ALERT_RECIPIENT_EMAIL (or GMAIL_USER)');
      if (!cfg.resendApiKey && !cfg.gmailWebhookUrl && !cfg.hasAppPassword) {
        missing.push('RESEND_API_KEY (recommended on Render Free Tier) or GMAIL_APP_PASSWORD');
      }
      return {
        status: 'smtp_not_configured',
        note: `Missing ${missing.join(' and ')} on the server to enable automated email delivery.`,
      };
    }

    // Tier 1: Resend HTTPS API (Port 443 — works reliably on Render Free Tier)
    if (cfg.transport === 'Resend HTTPS') {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: cfg.resendFrom,
            to: [cfg.recipient],
            subject,
            text: textBody,
          }),
          signal: AbortSignal.timeout(12000),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { message?: string };
          return {
            status: 'failed',
            note: `Resend HTTPS delivery failed (HTTP ${res.status}): ${errJson.message || 'Check RESEND_API_KEY and recipient email.'}`,
          };
        }

        return {
          status: 'sent',
          note: `Email delivered via Resend HTTPS to ${this.maskEmail(cfg.recipient)}.`,
        };
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : 'HTTPS request error';
        return {
          status: 'failed',
          note: `Resend HTTPS delivery failed: ${reason}`,
        };
      }
    }

    // Tier 2: Google Apps Script Gmail HTTPS Relay (Port 443 — sends from your own Gmail on Render Free Tier)
    if (cfg.transport === 'Gmail HTTPS Relay' && cfg.gmailWebhookUrl) {
      try {
        const res = await fetch(cfg.gmailWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: cfg.recipient,
            subject,
            body: textBody,
            secret: cfg.gmailWebhookSecret || undefined,
          }),
          signal: AbortSignal.timeout(12000),
        });

        if (!res.ok) {
          return {
            status: 'failed',
            note: `Gmail HTTPS Relay returned HTTP ${res.status}. Verify your Google Apps Script Web App deployment.`,
          };
        }

        return {
          status: 'sent',
          note: `Email delivered via Gmail HTTPS Relay to ${this.maskEmail(cfg.recipient)}.`,
        };
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : 'Relay request error';
        return {
          status: 'failed',
          note: `Gmail HTTPS Relay failed: ${reason}`,
        };
      }
    }

    // Tier 3: Direct Gmail SMTP with fast 10s timeouts so it never hangs on blocked SMTP hosts
    try {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        requireTLS: true,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 10000,
        auth: {
          user: cfg.user,
          pass: cfg.appPassword,
        },
      });

      await transporter.sendMail({
        from: `"AquaPulse IoT Monitor" <${cfg.user}>`,
        to: cfg.recipient,
        subject,
        text: textBody,
      });

      return {
        status: 'sent',
        note: `Automated Gmail alert dispatched to ${this.maskEmail(cfg.recipient)}.`,
      };
    } catch (err: unknown) {
      const rawReason = err instanceof Error ? err.message : 'SMTP dispatch error';
      const isPortBlocked = /timeout|ETIMEDOUT|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH/i.test(
        rawReason
      );
      const hint = isPortBlocked
        ? ' Render Free Tier blocks outbound SMTP ports (25/465/587). Add RESEND_API_KEY (free at resend.com) or GMAIL_WEBHOOK_URL in Render Environment Variables to send emails over HTTPS port 443.'
        : '';
      return {
        status: 'failed',
        note: `Gmail SMTP delivery failed: ${rawReason}.${hint}`,
      };
    }
  }

  private getSensorPrecautions(sensorEval: SensorEvaluation): string[] {
    if (sensorEval.key === 'ph') {
      if (sensorEval.classification === 'Acidic') {
        return [
          'Avoid using this water until pH stabilizes back within the 6.5–8.5 range, as acidic water can corrode pipes and leach metals.',
          'Check the water source or storage tank for acidic runoff, CO2 buildup, or chemical contamination.',
          'Rinse the pH electrode gently with distilled water and re-verify calibration using pH 4.0 and 7.0 buffer solutions.',
        ];
      }
      if (sensorEval.classification === 'Basic') {
        return [
          'Inspect the water source for alkaline detergents, lime/mineral buildup, or chemical intrusion before use.',
          'Flush and re-sample the water chamber to confirm whether the alkaline shift is persistent.',
          'Verify pH electrode calibration using pH 7.0 and 10.0 buffer solutions to rule out probe drift.',
        ];
      }
    }

    if (sensorEval.key === 'temperature') {
      if (sensorEval.classification === 'Hot') {
        return [
          'Shade or insulate the water tank/pipe from direct sunlight or heat sources; elevated temperatures reduce dissolved oxygen and encourage microbial growth.',
          'Check for warm industrial/equipment discharge entering the monitored water line.',
          'Confirm the DS18B20 temperature probe is fully submerged and away from electronics heat.',
        ];
      }
      if (sensorEval.classification === 'Cool') {
        return [
          'Inspect for sudden cold water inflow or environmental temperature drops affecting the storage tank.',
          'Remember that cooler water temperatures can shift pH and TDS conductivity readings; verify ESP32 temperature compensation.',
          'Check the DS18B20 cable connection and waterproof seal for intermittent faults.',
        ];
      }
    }

    if (sensorEval.key === 'turbidity') {
      return [
        'Do not consume or use cloudy water without pre-filtration and proper disinfection, as suspended particles can shield microorganisms.',
        'Check the storage tank and intake for disturbed sediment, silt, rust, or algae growth, and clean/backwash sediment filters.',
        'Wipe the optical turbidity sensor lens clean of biofilm, air bubbles, or deposits and re-check the reading.',
      ];
    }

    if (sensorEval.key === 'tds') {
      return [
        'Elevated Total Dissolved Solids indicate high mineral, salt, or ionic concentration; inspect RO membranes or filtration cartridges for replacement.',
        'Check for saline intrusion, hard-water buildup, or chemical runoff into the monitored water supply.',
        'Rinse the TDS probe prongs with distilled water to remove mineral scaling and verify ESP32 calibration.',
      ];
    }

    return [
      'Inspect the ESP32 wiring and sensor probe connection for loose contacts or calibration drift.',
      'Re-sample the water source and cross-check readings with a calibrated reference meter before making operational decisions.',
    ];
  }

  private getHourlyPrecautions(evaluation: ReturnType<typeof evaluateOverallReading>): string[] {
    const precautions: string[] = [];

    if (evaluation.abnormalSensors.length > 0) {
      for (const sensor of evaluation.abnormalSensors) {
        const specific = this.getSensorPrecautions(sensor);
        precautions.push(`[${sensor.name} — ${sensor.classification}] ${specific[0]}`);
        if (specific[1]) {
          precautions.push(`[${sensor.name} — Inspection] ${specific[1]}`);
        }
      }
    } else if (evaluation.missingSensors.length > 0) {
      precautions.push(
        `Check ESP32 power, Wi-Fi connectivity, and probe wiring for missing channel(s): ${evaluation.missingSensors.join(', ')}.`
      );
      precautions.push(
        'Do not rely on incomplete telemetry alone; verify missing sensors before concluding water conditions are normal.'
      );
    } else {
      precautions.push(
        'All four monitored parameters are within configured project ranges. Continue routine monitoring and keep storage tanks covered and clean.'
      );
      precautions.push(
        'Rinse and inspect the pH, turbidity, and TDS probes weekly to prevent biofilm or mineral scaling from causing reading drift.'
      );
    }

    precautions.push(
      'Always use certified filtration/disinfection and laboratory microbiological testing before treating water as safe for drinking.'
    );

    return precautions;
  }

  public async processReading(point: SensorReadingPoint | null): Promise<void> {
    if (!point) return;
    if (this.lastProcessedEntryId === point.entryId) return;
    this.lastProcessedEntryId = point.entryId;

    const evaluation = evaluateOverallReading(point, this.thresholds);
    const nowIso = point.createdAt || new Date().toISOString();
    const cooldownMs = this.getCooldownMinutes() * 60 * 1000;

    const sensorKeys: SensorKey[] = ['ph', 'temperature', 'turbidity', 'tds'];

    for (const key of sensorKeys) {
      const sensorEval: SensorEvaluation = evaluation.sensors[key];
      const existing = this.activeIncidents.get(key);

      if (sensorEval.severity === 'Warning' || sensorEval.severity === 'Critical') {
        const measuredDisplay = `${sensorEval.formattedValue} ${sensorEval.unit}`;
        const isNewIncident = !existing;
        const isEscalated =
          Boolean(existing) &&
          existing?.severity === 'Warning' &&
          sensorEval.severity === 'Critical';
        const isCooldownElapsed =
          Boolean(existing?.lastEmailSentAt) &&
          Date.now() - Date.parse(existing!.lastEmailSentAt!) >= cooldownMs;

        const shouldSendEmail = isNewIncident || isEscalated || isCooldownElapsed;

        let emailStatus: AlertEvent['emailStatus'] = 'suppressed_duplicate';
        let emailNote = `Duplicate Gmail alert suppressed — continuing ${sensorEval.severity.toLowerCase()} condition (cooldown ${this.getCooldownMinutes()} min).`;

        if (shouldSendEmail) {
          const precautions = this.getSensorPrecautions(sensorEval);
          const subject = `[AquaPulse ${sensorEval.severity.toUpperCase()}] ${sensorEval.name}: ${sensorEval.classification} (${measuredDisplay})`;
          const body = [
            `AquaPulse IoT Water Quality Alert`,
            `-----------------------------------------`,
            `Sensor: ${sensorEval.name}`,
            `Measured Value: ${measuredDisplay}`,
            `Classification: ${sensorEval.classification}`,
            `Severity: ${sensorEval.severity}`,
            `Configured Range: ${sensorEval.rangeText}`,
            `Details: ${sensorEval.detail}`,
            `Reading Timestamp: ${nowIso}`,
            `ThingSpeak Entry ID: #${point.entryId}`,
            ``,
            `Recommended Precautions`,
            `-----------------------`,
            ...precautions.map((item, idx) => `${idx + 1}. ${item}`),
            ``,
            `Safety Notice: Alerts are evaluated strictly against configured project thresholds. These four sensors cannot detect bacteria, viruses, or heavy metals and do not determine drinking water potability.`,
          ].join('\n');

          const dispatch = await this.dispatchGmailNotification(subject, body);
          emailStatus = dispatch.status;
          emailNote = dispatch.note;
        }

        this.activeIncidents.set(key, {
          sensorKey: key,
          sensorName: sensorEval.name,
          severity: sensorEval.severity,
          classification: sensorEval.classification,
          firstDetectedAt: existing?.firstDetectedAt ?? nowIso,
          lastSeenAt: nowIso,
          lastEmailSentAt:
            emailStatus === 'sent'
              ? new Date().toISOString()
              : existing?.lastEmailSentAt ?? null,
          consecutiveReadings: (existing?.consecutiveReadings ?? 0) + 1,
          latestValue: measuredDisplay,
        });

        this.pushHistory({
          id: `${point.entryId}-${key}-${Date.now()}`,
          timestamp: nowIso,
          entryId: point.entryId,
          sensorKey: key,
          sensorName: sensorEval.name,
          measuredValue: measuredDisplay,
          thresholdRule: sensorEval.rangeText,
          classification: sensorEval.classification,
          severity: sensorEval.severity,
          message: sensorEval.detail,
          emailStatus,
          emailNote,
        });
      } else if (sensorEval.severity === 'Normal' && existing) {
        // Condition resolved back to Normal
        this.activeIncidents.delete(key);
        this.pushHistory({
          id: `${point.entryId}-${key}-resolved-${Date.now()}`,
          timestamp: nowIso,
          entryId: point.entryId,
          sensorKey: key,
          sensorName: sensorEval.name,
          measuredValue: `${sensorEval.formattedValue} ${sensorEval.unit}`,
          thresholdRule: sensorEval.rangeText,
          classification: `${sensorEval.classification} (Resolved)`,
          severity: 'Normal',
          message: `${sensorEval.name} returned to configured normal range (${sensorEval.rangeText}).`,
          emailStatus: 'not_applicable',
          emailNote: 'Active abnormal incident cleared; deduplication state reset.',
        });
      }
    }
  }

  public isHourlyReportEnabled(): boolean {
    return this.hourlyEnabled;
  }

  public setHourlyReportEnabled(enabled: boolean): HourlyReportStatus {
    this.hourlyEnabled = enabled;
    if (enabled) {
      this.nextHourlyScheduledAt = new Date(
        Date.now() + HOURLY_INTERVAL_MINUTES * 60 * 1000
      ).toISOString();
      this.lastHourlyMessage = 'Hourly Gmail notifications enabled (every 1 hour).';
    } else {
      this.nextHourlyScheduledAt = null;
      this.lastHourlyMessage = 'Hourly Gmail notifications paused.';
    }
    return this.getHourlyReportStatus();
  }

  public advanceNextHourlySchedule(): void {
    this.nextHourlyScheduledAt = this.hourlyEnabled
      ? new Date(Date.now() + HOURLY_INTERVAL_MINUTES * 60 * 1000).toISOString()
      : null;
  }

  public getHourlyReportStatus(): HourlyReportStatus {
    return {
      enabled: this.hourlyEnabled,
      intervalMinutes: HOURLY_INTERVAL_MINUTES,
      lastSentAt: this.lastHourlySentAt,
      nextScheduledAt: this.nextHourlyScheduledAt,
      lastStatus: this.lastHourlyStatus,
      lastMessage: this.lastHourlyMessage,
    };
  }

  public async sendHourlySummaryEmail(
    feedData: ThingSpeakFeedResponse
  ): Promise<{ ok: boolean; message: string }> {
    const nowIso = new Date().toISOString();
    const { evaluation, latest, feeds, channel, thresholds } = feedData;

    if (!feedData.connected || !latest) {
      this.lastHourlyStatus = 'no_data';
      this.lastHourlyMessage =
        feedData.error || 'Skipped hourly email: no live ThingSpeak sensor readings available.';
      return { ok: false, message: this.lastHourlyMessage };
    }

    const avg = (nums: number[]): string => {
      if (nums.length === 0) return '--';
      const mean = nums.reduce((acc, v) => acc + v, 0) / nums.length;
      return mean.toFixed(2);
    };

    const phVals = feeds.map((f) => f.ph).filter((v): v is number => v !== null);
    const tempVals = feeds.map((f) => f.temperature).filter((v): v is number => v !== null);
    const turbVals = feeds
      .map((f) => (thresholds.turbidityMode === 'ntu' ? f.turbidityNtu : f.turbidityRaw))
      .filter((v): v is number => v !== null);
    const tdsVals = feeds.map((f) => f.tds).filter((v): v is number => v !== null);

    const precautions = this.getHourlyPrecautions(evaluation);
    const subject = `[AquaPulse Hourly Report] ${evaluation.overallStatus} — ${channel?.name ?? 'ESP32 Water Monitor'}`;
    const body = [
      `AquaPulse IoT — Scheduled 1-Hour Water Quality Summary`,
      `======================================================`,
      `Channel: ${channel ? `${channel.name} (#${channel.id})` : 'ThingSpeak Channel'}`,
      `Report Time: ${nowIso}`,
      `Latest Sample: ${latest.createdAt} (Entry #${latest.entryId})`,
      `Samples in Past Hour: ${feeds.length}`,
      `Overall Status: ${evaluation.overallStatus}`,
      ``,
      `Latest Sensor Readings`,
      `----------------------`,
      `• pH: ${evaluation.sensors.ph.formattedValue} ${evaluation.sensors.ph.unit} — ${evaluation.sensors.ph.classification} (${evaluation.sensors.ph.severity}) | 1h Avg: ${avg(phVals)}`,
      `• Temperature: ${evaluation.sensors.temperature.formattedValue} ${evaluation.sensors.temperature.unit} — ${evaluation.sensors.temperature.classification} (${evaluation.sensors.temperature.severity}) | 1h Avg: ${avg(tempVals)} °C`,
      `• Turbidity: ${evaluation.sensors.turbidity.formattedValue} ${evaluation.sensors.turbidity.unit} — ${evaluation.sensors.turbidity.classification} (${evaluation.sensors.turbidity.severity}) | 1h Avg: ${avg(turbVals)} ${evaluation.sensors.turbidity.unit}`,
      `• TDS: ${evaluation.sensors.tds.formattedValue} ${evaluation.sensors.tds.unit} — ${evaluation.sensors.tds.classification} (${evaluation.sensors.tds.severity}) | 1h Avg: ${avg(tdsVals)} ppm`,
      ``,
      `Summary: ${evaluation.summaryText}`,
      ``,
      `Recommended Precautions`,
      `-----------------------`,
      ...precautions.map((item, idx) => `${idx + 1}. ${item}`),
      ``,
      `Disclaimer: ${evaluation.disclaimer}`,
    ].join('\n');

    const dispatch = await this.dispatchGmailNotification(subject, body);
    this.lastHourlyStatus =
      dispatch.status === 'sent'
        ? 'sent'
        : dispatch.status === 'smtp_not_configured'
          ? 'smtp_not_configured'
          : 'failed';
    this.lastHourlyMessage = dispatch.note;
    if (dispatch.status === 'sent') {
      this.lastHourlySentAt = nowIso;
    }

    this.pushHistory({
      id: `hourly-${latest.entryId}-${Date.now()}`,
      timestamp: nowIso,
      entryId: latest.entryId,
      sensorKey: 'ph',
      sensorName: 'Hourly Water Report',
      measuredValue: `pH ${evaluation.sensors.ph.formattedValue} · ${evaluation.sensors.tds.formattedValue} ppm`,
      thresholdRule: 'Every 1 hour schedule',
      classification: evaluation.overallStatus,
      severity:
        evaluation.abnormalSensors.some((s) => s.severity === 'Critical')
          ? 'Critical'
          : evaluation.abnormalSensors.length > 0
            ? 'Warning'
            : 'Normal',
      message: `Scheduled 1-hour summary (${feeds.length} samples in past hour).`,
      emailStatus: dispatch.status,
      emailNote: dispatch.note,
    });

    return {
      ok: dispatch.status === 'sent',
      message: dispatch.note,
    };
  }

  public async sendTestEmail(): Promise<{ ok: boolean; message: string }> {
    const result = await this.dispatchGmailNotification(
      '[AquaPulse IoT] Automated Alert System Test Notification',
      [
        'This is a verification email from your AquaPulse IoT Smart Water Quality Monitoring backend.',
        '',
        `Timestamp: ${new Date().toISOString()}`,
        `Hourly Summary Schedule: ${this.hourlyEnabled ? 'Enabled (Every 1 hour)' : 'Paused'}`,
        `Deduplication Cooldown: ${this.getCooldownMinutes()} minutes`,
        'Status: Gmail SMTP transport is configured and operational.',
      ].join('\n')
    );

    return {
      ok: result.status === 'sent',
      message: result.note,
    };
  }

  public getAlertsPayload(): AlertsPayload {
    const cfg = this.getGmailConfig();
    return {
      emailConfigured: cfg.configured,
      emailTransport: cfg.transport,
      recipientMasked: this.maskEmail(cfg.recipient),
      cooldownMinutes: this.getCooldownMinutes(),
      hourlyReport: this.getHourlyReportStatus(),
      activeIncidents: Array.from(this.activeIncidents.values()),
      history: this.history,
      thresholds: this.getThresholds(),
    };
  }
}

export const alertManager = new WaterAlertManager();
