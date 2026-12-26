import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  Waves,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthScreenProps {
  onSuccess: () => void;
  onCancel?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess, onCancel }) => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (kind: 'driver' | 'admin') => {
    setMode('login');
    setError(null);
    if (kind === 'driver') {
      setEmail('driver@speedbumpmap.demo');
      setPassword('Password123!');
    } else {
      setEmail('admin@speedbumpmap.demo');
      setPassword('AdminPassword123!');
    }
  };

  return (
    <div className="mx-auto max-w-md py-4 sm:py-8">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60">
        <div className="bg-gradient-to-br from-[#0B1F3A] to-[#193A66] px-6 py-7 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-500 shadow-lg shadow-orange-500/30">
              <Waves className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold">
                SpeedBump <span className="text-orange-400">Map</span>
              </h1>
              <p className="text-xs text-slate-300">
                Sign in to report, verify, or manage hazards
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-white/10 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'login' ? 'bg-white text-[#0B1F3A]' : 'text-slate-200 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'register'
                  ? 'bg-white text-[#0B1F3A]'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/25 hover:bg-orange-600 transition disabled:opacity-60"
          >
            {submitting
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Free Account'}
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-indigo-900">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Demo Accounts (Local Evaluation)
            </div>
            <p className="mt-1 text-[11px] text-indigo-700">
              Prefill credentials to explore driver reporting or the Municipal Admin Dashboard.
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => fillDemo('driver')}
                className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 transition"
              >
                Use Driver Demo
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 transition"
              >
                Use Admin Demo
              </button>
            </div>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="w-full py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700"
            >
              Continue browsing public map
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
