export type Severity = 'Normal' | 'Warning' | 'Critical' | 'Unknown';

export type OverallStatus =
  | 'Normal readings'
  | 'Abnormal readings detected'
  | 'Incomplete sensor data';

export type TimeRangeKey = 'latest' | '1h' | '6h' | '24h' | '7d';

export type SensorKey = 'ph' | 'temperature' | 'turbidity' | 'tds';

export type TurbidityMode = 'adc' | 'ntu';
export type TurbidityDirtyCondition = 'below' | 'above';

export interface SensorThresholds {
  phMin: number;
  phMax: number;
  phCriticalLow: number;
  phCriticalHigh: number;
  tempCoolThreshold: number;
  tempHotThreshold: number;
  tempCriticalLow: number;
  tempCriticalHigh: number;
  turbidityMode: TurbidityMode;
  turbidityAdcThreshold: number;
  turbidityDirtyCondition: TurbidityDirtyCondition;
  turbidityAdcCriticalMargin: number;
  turbidityNtuThreshold: number;
  turbidityNtuCritical: number;
  turbidityCalibrationSlope: number;
  turbidityCalibrationOffset: number;
  tdsGoodMax: number;
  tdsCriticalMax: number;
}

export const DEFAULT_THRESHOLDS: SensorThresholds = {
  phMin: 6.5,
  phMax: 8.5,
  phCriticalLow: 6.0,
  phCriticalHigh: 9.0,
  tempCoolThreshold: 15,
  tempHotThreshold: 30,
  tempCriticalLow: 10,
  tempCriticalHigh: 35,
  turbidityMode: 'adc',
  turbidityAdcThreshold: 2000,
  turbidityDirtyCondition: 'below',
  turbidityAdcCriticalMargin: 600,
  turbidityNtuThreshold: 5,
  turbidityNtuCritical: 20,
  turbidityCalibrationSlope: -0.025,
  turbidityCalibrationOffset: 75,
  tdsGoodMax: 500,
  tdsCriticalMax: 800,
};

export interface SensorReadingPoint {
  entryId: number;
  createdAt: string;
  timestampMs: number;
  ph: number | null;
  temperature: number | null;
  turbidityRaw: number | null;
  turbidityNtu: number | null;
  tds: number | null;
}

export interface SensorEvaluation {
  key: SensorKey;
  name: string;
  value: number | null;
  formattedValue: string;
  unit: string;
  classification: string;
  severity: Severity;
  rangeText: string;
  detail: string;
}

export interface OverallEvaluation {
  overallStatus: OverallStatus;
  summaryText: string;
  disclaimer: string;
  sensors: Record<SensorKey, SensorEvaluation>;
  abnormalSensors: SensorEvaluation[];
  missingSensors: SensorKey[];
}

export interface ThingSpeakChannelInfo {
  id: number;
  name: string;
  description: string;
  field1: string;
  field2: string;
  field3: string;
  field4: string;
  updatedAt: string | null;
  lastEntryId: number | null;
}

export interface ThingSpeakFeedResponse {
  configured: boolean;
  connected: boolean;
  channelIdMasked: string | null;
  isPrivateKeyConfigured: boolean;
  fetchedAt: string;
  range: TimeRangeKey;
  channel: ThingSpeakChannelInfo | null;
  feeds: SensorReadingPoint[];
  latest: SensorReadingPoint | null;
  evaluation: OverallEvaluation;
  thresholds: SensorThresholds;
  error: string | null;
}

export interface AlertEvent {
  id: string;
  timestamp: string;
  entryId: number;
  sensorKey: SensorKey;
  sensorName: string;
  measuredValue: string;
  thresholdRule: string;
  classification: string;
  severity: Severity;
  message: string;
  emailStatus: 'sent' | 'suppressed_duplicate' | 'smtp_not_configured' | 'failed' | 'not_applicable';
  emailNote: string;
}

