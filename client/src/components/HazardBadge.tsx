import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Construction,
  HelpCircle,
  Layers,
  Minus,
  ShieldCheck,
  Waves,
} from 'lucide-react';
import { HAZARD_META, type HazardType, type Severity, type VerificationStatus } from '../types';

export const HazardIcon: React.FC<{
  type: HazardType;
  className?: string;
}> = ({ type, className = 'w-4 h-4' }) => {
  switch (type) {
    case 'pothole':
      return <AlertTriangle className={className} />;
    case 'speed_bump':
      return <Waves className={className} />;
    case 'damaged_road':
      return <Construction className={className} />;
    case 'uneven_surface':
      return <Layers className={className} />;
    default:
      return <HelpCircle className={className} />;
  }
};

export const HazardTypeChip: React.FC<{ type: HazardType; compact?: boolean }> = ({
  type,
  compact = false,
}) => {
  const meta = HAZARD_META[type];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${meta.bg} ${meta.border} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{ color: meta.color }}
    >
      <HazardIcon type={type} className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      {compact ? meta.shortLabel : meta.label}
    </span>
  );
};

export const SeverityBadge: React.FC<{ severity: Severity }> = ({ severity }) => {
  const styles: Record<Severity, string> = {
    High: 'bg-red-600 text-white border-red-700/20',
    Medium: 'bg-orange-100 text-orange-800 border-orange-300',
    Low: 'bg-slate-100 text-slate-700 border-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${styles[severity]}`}
    >
      {severity === 'High' && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />}
      {severity === 'Medium' && <Minus className="w-3 h-3" />}
      {severity}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: VerificationStatus }> = ({ status }) => {
  if (status === 'Verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
        <ShieldCheck className="w-3 h-3" />
        Verified
      </span>
    );
  }
  if (status === 'Resolved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
        <CheckCircle2 className="w-3 h-3" />
        Resolved
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
      <Clock className="w-3 h-3" />
      Pending
    </span>
  );
};

export const DemoBadge: React.FC = () => (
  <span
    title="Seeded demonstration hazard — not a live real-world report"
    className="inline-flex items-center rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700"
  >
    DEMO
  </span>
);
