import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
  XOctagon
} from 'lucide-react';
import { VerificationStatus } from '../types';

interface StatusBadgeProps {
  status: VerificationStatus;
  compact?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, compact = false }) => {
  const styles: Record<
    VerificationStatus,
    { container: string; icon: React.ReactNode; shortLabel: string }
  > = {
    '4K playback verified': {
      container: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
      icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
      shortLabel: '4K Verified'
    },
    '4K available': {
      container: 'border-blue-500/35 bg-blue-500/12 text-blue-300',
      icon: <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />,
      shortLabel: '4K Available'
    },
    'Not tested': {
      container: 'border-zinc-700/70 bg-zinc-800/70 text-zinc-300',
      icon: <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
      shortLabel: 'Not Tested'
    },
    'No 4K available': {
      container: 'border-amber-500/35 bg-amber-500/12 text-amber-300',
      icon: <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
      shortLabel: 'No 4K'
    },
    'Playback/server error': {
      container: 'border-rose-500/35 bg-rose-500/12 text-rose-300',
      icon: <XOctagon className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
      shortLabel: 'Error'
    }
  };

  const cfg = styles[status] || styles['Not tested'];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium leading-none ${cfg.container} ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
      }`}
    >
      {cfg.icon}
      <span>{compact ? cfg.shortLabel : status}</span>
    </span>
  );
};

export const VerifiedAdminSeal: React.FC = () => (
  <span className="inline-flex items-center gap-1.5 rounded-md border border-violet-500/35 bg-violet-500/12 px-2 py-1 text-[11px] font-medium text-violet-200">
    <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />
    <span>Admin RBAC</span>
  </span>
);
