import React from 'react';
import {
  Bell,
  Building2,
  Home,
  LogIn,
  Map,
  Navigation,
  Plus,
  User,
  Waves,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLiveSafety } from '../context/LiveSafetyContext';
import type { AppScreen } from '../types';

interface AppShellProps {
  screen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ screen, onNavigate, children }) => {
  const { user } = useAuth();
  const { alerts, gpsTracking, startGpsTracking, stopGpsTracking, dbEngine } =
    useLiveSafety();

  const navItems: Array<{
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'map', label: 'Live Map', icon: Map },
    { id: 'report', label: 'Report', icon: Plus },
    {
      id: 'notifications',
      label: 'Alerts',
      icon: Bell,
      badge: alerts.length > 0 ? alerts.length : undefined,
    },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  if (user?.role === 'admin') {
    navItems.push({ id: 'admin', label: 'Municipal', icon: Building2 });
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col bg-[#0B1F3A] text-white shadow-xl">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-lg shadow-orange-500/30">
            <Waves className="h-5 w-5 text-white stroke-[2.4]" />
          </div>
          <div>
            <div className="font-display text-lg font-extrabold tracking-tight leading-none">
              SpeedBump <span className="text-orange-400">Map</span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-300">
              Road Safety Network
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id || (screen === 'detail' && item.id === 'map');
            if (item.id === 'report') {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="my-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/25 hover:from-orange-600 hover:to-orange-700 transition"
                >
                  <Plus className="h-4 w-4 stroke-[2.6]" />
                  Report Hazard
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-white/12 text-white shadow-inner'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? 'text-orange-400' : ''}`} />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-3">
          <button
            type="button"
            onClick={gpsTracking ? stopGpsTracking : startGpsTracking}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              gpsTracking
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Navigation className={`h-3.5 w-3.5 ${gpsTracking ? 'animate-pulse' : ''}`} />
            {gpsTracking ? 'Live GPS Alerts On' : 'Start GPS Alerts'}
          </button>

          {!user ? (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In / Register
            </button>
          ) : (
            <div className="flex items-center justify-between text-[11px] text-slate-300 px-1">
              <span className="truncate font-semibold">{user.name}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                {user.role}
              </span>
            </div>
          )}

          <div className="text-[10px] text-slate-400 px-1">
            DB:{' '}
            {dbEngine === 'postgres-postgis'
              ? 'PostgreSQL + PostGIS'
              : dbEngine === 'android-local-offline'
                ? 'Offline device storage'
                : 'SQLite local store'}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64 flex min-h-screen flex-col">
        {/* Top Mobile/Tablet Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 lg:hidden"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1F3A] text-orange-400">
              <Waves className="h-4 w-4 stroke-[2.5]" />
            </div>
            <span className="font-display text-base font-extrabold text-[#0B1F3A]">
              SpeedBump <span className="text-orange-500">Map</span>
            </span>
          </button>

          <div className="hidden lg:block">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {screen === 'home'
                ? 'Driver Safety Overview'
                : screen === 'map'
                  ? 'Interactive Live Hazard Map'
                  : screen === 'report'
                    ? 'One-Tap Road Hazard Report'
                    : screen === 'detail'
                      ? 'Hazard Details & Verification'
                      : screen === 'notifications'
                        ? 'Approaching Hazard Alerts'
                        : screen === 'profile'
                          ? 'Account & Reporting History'
                          : screen === 'admin'
                            ? 'Municipal Authority Dashboard'
                            : 'Sign In / Registration'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={gpsTracking ? stopGpsTracking : startGpsTracking}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                gpsTracking
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  gpsTracking ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span className="hidden sm:inline">
                {gpsTracking ? 'GPS Live' : 'Enable GPS'}
              </span>
            </button>

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="lg:hidden inline-flex items-center gap-1 rounded-full bg-[#0B1F3A] px-2.5 py-1.5 text-xs font-bold text-white"
              >
                <Building2 className="h-3.5 w-3.5 text-orange-400" />
              </button>
            )}

            {!user && (
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0B1F3A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#193A66] transition"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-6 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-5 items-center px-2 py-1.5">
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = screen === item.id || (screen === 'detail' && item.id === 'map');
            if (item.id === 'report') {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('report')}
                  aria-label="Report a hazard"
                  className="flex flex-col items-center justify-center -mt-6"
                >
                  <span className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-500/40 ring-4 ring-white active:scale-95 transition">
                    <Plus className="h-6 w-6 stroke-[2.8]" />
                  </span>
                  <span className="mt-0.5 text-[10px] font-bold text-orange-600">
                    Report
                  </span>
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative flex flex-col items-center justify-center py-1 text-[10px] font-semibold transition ${
                  active ? 'text-[#0B1F3A]' : 'text-slate-500'
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${active ? 'text-orange-500' : 'text-slate-400'}`}
                />
                <span className="mt-0.5">{item.label}</span>
                {item.badge !== undefined && (
                  <span className="absolute top-0.5 right-3.5 h-4 min-w-4 rounded-full bg-red-600 px-1 text-[9px] font-bold leading-4 text-white">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
