import { GoogleGenAI, Type } from '@google/genai';
import {
  POTABILITY_DISCLAIMER,
  type AIReportResult,
  type OverallEvaluation,
  type SensorReadingPoint,
  type SensorThresholds,
} from '../src/shared/waterQuality.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable AI water quality analysis.'
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateWaterQualityAnalysis(params: {
  latest: SensorReadingPoint;
  evaluation: OverallEvaluation;
  thresholds: SensorThresholds;
  recentSampleCount: number;
  channelName: string;
}): Promise<AIReportResult> {
  const ai = getGeminiClient();
  const { latest, evaluation, thresholds, recentSampleCount, channelName } = params;

  const systemInstruction = `You are a water quality engineering assistant for an ESP32 and ThingSpeak IoT monitoring project.
STRICT SAFETY AND ENGINEERING RULES:
1. NEVER declare, imply, or conclude that water is "safe to drink", "potable", or "fit for human consumption". Four basic physical/chemical sensors (pH, temperature, turbidity, TDS) cannot detect bacteria, viruses, heavy metals, pesticides, or dissolved toxins.
2. ALWAYS treat the provided deterministic project threshold classifications as authoritative ground truth. Do NOT override or contradict the deterministic overallStatus ("${evaluation.overallStatus}") or any individual sensor classification.
3. Explain abnormal measurements clearly, note plausible physical, environmental, or sensor-calibration causes (e.g., probe drift, biofilm, sediment disturbance, mineral concentration, ambient thermal shift), and provide concise practical recommendations.
4. Keep prose concise, technical, and clear for an IoT engineering dashboard.`;

  const sensorSnapshot = {
    channelName,
    entryId: latest.entryId,
    timestamp: latest.createdAt,
    recentSampleCount,
    deterministicOverallStatus: evaluation.overallStatus,
    sensors: {
      ph: {
        value: evaluation.sensors.ph.formattedValue,
        unit: evaluation.sensors.ph.unit,
        classification: evaluation.sensors.ph.classification,
        severity: evaluation.sensors.ph.severity,
        configuredNormalRange: `${thresholds.phMin} to ${thresholds.phMax}`,
      },
      temperature: {
        value: evaluation.sensors.temperature.formattedValue,
        unit: evaluation.sensors.temperature.unit,
        classification: evaluation.sensors.temperature.classification,
        severity: evaluation.sensors.temperature.severity,
        configuredNormalRange: `${thresholds.tempCoolThreshold} to ${thresholds.tempHotThreshold} C`,
      },
      turbidity: {
        value: evaluation.sensors.turbidity.formattedValue,
        unit: evaluation.sensors.turbidity.unit,
        rawAdc: latest.turbidityRaw,
        mode: thresholds.turbidityMode,
        classification: evaluation.sensors.turbidity.classification,
        severity: evaluation.sensors.turbidity.severity,
        configuredRule: evaluation.sensors.turbidity.rangeText,
      },
      tds: {
        value: evaluation.sensors.tds.formattedValue,
        unit: evaluation.sensors.tds.unit,
        classification: evaluation.sensors.tds.classification,
        severity: evaluation.sensors.tds.severity,
        configuredNormalLimit: `<= ${thresholds.tdsGoodMax} ppm`,
      },
    },
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this live ESP32 water quality telemetry snapshot from ThingSpeak and produce a structured engineering report:\n${JSON.stringify(sensorSnapshot, null, 2)}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallSummary: {
            type: Type.STRING,
            description:
              'A clear 2-3 sentence summary of the four sensor readings strictly aligned with the deterministic status.',
          },
          thresholdAlignmentNote: {
            type: Type.STRING,
            description:
              'A 1-2 sentence reminder that classification follows project thresholds and cannot determine drinking water potability.',
          },
          abnormalFindings: {
            type: Type.ARRAY,
            description:
              'List of abnormal or missing sensor parameters. Empty array if all four sensors are normal.',
            items: {
              type: Type.OBJECT,
              properties: {
                parameter: { type: Type.STRING },
                measuredValue: { type: Type.STRING },
                classification: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ['parameter', 'measuredValue', 'classification', 'explanation'],
            },
          },
          possibleCauses: {
            type: Type.ARRAY,
            description:
              '3 to 5 concise possible physical, environmental, or sensor-calibration explanations for the current readings.',
            items: { type: Type.STRING },
          },
          recommendations: {
            type: Type.ARRAY,
            description: '3 to 5 prioritized, practical monitoring or maintenance recommendations.',
            items: {
              type: Type.OBJECT,
              properties: {
                priority: {
                  type: Type.STRING,
                  description: 'Must be one of: High, Medium, Routine',
                },
                action: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['priority', 'action', 'rationale'],
            },
          },
        },
        required: [
          'overallSummary',
          'thresholdAlignmentNote',
          'abnormalFindings',
          'possibleCauses',
          'recommendations',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response for the water quality analysis.');
  }

  const parsed = JSON.parse(text) as {
    overallSummary?: string;
    thresholdAlignmentNote?: string;
    abnormalFindings?: AIReportResult['abnormalFindings'];
    possibleCauses?: string[];
    recommendations?: AIReportResult['recommendations'];
  };

  const normalizedRecommendations = (parsed.recommendations ?? []).map((rec) => {
    const priority: 'High' | 'Medium' | 'Routine' =
      rec.priority === 'High' || rec.priority === 'Medium' || rec.priority === 'Routine'
        ? rec.priority
        : 'Routine';
    return {
      priority,
      action: String(rec.action ?? ''),
      rationale: String(rec.rationale ?? ''),
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    readingTimestamp: latest.createdAt,
    deterministicStatus: evaluation.overallStatus,
    overallSummary: String(parsed.overallSummary ?? evaluation.summaryText),
    thresholdAlignmentNote: String(parsed.thresholdAlignmentNote ?? POTABILITY_DISCLAIMER),
    abnormalFindings: Array.isArray(parsed.abnormalFindings) ? parsed.abnormalFindings : [],
    possibleCauses: Array.isArray(parsed.possibleCauses) ? parsed.possibleCauses : [],
    recommendations: normalizedRecommendations,
  };
}
