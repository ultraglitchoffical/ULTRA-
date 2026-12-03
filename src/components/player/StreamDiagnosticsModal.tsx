// ULTRA+ Stream Diagnostics & Auto-Failover Inspection Modal
// Allows users and administrators to view real-time playback logs, adblock tests, and VidFast failover events

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Zap,
  CheckCircle2,
  X,
  Trash2,
  Copy,
  Check,
  Server,
  ArrowRight
} from 'lucide-react';
import { streamDiagnosticsService, StreamDiagnosticLog } from '../../services/streamDiagnosticsService';
import { browserProtectionService, BrowserDetectionResult } from '../../services/browserProtectionService';

interface StreamDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentProviderId?: string;
  onSwitchToVidfast?: () => void;
}

export const StreamDiagnosticsModal: React.FC<StreamDiagnosticsModalProps> = ({
  isOpen,
  onClose,
  currentProviderId = 'vidfast',
  onSwitchToVidfast
}) => {
  const [logs, setLogs] = useState<StreamDiagnosticLog[]>([]);
  const [report, setReport] = useState<BrowserDetectionResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<'all' | 'failover' | 'adblock' | 'connection'>('all');

  useEffect(() => {
    if (!isOpen) return;

    const unsub = streamDiagnosticsService.subscribe(setLogs);
    browserProtectionService.getReport(false).then(setReport);

    return unsub;
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopyLogs = () => {
    const text = logs
      .map(
        l =>
          `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.level.toUpperCase()}] [${l.category.toUpperCase()}] ${l.title}: ${l.message}`
      )
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const filteredLogs = logs.filter(l => {
    if (filter === 'all') return true;
    return l.category === filter;
  });

  const isProtected = report?.protectionStatus === 'protected';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-2xl max-h-[85vh] bg-[#0A0D14] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-200"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-white/10 bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400 shadow-inner">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>Stream Diagnostics &amp; Failover Inspector</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
                    LIVE
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Real-time telemetry, AdBlock health status, and auto-switch triggers.
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Status Quick Grid */}
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-b border-white/10 bg-black/40">
            {/* Active Provider */}
            <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">Active Server</span>
                <p className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-purple-400" />
                  <span>{currentProviderId.toUpperCase()}</span>
                  {currentProviderId.toLowerCase() === 'vidfast' && (
                    <span className="text-[10px] text-emerald-400 font-normal">(Failover Active)</span>
                  )}
                </p>
              </div>
              {(currentProviderId.toLowerCase() === 'vidspark' || currentProviderId.toLowerCase() === 'strigil') && onSwitchToVidfast && isProtected && (
                <button
                  onClick={() => {
                    onSwitchToVidfast();
                    onClose();
                  }}
                  className="px-2.5 py-1 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-sm"
                >
                  <Zap className="w-3 h-3" />
                  <span>Switch to VidFast</span>
                </button>
              )}
            </div>

            {/* AdBlock Status */}
            <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">AdBlock Detector</span>
                <p className="text-sm font-bold flex items-center gap-1.5">
                  {isProtected ? (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-400">Protected ({report?.browserDisplayName || 'Browser'})</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-4 h-4 text-amber-400" />
                      <span className="text-amber-400">Not Detected</span>
                    </>
                  )}
                </p>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  isProtected
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                }`}
              >
                {isProtected ? 'Auto-Switch Enabled' : 'Manual Selection'}
              </span>
            </div>
          </div>

          {/* Failover Policy Explainer */}
          <div className="px-5 py-3 bg-gradient-to-r from-purple-900/20 via-transparent to-transparent border-b border-white/5 flex items-center gap-2 text-xs">
            <Zap className="w-4 h-4 text-purple-400 shrink-0" />
            <p className="text-slate-300 text-[11px] leading-tight">
              <strong>Failover Policy:</strong> <strong>Vidspark</strong> is the primary provider. If Vidspark experiences an unavailable stream or connection issue, playback gracefully transitions or offers alternative verified mirrors (NXSHA, VidCore, VidFast, CinemaOS).
            </p>
          </div>

          {/* Filter Bar & Action Bar */}
          <div className="px-5 py-3 flex items-center justify-between gap-2 border-b border-white/10 bg-white/[0.01]">
            <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
              {(['all', 'failover', 'adblock', 'connection'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1 rounded-xl font-medium transition-colors cursor-pointer text-xs capitalize ${
                    filter === f
                      ? 'bg-white/20 text-white font-bold'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {f === 'all' ? 'All Logs' : f}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleCopyLogs}
                className="px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Copy log text"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                onClick={() => streamDiagnosticsService.clearLogs()}
                className="p-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                title="Clear logs"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Logs Terminal Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2 font-mono text-xs max-h-[380px] bg-black/60">
            {filteredLogs.length === 0 ? (
              <div className="py-12 text-center text-slate-500 space-y-1">
                <p>No diagnostics events matching filter.</p>
                <p className="text-[11px]">Stream events will appear here in real-time.</p>
              </div>
            ) : (
              filteredLogs.map(log => {
                let badgeColor = 'bg-blue-500/10 text-blue-300 border-blue-500/20';
                if (log.level === 'error') badgeColor = 'bg-rose-500/10 text-rose-300 border-rose-500/20';
                if (log.level === 'warn') badgeColor = 'bg-amber-500/10 text-amber-300 border-amber-500/20';
                if (log.level === 'success') badgeColor = 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20';

                return (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-mono">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.2 rounded border text-[9px] uppercase font-bold ${badgeColor}`}>
                          {log.category}
                        </span>
                        <span className="uppercase text-slate-400">{log.provider}</span>
                      </div>
                    </div>
                    <p className="text-white font-semibold text-xs">{log.title}</p>
                    <p className="text-slate-400 text-[11px] leading-relaxed">{log.message}</p>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-white/10 bg-white/[0.02] flex items-center justify-between text-xs text-slate-400">
            <span>Powered by ULTRA+ Stream Health Engine</span>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