export interface ActiveIncident {
  sensorKey: SensorKey;
  sensorName: string;
  severity: 'Warning' | 'Critical';
  classification: string;
  firstDetectedAt: string;
  lastSeenAt: string;
  lastEmailSentAt: string | null;
  consecutiveReadings: number;
  latestValue: string;
}

export interface HourlyReportStatus {
  enabled: boolean;
  intervalMinutes: number;
  lastSentAt: string | null;
  nextScheduledAt: string | null;
  lastStatus: 'idle' | 'sent' | 'smtp_not_configured' | 'no_data' | 'failed';
  lastMessage: string;
}

export interface AlertsPayload {
  emailConfigured: boolean;
  emailTransport: 'Resend HTTPS' | 'Gmail HTTPS Relay' | 'Gmail SMTP' | 'Not Configured';
  recipientMasked: string | null;
  cooldownMinutes: number;
  hourlyReport: HourlyReportStatus;
  activeIncidents: ActiveIncident[];
  history: AlertEvent[];
  thresholds: SensorThresholds;
}

export interface AIReportResult {
  generatedAt: string;
  readingTimestamp: string;
  deterministicStatus: OverallStatus;
  overallSummary: string;
  thresholdAlignmentNote: string;
  abnormalFindings: Array<{
    parameter: string;
    measuredValue: string;
    classification: string;
    explanation: string;
  }>;
  possibleCauses: string[];
  recommendations: Array<{
    priority: 'High' | 'Medium' | 'Routine';
    action: string;
    rationale: string;
  }>;
}

export const POTABILITY_DISCLAIMER =
  'Threshold classification reflects configured ESP32 sensor ranges only. These four measurements cannot determine whether water is microbiologically or chemically safe for drinking.';

export function parseNumericField(
  raw: unknown,
  minBound: number,
  maxBound: number
): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num)) return null;
  if (num < minBound || num > maxBound) return null;
  return num;
}

export function convertAdcToNtu(
  adcValue: number | null,
  thresholds: SensorThresholds
): number | null {
  if (adcValue === null) return null;
  const rawNtu =
    thresholds.turbidityCalibrationSlope * adcValue +
    thresholds.turbidityCalibrationOffset;
  return Math.max(0, Math.round(rawNtu * 100) / 100);
}

export function evaluatePh(
  value: number | null,
  thresholds: SensorThresholds
): SensorEvaluation {
  const rangeText = `${thresholds.phMin.toFixed(1)} – ${thresholds.phMax.toFixed(1)} pH`;
  if (value === null) {
    return {
      key: 'ph',
      name: 'pH Level',
      value: null,
      formattedValue: '--',
      unit: 'pH',
      classification: 'Unavailable',
      severity: 'Unknown',
      rangeText,
      detail: 'No valid pH reading received from ThingSpeak Field 1.',
    };
  }

  let classification: 'Acidic' | 'Neutral' | 'Basic' = 'Neutral';
  let severity: Severity = 'Normal';
  let detail = `Within configured normal project range (${rangeText}).`;

  if (value < thresholds.phMin) {
    classification = 'Acidic';
    severity = value < thresholds.phCriticalLow ? 'Critical' : 'Warning';
    detail =
      severity === 'Critical'
        ? `Significantly acidic (below ${thresholds.phCriticalLow.toFixed(1)} pH critical limit).`
        : `Below configured normal lower limit (${thresholds.phMin.toFixed(1)} pH).`;
  } else if (value > thresholds.phMax) {
    classification = 'Basic';
    severity = value > thresholds.phCriticalHigh ? 'Critical' : 'Warning';
    detail =
      severity === 'Critical'
        ? `Significantly alkaline (above ${thresholds.phCriticalHigh.toFixed(1)} pH critical limit).`
        : `Above configured normal upper limit (${thresholds.phMax.toFixed(1)} pH).`;
  }

  return {
    key: 'ph',
    name: 'pH Level',
    value,
    formattedValue: value.toFixed(2),
    unit: 'pH',
    classification,
    severity,
    rangeText,
    detail,
  };
}

