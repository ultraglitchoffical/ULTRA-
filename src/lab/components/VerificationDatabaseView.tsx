import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  Film,
  FileJson,
  FileSpreadsheet,
  Search,
  Trash2
} from 'lucide-react';
import {
  buildCineSrcTestUrl,
  buildCinezoTestUrl,
  LabProviderId,
  OBSERVED_RESOLUTIONS,
  VERIFICATION_STATUSES,
  VerificationRecord,
  VerificationStatus
} from '../types';
import { StatusBadge } from './StatusBadge';

interface VerificationDatabaseViewProps {
  records: VerificationRecord[];
  onEditRecord: (record: VerificationRecord) => void;
  onDeleteRecord: (provider: LabProviderId, tmdbId: number) => Promise<void>;
  onExport: (
    format: 'json' | 'csv',
    filters: {
      search: string;
      status: VerificationStatus | 'all';
      provider: LabProviderId | 'all';
      resolution: string;
      sortBy: string;
      sortDir: 'asc' | 'desc';
    }
  ) => Promise<void>;
}

type SortField = 'updatedAt' | 'testedAt' | 'title' | 'tmdbId' | 'releaseYear' | 'rating' | 'status';

export const VerificationDatabaseView: React.FC<VerificationDatabaseViewProps> = ({
  records,
  onEditRecord,
  onDeleteRecord,
  onExport
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<VerificationStatus | 'all'>('all');
  const [providerFilter, setProviderFilter] = useState<LabProviderId | 'all'>('all');
  const [resolutionFilter, setResolutionFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortField>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'json' | 'csv' | null>(null);

  const pageSize = 15;

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (providerFilter !== 'all' && r.provider !== providerFilter) return false;
      if (resolutionFilter !== 'all' && !r.observedResolution.toLowerCase().includes(resolutionFilter.toLowerCase())) {
        return false;
      }
      if (q) {
        const hay = `${r.title} ${r.tmdbId} ${r.serverUsed} ${r.observedResolution} ${r.notes} ${r.testedByEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'tmdbId':
          return (a.tmdbId - b.tmdbId) * dir;
        case 'releaseYear':
          return ((a.releaseYear || 0) - (b.releaseYear || 0)) * dir;
        case 'rating':
          return ((a.rating || 0) - (b.rating || 0)) * dir;
        case 'status':
          return a.status.localeCompare(b.status) * dir;
        case 'testedAt':
          return (Date.parse(a.testedAt) - Date.parse(b.testedAt)) * dir;
        case 'updatedAt':
        default:
          return (Date.parse(a.updatedAt) - Date.parse(b.updatedAt)) * dir;
      }
    });

    return filtered;
  }, [records, search, statusFilter, providerFilter, resolutionFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = filteredAndSorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleExportClick = async (format: 'json' | 'csv') => {
    setExportingFormat(format);
    try {
      await onExport(format, {
        search,
        status: statusFilter,
        provider: providerFilter,
        resolution: resolutionFilter,
        sortBy,
        sortDir
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDeleteConfirm = async (rec: VerificationRecord) => {
    setDeletingId(rec.id);
    try {
      await onDeleteRecord(rec.provider, rec.tmdbId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter & Export Toolbar */}
      <div className="rounded-xl border border-white/10 bg-[#0D0F18] p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 flex-1">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, TMDB ID, server, notes, admin..."
                className="w-full rounded-lg border border-white/12 bg-[#141726] pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as VerificationStatus | 'all');
                setPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
            >
              <option value="all">All Statuses</option>
              {VERIFICATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={providerFilter}
              onChange={(e) => {
                setProviderFilter(e.target.value as LabProviderId | 'all');
                setPage(1);
              }}
              aria-label="Filter by provider"
              className="rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
            >
              <option value="all">All Providers</option>
              <option value="cinezo">Cinezo (Primary)</option>
              <option value="cinesrc">CineSRC (Alt)</option>
            </select>

            <select
              value={resolutionFilter}
              onChange={(e) => {
                setResolutionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by observed resolution"
              className="rounded-lg border border-white/12 bg-[#141726] px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
            >
              <option value="all">All Resolutions</option>
              {OBSERVED_RESOLUTIONS.map((res) => (
                <option key={res} value={res}>
                  {res}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-white/12 bg-[#141726] overflow-hidden">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortField)}
                aria-label="Sort records by"
                className="bg-transparent px-2.5 py-2 text-xs text-zinc-200 focus:outline-none"
              >
                <option value="updatedAt" className="bg-[#141726]">Updated</option>
                <option value="testedAt" className="bg-[#141726]">Tested At</option>
                <option value="title" className="bg-[#141726]">Title</option>
                <option value="tmdbId" className="bg-[#141726]">TMDB ID</option>
                <option value="releaseYear" className="bg-[#141726]">Year</option>
                <option value="status" className="bg-[#141726]">Status</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                title={`Sort ${sortDir === 'asc' ? 'descending' : 'ascending'}`}
                className="px-2.5 py-2 border-l border-white/10 text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                <ArrowDownUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => handleExportClick('csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#141726] hover:bg-[#1C2035] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              {exportingFormat === 'csv' ? 'Exporting...' : 'CSV'}
            </button>

            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => handleExportClick('json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-500/15 hover:bg-violet-500/25 px-3 py-2 text-xs font-medium text-violet-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              {exportingFormat === 'json' ? (
                <Download className="w-3.5 h-3.5 animate-bounce" />
              ) : (
                <FileJson className="w-3.5 h-3.5 text-violet-300" />
              )}
              {exportingFormat === 'json' ? 'Exporting...' : 'JSON'}
            </button>
          </div>
        </div>

        <div className="text-xs text-zinc-400 tabular-nums">
          Showing <strong className="text-zinc-200">{pagedRecords.length}</strong> of{' '}
          <strong className="text-zinc-200">{filteredAndSorted.length}</strong> matching verification record(s)
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/10 bg-[#0D0F18] overflow-hidden">
        {pagedRecords.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Film className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm font-medium text-zinc-200">No verification records match</p>
            <p className="text-xs text-zinc-500">
              Test movies in Discovery or clear active filters to view stored verification results.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-white/10 bg-[#121523] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="py-3 px-4">Movie</th>
                  <th className="py-3 px-3">Provider & Server</th>
                  <th className="py-3 px-3">Observed Res</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Tested By</th>
                  <th className="py-3 px-3">Tested / Updated</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {pagedRecords.map((rec) => {
                  const directUrl =
                    rec.provider === 'cinezo'
                      ? buildCinezoTestUrl(rec.tmdbId)
                      : buildCineSrcTestUrl(rec.tmdbId);

                  return (
                    <tr key={rec.id} className="hover:bg-white/[0.025] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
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
                          <div className="min-w-0 max-w-[230px]">
                            <div className="font-semibold text-white truncate">{rec.title}</div>
                            <div className="text-[11px] text-zinc-400 font-mono-code">
                              TMDB #{rec.tmdbId} {rec.releaseYear ? `· ${rec.releaseYear}` : ''}
                            </div>
                            {rec.notes && (
                              <div className="text-[11px] text-zinc-500 truncate mt-0.5" title={rec.notes}>
                                {rec.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold uppercase text-zinc-200">{rec.provider}</div>
                        <div className="text-[11px] text-zinc-400">
                          {rec.serverUsed || 'Auto / Default'}
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono-code text-zinc-200">
                        {rec.observedResolution || 'Unknown'}
                      </td>

                      <td className="py-3 px-3">
                        <StatusBadge status={rec.status} compact />
                      </td>

                      <td className="py-3 px-3">
                        <div className="text-zinc-300 truncate max-w-[170px]">{rec.testedByEmail}</div>
                        <div className="text-[10px] text-zinc-500 tabular-nums">
                          {rec.history.length} history revision(s)
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono-code text-[11px] text-zinc-400 tabular-nums">
                        <div>{new Date(rec.updatedAt).toLocaleDateString()}</div>
                        <div className="text-[10px] text-zinc-500">
                          {new Date(rec.updatedAt).toLocaleTimeString()}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        {confirmDeleteId === rec.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === rec.id}
                              onClick={() => handleDeleteConfirm(rec)}
                              className="rounded bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              {deletingId === rec.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-white/12 bg-white/5 hover:bg-white/10 px-2 py-1 text-[11px] text-zinc-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={directUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Open in ${rec.provider}`}
                              className="rounded-md border border-white/10 bg-[#141726] hover:bg-[#1D2238] p-1.5 text-zinc-300 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => onEditRecord(rec)}
                              title="Edit verification & view history"
                              className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/15 hover:bg-violet-500/25 px-2.5 py-1.5 text-[11px] font-medium text-violet-200 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.id)}
                              title="Delete verification record"
                              className="rounded-md border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 p-1.5 text-rose-300 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0D0F18] px-4 py-3">
          <span className="text-xs text-zinc-400 tabular-nums">
            Page <strong className="text-white">{safePage}</strong> of{' '}
            <strong className="text-white">{totalPages}</strong>
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#141726] hover:bg-[#1C2035] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#141726] hover:bg-[#1C2035] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
