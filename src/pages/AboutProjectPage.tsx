import { useState } from 'react';
import {
  Cloud,
  Cpu,
  Database,
  Mail,
  Server,
  Terminal,
} from 'lucide-react';

const ARCHITECTURE_IMAGE =
  '/src/assets/images/esp32_water_architecture_1796665910251.jpg';

const SENSOR_SPECS = [
  {
    field: 'Field 1',
    sensor: 'Analog pH Electrode Module',
    unit: 'pH (0 – 14)',
    normalRange: '6.5 – 8.5 pH (Neutral)',
    notes: 'Measures hydrogen-ion activity to identify acidic or alkaline excursions.',
  },
  {
    field: 'Field 2',
    sensor: 'Waterproof Temperature Probe (DS18B20)',
    unit: '°C',
    normalRange: '15.0 – 30.0 °C (Normal)',
    notes: 'Provides thermal monitoring and supports temperature compensation on ESP32.',
  },
  {
    field: 'Field 3',
    sensor: 'Optical Turbidity Sensor',
    unit: 'Raw 12-bit ADC (0–4095) / Calibrated NTU',
    normalRange: 'Configurable ADC threshold (default ≥ 2000 ADC)',
    notes: 'Detects suspended particulates via light transmittance; supports linear NTU calibration.',
  },
  {
    field: 'Field 4',
    sensor: 'TDS Conductivity Probe',
    unit: 'ppm',
    normalRange: '≤ 500 ppm (Good)',
    notes: 'Estimates total dissolved solids concentration from electrical conductivity.',
  },
];

const PIPELINE_STEPS = [
  {
    step: '01. Edge Sensing (ESP32)',
    icon: Cpu,
    detail:
      'ESP32 samples pH, DS18B20 temperature, optical turbidity ADC, and TDS probes at 15-second intervals and transmits readings over Wi-Fi.',
  },
  {
    step: '02. Cloud Ingestion (ThingSpeak)',
    icon: Cloud,
    detail:
      'ThingSpeak stores time-series entries across Fields 1–4 and serves historical telemetry over its Channel Read REST API.',
  },
  {
    step: '03. Secure Backend Proxy & AI',
    icon: Server,
    detail:
      'Express backend queries ThingSpeak using server-side env secrets, evaluates deterministic thresholds, and runs Gemini diagnostics securely.',
  },
  {
    step: '04. Deduplicated Gmail Alerts',
    icon: Mail,
    detail:
      'Abnormal transitions trigger automated Gmail SMTP alerts via Nodemailer while suppressing duplicate notifications for continuing incidents.',
  },
];

