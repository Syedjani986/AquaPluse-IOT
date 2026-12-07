import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Cpu,
  Droplets,
  LineChart,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';

export type NavPageId = 'dashboard' | 'analytics' | 'ai-analysis' | 'alerts' | 'about';

interface NavItem {
  id: NavPageId;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Activity },
  { id: 'analytics', label: 'Analytics', icon: LineChart },
  { id: 'ai-analysis', label: 'AI Analysis', icon: BrainCircuit },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
  { id: 'about', label: 'About Project', icon: Cpu },
];

interface SidebarProps {
  activePage: NavPageId;
  onSelectPage: (page: NavPageId) => void;
  activeAlertCount: number;
  isConnected: boolean;
  isConfigured: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  onSelectPage,
  activeAlertCount,
  isConnected,
  isConfigured,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: NavPageId) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#081224] border-r border-slate-800/80">
      {/* Brand header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800/70">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
            <Droplets className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap truncate">
            AquaPulse IoT
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Main navigation" className="flex-1 px-3 py-5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isActive
                  ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
                  : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-emerald-400'
                      : 'text-slate-500 group-hover:text-slate-300'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'alerts' && activeAlertCount > 0 && (
                <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                  {activeAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Real API Telemetry Footer Summary */}
      <div className="px-6 py-4 border-t border-slate-800/70 space-y-1.5">
        <div className="text-xs font-medium text-slate-400">ThingSpeak Feed</div>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              isConnected
                ? 'bg-emerald-400'
                : isConfigured
                  ? 'bg-rose-400'
                  : 'bg-amber-400'
            }`}
            aria-hidden="true"
          />
          <span
            className={
              isConnected
                ? 'text-emerald-300'
                : isConfigured
                  ? 'text-rose-300'
                  : 'text-amber-300'
            }
          >
            {isConnected
              ? 'Connected (15s poll)'
              : isConfigured
                ? 'API Unreachable'
                : 'Awaiting Channel ID'}
          </span>
        </div>
        <div className="text-xs text-slate-500">ESP32 · Fields 1–4</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-68 max-w-[82vw] h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
