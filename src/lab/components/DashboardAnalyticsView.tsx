import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  Film,
  ShieldCheck,
  Sparkles,
  XOctagon
} from 'lucide-react';
import { LabAnalyticsSummary, VerificationRecord } from '../types';
import { StatusBadge } from './StatusBadge';

interface DashboardAnalyticsViewProps {
  analytics: LabAnalyticsSummary;
  recentRecords: VerificationRecord[];
  onNavigate: (tab: 'discover' | 'database' | 'audit') => void;
  onInspectRecord: (record: VerificationRecord) => void;
}

export const DashboardAnalyticsView: React.FC<DashboardAnalyticsViewProps> = ({
  analytics,
  recentRecords,
  onNavigate,
  onInspectRecord
}) => {
  const verifiedRate =
    analytics.totalMoviesTested > 0
      ? Math.round((analytics.confirmed4kTotal / analytics.totalMoviesTested) * 100)
      : 0;

  const cards = [
    {
      label: 'Total Movies Discovered',
      value: analytics.totalDiscoveredMovies,
      sub: 'Catalog titles tracked in Lab',
      icon: <Film className="w-4 h-4 text-violet-400" />,
      accent: 'border-violet-500/25'
    },
    {
      label: 'Total Movies Tested',
      value: analytics.totalMoviesTested,
      sub: `${analytics.totalVerificationRecords} provider record(s)`,
      icon: <Database className="w-4 h-4 text-blue-400" />,
      accent: 'border-blue-500/25'
    },
    {
      label: 'Confirmed 4K Movies',
      value: analytics.confirmed4kTotal,
      sub: `${analytics.confirmed4kPlaybackVerified} playback verified · ${analytics.confirmed4kAvailable} 4K available`,
      icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
      accent: 'border-emerald-500/25'
    },
    {
      label: 'Movies Without 4K',
      value: analytics.no4kAvailable,
      sub: 'Confirmed HD / SD only',
      icon: <AlertCircle className="w-4 h-4 text-amber-400" />,
      accent: 'border-amber-500/25'
    },
    {
      label: 'Playback / Server Errors',
      value: analytics.playbackErrors,
      sub: 'Failed or unreachable streams',
      icon: <XOctagon className="w-4 h-4 text-rose-400" />,
      accent: 'border-rose-500/25'
    },
    {
      label: 'Awaiting Testing',
      value: analytics.awaitingTesting,
      sub: 'Discovered movies not yet verified',
      icon: <Clock className="w-4 h-4 text-zinc-400" />,
      accent: 'border-white/10'
    }
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className={`rounded-xl border ${card.accent} bg-[#0D0F18] p-5 flex flex-col justify-between gap-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">{card.label}</span>
              <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/8 flex items-center justify-center">
                {card.icon}
              </div>
            </div>
            <div>
              <div className="text-3xl font-bold tracking-tight text-white tabular-nums">
                {card.value.toLocaleString()}
              </div>
              <p className="text-xs text-zinc-500 mt-1">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Breakdown & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#0D0F18] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">4K Verification Breakdown</h2>
            <span className="text-xs font-mono-code text-violet-300 tabular-nums">
              {verifiedRate}% 4K Yield
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between text-zinc-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  4K Playback Verified
                </span>
                <span className="font-mono-code tabular-nums">{analytics.confirmed4kPlaybackVerified}</span>
              </div>
              <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{
                    width: `${
                      analytics.totalMoviesTested
                        ? Math.min(100, (analytics.confirmed4kPlaybackVerified / analytics.totalMoviesTested) * 100)
                        : 0
                    }%`
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-zinc-300">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  4K Available (Server Listed)
                </span>
                <span className="font-mono-code tabular-nums">{analytics.confirmed4kAvailable}</span>
              </div>
              <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all"
                  style={{
                    width: `${
                      analytics.totalMoviesTested
                        ? Math.min(100, (analytics.confirmed4kAvailable / analytics.totalMoviesTested) * 100)
                        : 0
                    }%`
                  }}
                />
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-white/8 bg-[#121522] p-3">
                <div className="text-[11px] text-zinc-400">Cinezo (Primary)</div>
                <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                  {analytics.cinezoRecords}
                </div>
              </div>
              <div className="rounded-lg border border-white/8 bg-[#121522] p-3">
                <div className="text-[11px] text-zinc-400">CineSRC (Alternative)</div>
                <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                  {analytics.cinesrcRecords}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer"
            >
              Discover & Test Movies
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('database')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
            >
              Open Records Database
            </button>
          </div>
        </div>

        {/* Recent Verification Activity */}
        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0D0F18] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Recent Verifications</h2>
            <button
              type="button"
              onClick={() => onNavigate('database')}
              className="text-xs text-violet-300 hover:text-violet-200 transition-colors cursor-pointer"
            >
              View all records →
            </button>
          </div>

          {recentRecords.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center space-y-2">
              <p className="text-sm text-zinc-300 font-medium">No movies verified yet</p>
              <p className="text-xs text-zinc-500">
                Open Movie Discovery to launch titles in Cinezo and record actual 4K playback results.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {recentRecords.slice(0, 6).map((rec) => (
                <div
                  key={rec.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {rec.posterPath ? (
                      <img
                        src={rec.posterPath}
                        alt={rec.title}
                        className="w-9 h-12 rounded object-cover border border-white/10 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-12 rounded bg-[#141726] border border-white/10 flex items-center justify-center shrink-0">
                        <Film className="w-4 h-4 text-zinc-600" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectRecord(rec)}
                          className="text-sm font-semibold text-white hover:text-violet-300 truncate text-left cursor-pointer"
                        >
                          {rec.title}
                        </button>
                        <span className="text-[11px] font-mono-code text-zinc-500">
                          #{rec.tmdbId}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-400 flex flex-wrap gap-x-2">
                        <span className="uppercase text-zinc-300 font-medium">{rec.provider}</span>
                        <span>· {rec.observedResolution || 'Unspecified resolution'}</span>
                        <span>· {rec.serverUsed || 'Default server'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <StatusBadge status={rec.status} compact />
                    <span className="text-[10px] font-mono-code text-zinc-500">
                      {new Date(rec.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