export function AboutProjectPage() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="space-y-6">
      {/* Hero Project Overview Split */}
      <section className="glass-surface rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-6 p-6 md:p-8 flex flex-col justify-center space-y-4">
          <div className="text-xs text-emerald-400 font-medium">
            ESP32 · ThingSpeak REST API · Gemini AI · Automated Alerts
          </div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-50 leading-tight">
            AI-Powered Smart Water Quality Monitoring Architecture
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            AquaPulse IoT connects an ESP32 four-sensor probe array to ThingSpeak cloud storage and presents live water chemistry telemetry in a unified monitoring console. Safety classifications are strictly governed by deterministic project thresholds, while server-side Gemini analysis provides root-cause context and maintenance recommendations.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
            <span>React + TypeScript</span>
            <span aria-hidden="true">·</span>
            <span>Tailwind CSS</span>
            <span aria-hidden="true">·</span>
            <span>Recharts</span>
            <span aria-hidden="true">·</span>
            <span>Express + Nodemailer</span>
          </div>
        </div>

        <div className="lg:col-span-6 relative min-h-64 bg-[#071020] border-t lg:border-t-0 lg:border-l border-slate-800/80">
          {!imgFailed ? (
            <img
              src={ARCHITECTURE_IMAGE}
              alt="Isometric hardware diagram of an ESP32 microcontroller connected to pH, temperature, turbidity, and TDS probes submerged in a water testing chamber"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center bg-gradient-to-br from-slate-900 to-emerald-950/30">
              <Database className="h-10 w-10 text-emerald-400" />
              <div className="font-display text-base font-semibold text-slate-200">
                ESP32 4-Sensor Telemetry Array
              </div>
              <p className="text-xs text-slate-400 max-w-xs">
                pH Electrode · DS18B20 Thermal Probe · Optical Turbidity Sensor · TDS Probe
              </p>
            </div>
          )}
        </div>
      </section>

      {/* End-to-End Architecture Flow */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {PIPELINE_STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.step} className="glass-surface rounded-xl p-5 space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-400">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                {item.step}
              </h3>
              <p className="text-xs leading-relaxed text-slate-300">{item.detail}</p>
            </div>
          );
        })}
      </section>

      {/* Sensor & ThingSpeak Field Mapping Table */}
      <section className="glass-surface rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80">
          <h3 className="font-display text-lg font-semibold text-slate-100">
            ESP32 Sensors & ThingSpeak Field Mapping
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Standardized ThingSpeak feed schema expected by the backend telemetry service
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400 bg-slate-900/40">
                <th className="py-3 px-6 font-medium">ThingSpeak Field</th>
                <th className="py-3 px-4 font-medium">Sensor Hardware</th>
                <th className="py-3 px-4 font-medium">Measurement Unit</th>
                <th className="py-3 px-4 font-medium">Default Normal Range</th>
                <th className="py-3 px-6 font-medium">Engineering Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs">
              {SENSOR_SPECS.map((spec) => (
                <tr key={spec.field} className="hover:bg-slate-800/35 transition-colors">
                  <td className="py-3.5 px-6 font-mono text-emerald-300 font-semibold whitespace-nowrap">
                    {spec.field}
                  </td>
                  <td className="py-3.5 px-4 text-slate-100 font-medium whitespace-nowrap">
                    {spec.sensor}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-300 whitespace-nowrap">
                    {spec.unit}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-300 whitespace-nowrap">
                    {spec.normalRange}
                  </td>
                  <td className="py-3.5 px-6 text-slate-400">{spec.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Setup & Deployment Instructions */}
      <section className="glass-surface rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Terminal className="h-5 w-5 text-emerald-400" />
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-100">
              Setup & Deployment Instructions
            </h3>
            <p className="text-xs text-slate-400">
              Configure server-side environment secrets without exposing API keys in frontend bundles
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-200">
              1. Configure Server Environment Variables
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Add the following variables in your server environment or AI Studio Secrets panel (see{' '}
              <span className="font-mono text-slate-200">.env.example</span>):
            </p>
            <pre className="rounded-lg bg-[#050a14] border border-slate-800 p-4 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
{`THINGSPEAK_CHANNEL_ID=1234567
THINGSPEAK_READ_API_KEY=your_read_key_if_private
GEMINI_API_KEY=your_gemini_api_key
GMAIL_USER=your.monitor@gmail.com
GMAIL_APP_PASSWORD=your_16_char_app_password
ALERT_RECIPIENT_EMAIL=operator@example.com
ALERT_COOLDOWN_MINUTES=60`}
            </pre>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-200">
              2. ESP32 Firmware & Production Deployment
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed list-disc pl-4">
              <li>
                Configure your ESP32 HTTP client to POST sensor readings every 15+ seconds to{' '}
                <span className="font-mono text-slate-100">api.thingspeak.com/update</span>{' '}
                mapping <span className="font-mono text-emerald-300">field1</span> (pH),{' '}
                <span className="font-mono text-emerald-300">field2</span> (Temperature °C),{' '}
                <span className="font-mono text-emerald-300">field3</span> (Turbidity ADC), and{' '}
                <span className="font-mono text-emerald-300">field4</span> (TDS ppm).
              </li>
              <li>
                For Gmail alerts, enable 2-Step Verification on your Google account and create an App Password for{' '}
                <span className="font-mono text-slate-100">GMAIL_APP_PASSWORD</span>.
              </li>
              <li>
                Build the production frontend bundle with{' '}
                <span className="font-mono text-slate-100">npm run build</span> and launch the Express server on port 3000 with{' '}
                <span className="font-mono text-slate-100">npm start</span>.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
