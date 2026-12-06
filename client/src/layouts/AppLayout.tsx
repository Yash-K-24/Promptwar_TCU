import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Package,
  Sliders,
  X,
} from 'lucide-react';

interface AppLayoutProps {
  children: ReactNode;
  scenarioStatusMessage: string;
  isScenarioLoading: boolean;
  onLoadScenario: (scenario: 'default' | 'critical-supply') => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Command Dashboard', icon: LayoutDashboard },
  { to: '/inventory', label: 'Inventory Intelligence', icon: Package },
  { to: '/logistics', label: 'Redistribution & Procurement', icon: ArrowLeftRight },
  { to: '/network', label: 'Supply Network Map', icon: MapIcon },
  { to: '/simulator', label: 'What-If Simulator', icon: Sliders },
  { to: '/audit', label: 'Audit Trail & Health', icon: ClipboardCheck },
];

export function AppLayout({
  children,
  scenarioStatusMessage,
  isScenarioLoading,
  onLoadScenario,
}: AppLayoutProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only-focusable fixed left-4 top-4 z-50 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white shadow-lg"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-800 text-white">
                <Activity className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold tracking-tight text-slate-900">MediFlow AI</p>
                <p className="text-xs text-slate-600">
                  Predict shortages. Prevent wastage. Optimize every medicine.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isScenarioLoading}
              onClick={() => onLoadScenario('default')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Load Demo Scenario
            </button>
            <button
              type="button"
              disabled={isScenarioLoading}
              onClick={() => onLoadScenario('critical-supply')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-900 disabled:opacity-50"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Run Critical Supply Scenario
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 bg-slate-50 px-4 py-1.5 text-xs text-slate-700 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <p role="status" aria-live="polite">
              {scenarioStatusMessage ||
                'Simulated healthcare supply network loaded (no PHI stored).'}
            </p>
            <p className="hidden text-slate-500 sm:block">
              Advisory decision intelligence — simulated hackathon dataset
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 py-6 sm:px-6">
        <nav
          aria-label="Primary Navigation"
          className={`${
            mobileNavOpen ? 'block' : 'hidden'
          } fixed inset-x-0 top-[106px] z-20 border-b border-slate-200 bg-white p-4 shadow-lg lg:static lg:block lg:w-60 lg:shrink-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}
        >
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-teal-800 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <main id="main-content" className="min-w-0 flex-1 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