export function evaluateTemperature(
  value: number | null,
  thresholds: SensorThresholds
): SensorEvaluation {
  const rangeText = `${thresholds.tempCoolThreshold.toFixed(0)} – ${thresholds.tempHotThreshold.toFixed(0)} °C`;
  if (value === null) {
    return {
      key: 'temperature',
      name: 'Temperature',
      value: null,
      formattedValue: '--',
      unit: '°C',
      classification: 'Unavailable',
      severity: 'Unknown',
      rangeText,
      detail: 'No valid temperature reading received from ThingSpeak Field 2.',
    };
  }

  let classification: 'Cool' | 'Normal' | 'Hot' = 'Normal';
  let severity: Severity = 'Normal';
  let detail = `Within normal operating temperature band (${rangeText}).`;

  if (value < thresholds.tempCoolThreshold) {
    classification = 'Cool';
    severity = value < thresholds.tempCriticalLow ? 'Critical' : 'Warning';
    detail =
      severity === 'Critical'
        ? `Unusually cold water temperature (below ${thresholds.tempCriticalLow} °C).`
        : `Cooler than normal range (below ${thresholds.tempCoolThreshold} °C).`;
  } else if (value > thresholds.tempHotThreshold) {
    classification = 'Hot';
    severity = value > thresholds.tempCriticalHigh ? 'Critical' : 'Warning';
    detail =
      severity === 'Critical'
        ? `Elevated thermal anomaly (above ${thresholds.tempCriticalHigh} °C).`
        : `Warmer than normal range (above ${thresholds.tempHotThreshold} °C).`;
  }

  return {
    key: 'temperature',
    name: 'Temperature',
    value,
    formattedValue: value.toFixed(1),
    unit: '°C',
    classification,
    severity,
    rangeText,
    detail,
  };
}

export function evaluateTurbidity(
  rawAdcValue: number | null,
  thresholds: SensorThresholds
): SensorEvaluation {
  const isNtu = thresholds.turbidityMode === 'ntu';
  const unit = isNtu ? 'NTU' : 'ADC';
  const rangeText = isNtu
    ? `Clear ≤ ${thresholds.turbidityNtuThreshold} NTU`
    : thresholds.turbidityDirtyCondition === 'below'
      ? `Clear ≥ ${thresholds.turbidityAdcThreshold} ADC`
      : `Clear ≤ ${thresholds.turbidityAdcThreshold} ADC`;

  if (rawAdcValue === null) {
    return {
      key: 'turbidity',
      name: 'Turbidity',
      value: null,
      formattedValue: '--',
      unit,
      classification: 'Unavailable',
      severity: 'Unknown',
      rangeText,
      detail: 'No valid turbidity reading received from ThingSpeak Field 3.',
    };
  }

  if (isNtu) {
    const ntu = convertAdcToNtu(rawAdcValue, thresholds) ?? 0;
    const isDirty = ntu > thresholds.turbidityNtuThreshold;
    const severity: Severity = !isDirty
      ? 'Normal'
      : ntu >= thresholds.turbidityNtuCritical
        ? 'Critical'
        : 'Warning';
    return {
      key: 'turbidity',
      name: 'Turbidity',
      value: ntu,
      formattedValue: ntu.toFixed(1),
      unit: 'NTU',
      classification: isDirty ? 'Dirty' : 'Clear',
      severity,
      rangeText,
      detail: isDirty
        ? `Calibrated NTU exceeds clear threshold (${thresholds.turbidityNtuThreshold} NTU, raw ADC ${Math.round(rawAdcValue)}).`
        : `Water clarity within calibrated threshold (raw ADC ${Math.round(rawAdcValue)}).`,
    };
  }

  const isDirty =
    thresholds.turbidityDirtyCondition === 'below'
      ? rawAdcValue < thresholds.turbidityAdcThreshold
      : rawAdcValue > thresholds.turbidityAdcThreshold;

  let severity: Severity = 'Normal';
  if (isDirty) {
    const delta = Math.abs(rawAdcValue - thresholds.turbidityAdcThreshold);
    severity =
      delta >= thresholds.turbidityAdcCriticalMargin ? 'Critical' : 'Warning';
  }

  return {
    key: 'turbidity',
    name: 'Turbidity',
    value: rawAdcValue,
    formattedValue: Math.round(rawAdcValue).toString(),
    unit: 'ADC',
    classification: isDirty ? 'Dirty' : 'Clear',
    severity,
    rangeText,
    detail: isDirty
      ? `Raw ADC indicates suspended particulates (${thresholds.turbidityDirtyCondition === 'below' ? 'below' : 'above'} ${thresholds.turbidityAdcThreshold} threshold).`
      : `Raw ADC indicates clear optical transmittance (${rangeText}).`,
  };
}

