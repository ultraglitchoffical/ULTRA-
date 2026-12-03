import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { LabAuditLogEntry } from '../types';

interface AuditLogViewProps {
  logs: LabAuditLogEntry[];
  isLoading: boolean;
  onRefresh: () => void;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({
  logs,
  isLoading,
  onRefresh
}) => {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#0D0F18] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white">Immutable Admin Audit Trail</h2>
          <p className="text-xs text-zinc-400">
            Server-logged administrator sessions, verification mutations, cloud syncs, and exports.
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#141726] hover:bg-[#1D2238] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Logs
        </button>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#0D0F18] overflow-hidden">
        {logs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ShieldAlert className="w-7 h-7 text-zinc-600 mx-auto" />
            <p className="text-sm text-zinc-300">No audit events recorded yet</p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-code text-[11px] font-semibold text-violet-300 bg-violet-500/12 border border-violet-500/30 rounded px-2 py-0.5">
                      {entry.action}
                    </span>
                    <span className="font-medium text-zinc-200">{entry.adminEmail}</span>
                    {entry.targetId && (
                      <span className="font-mono-code text-[11px] text-zinc-500">
                        ({entry.targetId})
                      </span>
                    )}
                  </div>
                  <p className="text-zinc-400 leading-relaxed">{entry.details}</p>
                </div>

                <div className="font-mono-code text-[11px] text-zinc-500 shrink-0 tabular-nums">
                  {new Date(entry.timestamp).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
