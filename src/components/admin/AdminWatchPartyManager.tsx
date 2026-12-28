import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Film,
  History,
  Lock,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  XCircle
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { watchPartyService } from '../../services/watchPartyService';
import {
  WatchPartyAdminRoomSummary,
  WatchPartyCleanupLogEntry,
  WatchPartyCleanupWorkerStats
} from '../../types/watchParty';

type RoomFilter = 'all' | 'active' | 'abandoned' | 'eligible' | 'expired';

function formatRelativeTime(timestampMs: number): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return 'Unknown';
  const diffMs = Math.max(0, Date.now() - timestampMs);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h ago`;
}

function formatRemainingCountdown(ms: number | null): string {
  if (ms === null) return 'Protected (Active Viewers)';
  if (ms <= 0) return 'Eligible now';
  const totalMinutes = Math.ceil(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m left`;
  return `${hours}h ${minutes}m left`;
}

export const AdminWatchPartyManager: React.FC = () => {
  const { showToast } = useToast();

  const [rooms, setRooms] = useState<WatchPartyAdminRoomSummary[]>([]);
  const [logs, setLogs] = useState<WatchPartyCleanupLogEntry[]>([]);
  const [worker, setWorker] = useState<WatchPartyCleanupWorkerStats | null>(null);
  const [stats, setStats] = useState({
    total: 0,
    activeCount: 0,
    abandonedCount: 0,
    eligibleForCleanupCount: 0,
    expiredCount: 0
  });

  const [filter, setFilter] = useState<RoomFilter>('all');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRunningCleanup, setIsRunningCleanup] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Confirm modal states
  const [roomPendingDelete, setRoomPendingDelete] = useState<WatchPartyAdminRoomSummary | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [isDeletingRoom, setIsDeletingRoom] = useState(false);
  const [confirmAbandonedPurge, setConfirmAbandonedPurge] = useState(false);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoading(true);
      setErrorMessage(null);
      try {
        const [roomsRes, logsRes] = await Promise.all([
          watchPartyService.adminListRooms(filter, search),
          watchPartyService.adminGetCleanupLogs(100)
        ]);
        setRooms(roomsRes.rooms);
        setStats(roomsRes.stats);
        setWorker(roomsRes.worker || logsRes.worker || null);
        setLogs(logsRes.logs);
      } catch (err: any) {
        const msg = err?.message || 'Unable to load Watch Party rooms.';
        setErrorMessage(msg);
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [filter, search]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const handleRunCleanup = async (includeAllAbandoned: boolean) => {
    setIsRunningCleanup(true);
    setConfirmAbandonedPurge(false);
    try {
      const result = await watchPartyService.adminRunCleanup(includeAllAbandoned);
      if (result.skippedConcurrent) {
        showToast('A cleanup sweep is already running cleanly.', 'info');
      } else if (result.failedCount > 0) {
        showToast(
          `Cleanup finished: ${result.expiredCount} removed, ${result.failedCount} failed (logged for review).`,
          'warning'
        );
      } else if (result.expiredCount > 0) {
        showToast(
          `Cleaned up ${result.expiredCount} Watch Party ${result.expiredCount === 1 ? 'room' : 'rooms'}.`,
          'success'
        );
      } else {
        showToast('No rooms met the cleanup criteria.', 'info');
      }
      await loadAll(true);
    } catch (err: any) {
      showToast(err?.message || 'Cleanup sweep failed.', 'error');
    } finally {
      setIsRunningCleanup(false);
    }
  };

  const handleConfirmDeleteRoom = async () => {
    if (!roomPendingDelete) return;
    setIsDeletingRoom(true);
    try {
      const res = await watchPartyService.adminDeleteRoom(
        roomPendingDelete.id,
        deleteReason.trim() || undefined
      );
      showToast(
        `Removed "${res.partyName}" (${res.roomCode})${
          res.participantsDisconnected > 0
            ? ` • ${res.participantsDisconnected} participant(s) disconnected`
            : ''
        }.`,
        'success'
      );
      setRoomPendingDelete(null);
      setDeleteReason('');
      await loadAll(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete Watch Party room.', 'error');
    } finally {
      setIsDeletingRoom(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Summary Cards */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Radio className="w-5 h-5 text-emerald-400" />
              <span>Watch Party Rooms &amp; 24-Hour Inactivity Cleanup</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Rooms with zero active participants and zero meaningful activity for 24 consecutive hours
              expire automatically. Rooms with active viewers are never terminated for being paused.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll(false)}
              disabled={isLoading}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRunCleanup(false)}
              disabled={isRunningCleanup}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Clock className={`w-3.5 h-3.5 ${isRunningCleanup ? 'animate-spin' : ''}`} />
              <span>Expire 24h+ Inactive</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmAbandonedPurge(true)}
              disabled={isRunningCleanup || stats.abandonedCount === 0}
              className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-45 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove Abandoned ({stats.abandonedCount})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Rooms</p>
            <p className="text-xl font-extrabold text-emerald-400 mt-1">{stats.activeCount}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Abandoned (0 Viewers)</p>
            <p className="text-xl font-extrabold text-amber-300 mt-1">{stats.abandonedCount}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">24h+ Ready to Expire</p>
            <p className="text-xl font-extrabold text-rose-300 mt-1">{stats.eligibleForCleanupCount}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Expired / Ended</p>
            <p className="text-xl font-extrabold text-slate-300 mt-1">{stats.expiredCount}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Cleanup Worker</p>
            <p className="text-xs font-bold text-white mt-1.5 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  worker?.running ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
              />
              <span>{worker?.running ? 'Scheduled' : 'Idle'}</span>
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Runs: {worker?.totalRuns ?? 0} • Cleaned: {worker?.totalExpired ?? 0}
            </p>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by room name, code, host, or movie/show..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'active', label: `Active (${stats.activeCount})` },
                { id: 'abandoned', label: `Abandoned (${stats.abandonedCount})` },
                { id: 'eligible', label: `24h+ Ready (${stats.eligibleForCleanupCount})` },
                { id: 'expired', label: `Expired (${stats.expiredCount})` }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-2 rounded-xl text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-black'
                    : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Rooms Inventory */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-slate-300" />
            <span>Rooms ({rooms.length})</span>
          </h3>
        </div>

        {isLoading && rooms.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading Watch Party rooms...</div>
        ) : rooms.length === 0 ? (
          <div className="p-10 rounded-xl bg-slate-950/50 border border-slate-800/70 text-center text-xs text-slate-400">
            No Watch Party rooms match this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {rooms.map((room) => {
              const isTerminal =
                room.status === 'EXPIRED' || room.status === 'ENDED' || room.status === 'CANCELLED';
              return (
                <div
                  key={room.id}
                  className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white truncate max-w-xs">
                        {room.partyName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/10 text-slate-200 font-mono text-[10px] font-bold">
                        {room.roomCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          room.status === 'EXPIRED'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : room.status === 'ENDED' || room.status === 'CANCELLED'
                            ? 'bg-slate-700/50 text-slate-300'
                            : room.participantCount > 0
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {room.status}
                      </span>
                      {room.privacy === 'private' && (
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-semibold flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          Private
                        </span>
                      )}
                      {room.isEligibleForCleanup && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 text-[10px] font-bold">
                          24h+ Inactive
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 truncate">
                      {room.content?.title || 'Untitled'}{' '}
                      <span className="text-slate-500">
                        • Host: <strong className="text-slate-300">{room.hostName}</strong>{' '}
                        ({room.hostIsGuest ? 'Guest' : 'Member'}) • Provider: {room.selectedServer}
                      </span>
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          {room.participantCount}/{room.maxParticipants} viewers
                          {room.waitingCount > 0 ? ` (+${room.waitingCount} waiting)` : ''}
                        </span>
                      </span>
                      <span>
                        Last meaningful activity:{' '}
                        <strong className="text-slate-200">
                          {formatRelativeTime(room.lastActivityAt)}
                        </strong>
                      </span>
                      <span>
                        Expires in:{' '}
                        <strong
                          className={
                            room.participantCount > 0
                              ? 'text-emerald-300'
                              : room.isEligibleForCleanup
                              ? 'text-rose-300'
                              : 'text-amber-300'
                          }
                        >
                          {isTerminal ? 'Already expired/ended' : formatRemainingCountdown(room.timeRemainingMs)}
                        </strong>
                      </span>
                    </div>

                    {room.expirationReason && (
                      <p className="text-[11px] text-rose-300/90">{room.expirationReason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isTerminal && (
                      <button
                        type="button"
                        onClick={() => {
                          setRoomPendingDelete(room);
                          setDeleteReason('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Room</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cleanup Audit History */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-slate-300" />
            <span>Cleanup &amp; Expiration History ({logs.length})</span>
          </h3>
        </div>

        {logs.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-950/50 border border-slate-800/70 text-center text-xs text-slate-400">
            No cleanup actions have been recorded yet.
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {entry.status === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : entry.status === 'failed' ? (
                      <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <span className="font-bold text-white uppercase text-[10px]">
                      {entry.action.replace(/_/g, ' ')}
                    </span>
                    {entry.roomCode && (
                      <span className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-[10px] text-slate-200">
                        {entry.roomCode}
                      </span>
                    )}
                    {entry.partyName && (
                      <span className="text-slate-200 font-semibold truncate max-w-xs">
                        {entry.partyName}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 uppercase px-1.5 py-0.5 rounded bg-slate-800">
                      {entry.triggerSource}
                    </span>
                    {entry.retryCount > 0 && (
                      <span className="text-[10px] text-amber-300 font-mono">
                        retries: {entry.retryCount}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {entry.reason || 'Cleanup executed'}
                    {entry.triggeredByEmail ? ` • Actor: ${entry.triggeredByEmail}` : ''}
                  </p>
                </div>

                <span className="text-[10px] text-slate-500 font-mono shrink-0">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Modal: Manual Single Room Delete */}
      {roomPendingDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0D111A] border border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">Delete Watch Party Room?</h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  You are about to remove <strong className="text-white">{roomPendingDelete.partyName}</strong> (
                  <span className="font-mono">{roomPendingDelete.roomCode}</span>).{' '}
                  {roomPendingDelete.participantCount > 0
                    ? `${roomPendingDelete.participantCount} active participant(s) will be disconnected immediately.`
                    : 'All temporary session, invite, and waiting-room records for this room will be cleared.'}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300">
                Removal Reason (Optional, logged for audit)
              </label>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                maxLength={180}
                placeholder="e.g. Abandoned room cleanup / Admin moderation"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/40"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRoomPendingDelete(null)}
                disabled={isDeletingRoom}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteRoom()}
                disabled={isDeletingRoom}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
              >
                {isDeletingRoom ? 'Removing...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Purge All Abandoned Rooms */}
      {confirmAbandonedPurge && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0D111A] border border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">Remove All Abandoned Rooms?</h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  This will immediately expire and clean up all{' '}
                  <strong className="text-white">{stats.abandonedCount}</strong> abandoned Watch Party
                  rooms that currently have zero active participants. Active rooms with viewers will remain untouched.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAbandonedPurge(false)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleRunCleanup(true)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
              >
                Remove All Abandoned
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