export function evaluateTds(
  value: number | null,
  thresholds: SensorThresholds
): SensorEvaluation {
  const rangeText = `Good ≤ ${thresholds.tdsGoodMax} ppm`;
  if (value === null) {
    return {
      key: 'tds',
      name: 'Total Dissolved Solids',
      value: null,
      formattedValue: '--',
      unit: 'ppm',
      classification: 'Unavailable',
      severity: 'Unknown',
      rangeText,
      detail: 'No valid TDS reading received from ThingSpeak Field 4.',
    };
  }

  const isPoor = value > thresholds.tdsGoodMax;
  const severity: Severity = !isPoor
    ? 'Normal'
    : value > thresholds.tdsCriticalMax
      ? 'Critical'
      : 'Warning';

  return {
    key: 'tds',
    name: 'Total Dissolved Solids',
    value,
    formattedValue: Math.round(value).toString(),
    unit: 'ppm',
    classification: isPoor ? 'Poor' : 'Good',
    severity,
    rangeText,
    detail: isPoor
      ? severity === 'Critical'
        ? `Elevated dissolved solids exceeding critical limit (${thresholds.tdsCriticalMax} ppm).`
        : `Dissolved solids above configured project threshold (${thresholds.tdsGoodMax} ppm).`
      : `Dissolved solids within configured threshold (${rangeText}).`,
  };
}

export function evaluateOverallReading(
  point: SensorReadingPoint | null,
  thresholds: SensorThresholds
): OverallEvaluation {
  const sensors: Record<SensorKey, SensorEvaluation> = {
    ph: evaluatePh(point?.ph ?? null, thresholds),
    temperature: evaluateTemperature(point?.temperature ?? null, thresholds),
    turbidity: evaluateTurbidity(point?.turbidityRaw ?? null, thresholds),
    tds: evaluateTds(point?.tds ?? null, thresholds),
  };

  const allEvaluations = Object.values(sensors);
  const missingSensors = allEvaluations
    .filter((s) => s.value === null)
    .map((s) => s.key);
  const abnormalSensors = allEvaluations.filter(
    (s) => s.severity === 'Warning' || s.severity === 'Critical'
  );

  let overallStatus: OverallStatus;
  let summaryText: string;

  if (abnormalSensors.length > 0) {
    overallStatus = 'Abnormal readings detected';
    const names = abnormalSensors.map((s) => `${s.name} (${s.classification})`).join(', ');
    summaryText =
      missingSensors.length > 0
        ? `Threshold excursions detected on ${names}. Additionally, ${missingSensors.length} sensor channel(s) reported no valid data.`
        : `Threshold excursions detected on ${names}. Inspect water conditions and sensor calibration.`;
  } else if (missingSensors.length > 0) {
    overallStatus = 'Incomplete sensor data';
    summaryText =
      point === null
        ? 'No live ThingSpeak telemetry entries are currently available for evaluation.'
        : `Waiting for valid readings from: ${missingSensors.join(', ')}. All reporting sensors are within configured ranges.`;
  } else {
    overallStatus = 'Normal readings';
    summaryText =
      'All four ESP32 water quality sensors (pH, Temperature, Turbidity, TDS) are reporting within configured project ranges.';
  }

  return {
    overallStatus,
    summaryText,
    disclaimer: POTABILITY_DISCLAIMER,
    sensors,
    abnormalSensors,
    missingSensors,
  };
}
