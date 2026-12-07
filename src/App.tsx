/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Menu, RefreshCw } from 'lucide-react';
import { Sidebar, type NavPageId } from './components/Sidebar';
import { DashboardPage } from './pages/DashboardPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AIAnalysisPage } from './pages/AIAnalysisPage';
import { AlertsPage } from './pages/AlertsPage';
import { AboutProjectPage } from './pages/AboutProjectPage';
import {
  fetchAlertsData,
  fetchThingSpeakFeeds,
  updateThresholds,
} from './services/waterApi';
import type {
  AlertsPayload,
  SensorThresholds,
  ThingSpeakFeedResponse,
  TurbidityMode,
} from './shared/waterQuality';

const POLL_INTERVAL_SECONDS = 15;

const PAGE_TITLES: Record<NavPageId, string> = {
  dashboard: 'Dashboard',
  analytics: 'Analytics',
  'ai-analysis': 'AI Analysis',
  alerts: 'Alerts',
  about: 'About Project',
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [telemetry, setTelemetry] = useState<ThingSpeakFeedResponse | null>(null);
  const [alertsData, setAlertsData] = useState<AlertsPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [updatingMode, setUpdatingMode] = useState<boolean>(false);
  const [secondsUntilPoll, setSecondsUntilPoll] = useState<number>(POLL_INTERVAL_SECONDS);

  const syncAll = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [feedResponse, alertResponse] = await Promise.all([
        fetchThingSpeakFeeds('latest'),
        fetchAlertsData(),
      ]);
      setTelemetry(feedResponse);
      setAlertsData(alertResponse);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to reach backend telemetry API.';
      setTelemetry((prev) =>
        prev
          ? { ...prev, connected: false, error: message }
          : {
              configured: false,
              connected: false,
              channelIdMasked: null,
              isPrivateKeyConfigured: false,
              fetchedAt: new Date().toISOString(),
              range: 'latest',
              channel: null,
              feeds: [],
              latest: null,
              evaluation: {
                overallStatus: 'Incomplete sensor data',
                summaryText: message,
                disclaimer:
                  'Threshold classification reflects configured ESP32 sensor ranges only. These four measurements cannot determine whether water is microbiologically or chemically safe for drinking.',
                sensors: {
                  ph: {
                    key: 'ph',
                    name: 'pH Level',
                    value: null,
                    formattedValue: '--',
                    unit: 'pH',
                    classification: 'Unavailable',
                    severity: 'Unknown',
                    rangeText: '6.5 – 8.5 pH',
                    detail: 'Awaiting ThingSpeak connection.',
                  },
                  temperature: {
                    key: 'temperature',
                    name: 'Temperature',
                    value: null,
                    formattedValue: '--',
                    unit: '°C',
                    classification: 'Unavailable',
                    severity: 'Unknown',
                    rangeText: '15 – 30 °C',
                    detail: 'Awaiting ThingSpeak connection.',
                  },
                  turbidity: {
                    key: 'turbidity',
                    name: 'Turbidity',
                    value: null,
                    formattedValue: '--',
                    unit: 'ADC',
                    classification: 'Unavailable',
                    severity: 'Unknown',
                    rangeText: 'Clear ≥ 2000 ADC',
                    detail: 'Awaiting ThingSpeak connection.',
                  },
                  tds: {
                    key: 'tds',
                    name: 'Total Dissolved Solids',
                    value: null,
                    formattedValue: '--',
                    unit: 'ppm',
                    classification: 'Unavailable',
                    severity: 'Unknown',
                    rangeText: 'Good ≤ 500 ppm',
                    detail: 'Awaiting ThingSpeak connection.',
                  },
                },
                abnormalSensors: [],
                missingSensors: ['ph', 'temperature', 'turbidity', 'tds'],
              },
              thresholds: {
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
              },
              error: message,
            }
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
      setSecondsUntilPoll(POLL_INTERVAL_SECONDS);
    }
  }, []);

  // Initial fetch + automatic 15-second ThingSpeak polling
  useEffect(() => {
    void syncAll(false);
    const pollId = window.setInterval(() => {
      void syncAll(false);
    }, POLL_INTERVAL_SECONDS * 1000);

    const countdownId = window.setInterval(() => {
      setSecondsUntilPoll((sec) => (sec <= 1 ? POLL_INTERVAL_SECONDS : sec - 1));
    }, 1000);

    return () => {
      window.clearInterval(pollId);
      window.clearInterval(countdownId);
    };
  }, [syncAll]);

  const handleToggleTurbidityMode = async (mode: TurbidityMode) => {
    setUpdatingMode(true);
    try {
      await updateThresholds({ turbidityMode: mode });
      await syncAll(false);
    } finally {
      setUpdatingMode(false);
    }
  };

  const handleThresholdsUpdated = (updated: SensorThresholds) => {
    setAlertsData((prev) => (prev ? { ...prev, thresholds: updated } : prev));
    void syncAll(false);
  };

  const activeAlertCount = alertsData?.activeIncidents.length ?? 0;

  return (
    <div className="min-h-screen flex bg-[#060D1A] text-slate-100">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        activeAlertCount={activeAlertCount}
        isConnected={Boolean(telemetry?.connected)}
        isConfigured={Boolean(telemetry?.configured)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb | Connection Telemetry | 1 Primary Refresh Action */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-5 sm:px-8 h-16 bg-[#060D1A]/90 backdrop-blur-md border-b border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800/70 transition-colors shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                AquaPulse IoT
              </span>
              <span aria-hidden="true" className="text-slate-600 hidden sm:inline">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-50 truncate whitespace-nowrap">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="hidden md:flex items-center gap-2.5 text-xs font-mono tabular-nums text-slate-400">
              <span
                className={`h-2 w-2 rounded-full ${
                  telemetry?.connected
                    ? 'bg-emerald-400'
                    : telemetry?.configured
                      ? 'bg-rose-400'
                      : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span className="text-slate-300">
                {telemetry?.connected
                  ? 'ThingSpeak Live'
                  : telemetry?.configured
                    ? 'Connection Error'
                    : 'Not Configured'}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Next poll {secondsUntilPoll}s</span>
            </div>

            <button
              type="button"
              onClick={() => void syncAll(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 py-6 sm:py-8">
          {activePage === 'dashboard' && (
            <DashboardPage
              data={telemetry}
              loading={loading}
              onToggleTurbidityMode={handleToggleTurbidityMode}
              onNavigateAlerts={() => setActivePage('alerts')}
              onNavigateAbout={() => setActivePage('about')}
              updatingMode={updatingMode}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsPage fallbackThresholds={telemetry?.thresholds} />
          )}

          {activePage === 'ai-analysis' && <AIAnalysisPage data={telemetry} />}

          {activePage === 'alerts' && (
            <AlertsPage
              alertsData={alertsData}
              onThresholdsUpdated={handleThresholdsUpdated}
              onRefreshAlerts={() => syncAll(false)}
            />
          )}

          {activePage === 'about' && <AboutProjectPage />}
        </main>

        {/* Clean Professional Footer */}
        <footer className="border-t border-slate-800/70 px-5 sm:px-8 py-5 text-xs text-slate-500">
          <div className="max-w-[1440px] mx-auto flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              AquaPulse IoT · ESP32 & ThingSpeak Water Quality Monitoring Dashboard
            </div>
            <div className="text-slate-500">
              Threshold telemetry only — not a substitute for certified drinking-water potability testing.
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
