import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  LabAnalyticsSummary,
  LabAuditLogEntry,
  LabProviderId,
  VERIFICATION_STATUSES,
  VerificationHistoryEntry,
  VerificationRecord,
  VerificationStatus
} from '../../src/lab/types';

interface LabDbState {
  records: Record<string, VerificationRecord>;
  discoveredMovieIds: number[];
  auditLogs: LabAuditLogEntry[];
}

export interface UpsertVerificationInput {
  tmdbId: number;
  title: string;
  releaseYear?: number | null;
  posterPath?: string | null;
  rating?: number;
  genres?: string[];
  provider: LabProviderId;
  serverUsed?: string;
  observedResolution?: string;
  status: VerificationStatus;
  notes?: string;
  testedAt?: string;
}

export interface VerificationQueryOptions {
  search?: string;
  status?: VerificationStatus | 'all';
  provider?: LabProviderId | 'all';
  resolution?: string;
  sortBy?: 'updatedAt' | 'testedAt' | 'title' | 'tmdbId' | 'releaseYear' | 'rating' | 'status';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

const VALID_PROVIDERS = new Set<LabProviderId>(['cinezo', 'cinesrc']);
const VALID_STATUSES = new Set<VerificationStatus>(VERIFICATION_STATUSES);

class LabVerificationStore {
  private dbDir = path.join(process.cwd(), 'server', 'data');
  private dbPath = path.join(process.cwd(), 'server', 'data', 'lab-discovery-db.json');
  private state: LabDbState;

  constructor() {
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): LabDbState {
    try {
      if (fs.existsSync(this.dbPath)) {
        const raw = fs.readFileSync(this.dbPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<LabDbState>;
        return {
          records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
          discoveredMovieIds: Array.isArray(parsed.discoveredMovieIds)
            ? parsed.discoveredMovieIds.filter((n) => Number.isInteger(n) && n > 0)
            : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : []
        };
      }
    } catch (err) {
      console.warn('[LabVerificationStore] Failed loading persisted store, starting fresh:', err);
    }
    return {
      records: {},
      discoveredMovieIds: [],
      auditLogs: []
    };
  }

  private saveToDisk(): void {
    try {
      if (!fs.existsSync(this.dbDir)) {
        fs.mkdirSync(this.dbDir, { recursive: true });
      }
      const tempPath = `${this.dbPath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tempPath, this.dbPath);
    } catch (err) {
      console.error('[LabVerificationStore] Failed saving store to disk:', err);
    }
  }

  public makeRecordId(provider: LabProviderId, tmdbId: number): string {
    return `${provider}_${Math.trunc(tmdbId)}`;
  }

  public registerDiscoveredMovies(tmdbIds: number[]): void {
    const existingSet = new Set(this.state.discoveredMovieIds);
    let changed = false;
    for (const id of tmdbIds) {
      const cleanId = Math.trunc(Number(id));
      if (Number.isInteger(cleanId) && cleanId > 0 && !existingSet.has(cleanId)) {
        existingSet.add(cleanId);
        changed = true;
      }
    }
    if (changed) {
      // Keep bounded to avoid unbounded disk growth
      this.state.discoveredMovieIds = Array.from(existingSet).slice(-10000);
      this.saveToDisk();
    }
  }

  public validateInput(input: UpsertVerificationInput): UpsertVerificationInput {
    const tmdbId = Math.trunc(Number(input.tmdbId));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      throw new Error('INVALID_TMDB_ID');
    }
    if (!VALID_PROVIDERS.has(input.provider)) {
      throw new Error('INVALID_PROVIDER');
    }
    if (!VALID_STATUSES.has(input.status)) {
      throw new Error('INVALID_STATUS');
    }

    const title = String(input.title || '').trim().slice(0, 300);
    if (!title) {
      throw new Error('MISSING_TITLE');
    }

    const releaseYear =
      input.releaseYear !== undefined && input.releaseYear !== null && Number.isFinite(Number(input.releaseYear))
        ? Math.trunc(Number(input.releaseYear))
        : null;

    const rating =
      input.rating !== undefined && Number.isFinite(Number(input.rating))
        ? Number(Math.max(0, Math.min(10, Number(input.rating))).toFixed(1))
        : 0;

    const genres = Array.isArray(input.genres)
      ? input.genres.map((g) => String(g).trim().slice(0, 60)).filter(Boolean).slice(0, 15)
      : [];

    return {
      tmdbId,
      title,
      releaseYear: releaseYear && releaseYear >= 1880 && releaseYear <= 2100 ? releaseYear : null,
      posterPath: input.posterPath ? String(input.posterPath).trim().slice(0, 500) : null,
      rating,
      genres,
      provider: input.provider,
      serverUsed: String(input.serverUsed || '').trim().slice(0, 120),
      observedResolution: String(input.observedResolution || '').trim().slice(0, 40),
      status: input.status,
      notes: String(input.notes || '').trim().slice(0, 2000),
      testedAt: input.testedAt && !Number.isNaN(Date.parse(input.testedAt)) ? new Date(input.testedAt).toISOString() : undefined
    };
  }

  public upsertRecord(
    rawInput: UpsertVerificationInput,
    admin: { uid: string; email: string }
  ): { record: VerificationRecord; created: boolean } {
    const input = this.validateInput(rawInput);
    const id = this.makeRecordId(input.provider, input.tmdbId);
    const existing = this.state.records[id];
    const nowIso = new Date().toISOString();
    const testedAt = input.testedAt || nowIso;

    const historyEntry: VerificationHistoryEntry = {
      id: `hist_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: nowIso,
      adminUid: admin.uid,
      adminEmail: admin.email,
      previousStatus: existing ? existing.status : null,
      newStatus: input.status,
      serverUsed: input.serverUsed || '',
      observedResolution: input.observedResolution || '',
      notes: input.notes || ''
    };

    const nextRecord: VerificationRecord = {
      id,
      tmdbId: input.tmdbId,
      title: input.title,
      releaseYear: input.releaseYear ?? (existing?.releaseYear || null),
      posterPath: input.posterPath ?? (existing?.posterPath || null),
      rating: input.rating ?? (existing?.rating || 0),
      genres: input.genres && input.genres.length > 0 ? input.genres : (existing?.genres || []),
      provider: input.provider,
      serverUsed: input.serverUsed || '',
      observedResolution: input.observedResolution || '',
      status: input.status,
      notes: input.notes || '',
      testedByUid: admin.uid,
      testedByEmail: admin.email,
      testedAt,
      updatedAt: nowIso,
      history: existing
        ? [historyEntry, ...existing.history].slice(0, 50)
        : [historyEntry]
    };

    this.state.records[id] = nextRecord;
    this.registerDiscoveredMovies([input.tmdbId]);

    this.appendAuditLog({
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: existing ? 'VERIFICATION_UPDATED' : 'VERIFICATION_CREATED',
      targetId: id,
      details: `${existing ? 'Updated' : 'Recorded'} ${input.provider.toUpperCase()} verification for "${input.title}" (TMDB #${input.tmdbId}): ${input.status}${input.observedResolution ? ` @ ${input.observedResolution}` : ''}`
    });

    this.saveToDisk();
    return { record: nextRecord, created: !existing };
  }

  public syncExternalRecords(
    incomingRecords: VerificationRecord[],
    admin: { uid: string; email: string }
  ): { mergedCount: number } {
    let mergedCount = 0;
    for (const rec of incomingRecords) {
      if (!rec || !VALID_PROVIDERS.has(rec.provider) || !VALID_STATUSES.has(rec.status)) {
        continue;
      }
      const cleanTmdbId = Math.trunc(Number(rec.tmdbId));
      if (!Number.isInteger(cleanTmdbId) || cleanTmdbId <= 0) continue;

      const id = this.makeRecordId(rec.provider, cleanTmdbId);
      const current = this.state.records[id];
      const incomingTime = Date.parse(rec.updatedAt || rec.testedAt || '');
      const currentTime = current ? Date.parse(current.updatedAt || current.testedAt || '') : 0;

      if (!current || (Number.isFinite(incomingTime) && incomingTime > currentTime)) {
        this.state.records[id] = {
          ...rec,
          id,
          tmdbId: cleanTmdbId,
          history: Array.isArray(rec.history) ? rec.history.slice(0, 50) : []
        };
        mergedCount++;
      }
    }

    if (mergedCount > 0) {
      this.registerDiscoveredMovies(incomingRecords.map((r) => r.tmdbId));
      this.appendAuditLog({
        adminUid: admin.uid,
        adminEmail: admin.email,
        action: 'SYNC_FIRESTORE',
        details: `Synchronized ${mergedCount} verification record(s) from Firestore cloud store.`
      });
      this.saveToDisk();
    }

    return { mergedCount };
  }

  public deleteRecord(
    provider: LabProviderId,
    tmdbId: number,
    admin: { uid: string; email: string }
  ): VerificationRecord | null {
    const id = this.makeRecordId(provider, tmdbId);
    const existing = this.state.records[id];
    if (!existing) return null;

    delete this.state.records[id];
    this.appendAuditLog({
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'VERIFICATION_DELETED',
      targetId: id,
      details: `Deleted ${provider.toUpperCase()} verification record for "${existing.title}" (TMDB #${existing.tmdbId})`
    });
    this.saveToDisk();
    return existing;
  }

  public getAllRecords(): VerificationRecord[] {
    return Object.values(this.state.records);
  }

  public queryRecords(options: VerificationQueryOptions = {}): {
    items: VerificationRecord[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  } {
    let list = this.getAllRecords();

    if (options.search && options.search.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          String(r.tmdbId).includes(q) ||
          r.serverUsed.toLowerCase().includes(q) ||
          r.observedResolution.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q) ||
          r.testedByEmail.toLowerCase().includes(q)
      );
    }

    if (options.status && options.status !== 'all') {
      list = list.filter((r) => r.status === options.status);
    }

    if (options.provider && options.provider !== 'all') {
      list = list.filter((r) => r.provider === options.provider);
    }

    if (options.resolution && options.resolution !== 'all') {
      const targetRes = options.resolution.toLowerCase();
      list = list.filter((r) => r.observedResolution.toLowerCase().includes(targetRes));
    }

    const sortBy = options.sortBy || 'updatedAt';
    const sortDir = options.sortDir === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title) * sortDir;
        case 'tmdbId':
          return (a.tmdbId - b.tmdbId) * sortDir;
        case 'releaseYear':
          return ((a.releaseYear || 0) - (b.releaseYear || 0)) * sortDir;
        case 'rating':
          return ((a.rating || 0) - (b.rating || 0)) * sortDir;
        case 'status':
          return a.status.localeCompare(b.status) * sortDir;
        case 'testedAt':
          return (Date.parse(a.testedAt) - Date.parse(b.testedAt)) * sortDir;
        case 'updatedAt':
        default:
          return (Date.parse(a.updatedAt) - Date.parse(b.updatedAt)) * sortDir;
      }
    });

    const total = list.length;
    const pageSize = Math.max(1, Math.min(100, Math.trunc(options.pageSize || 20)));
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, Math.trunc(options.page || 1)));
    const start = (page - 1) * pageSize;

    return {
      items: list.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages
    };
  }

  public getAnalytics(): LabAnalyticsSummary {
    const records = this.getAllRecords();

    // Group best status per unique movie TMDB ID (prioritizing Cinezo, or highest verification tier)
    const movieMap = new Map<number, VerificationRecord[]>();
    let cinezoRecords = 0;
    let cinesrcRecords = 0;
    let lastUpdatedAt: string | null = null;

    for (const rec of records) {
      if (rec.provider === 'cinezo') cinezoRecords++;
      if (rec.provider === 'cinesrc') cinesrcRecords++;

      if (!lastUpdatedAt || Date.parse(rec.updatedAt) > Date.parse(lastUpdatedAt)) {
        lastUpdatedAt = rec.updatedAt;
      }

      const list = movieMap.get(rec.tmdbId) || [];
      list.push(rec);
      movieMap.set(rec.tmdbId, list);
    }

    const discoveredSet = new Set<number>(this.state.discoveredMovieIds);
    for (const id of movieMap.keys()) {
      discoveredSet.add(id);
    }

    let totalMoviesTested = 0;
    let confirmed4kPlaybackVerified = 0;
    let confirmed4kAvailable = 0;
    let no4kAvailable = 0;
    let playbackErrors = 0;
    let explicitlyNotTestedMovies = 0;

    for (const [, movieRecords] of movieMap) {
      const testedRecords = movieRecords.filter((r) => r.status !== 'Not tested');
      if (testedRecords.length === 0) {
        explicitlyNotTestedMovies++;
        continue;
      }

      totalMoviesTested++;
      const statuses = new Set(testedRecords.map((r) => r.status));

      if (statuses.has('4K playback verified')) {
        confirmed4kPlaybackVerified++;
      } else if (statuses.has('4K available')) {
        confirmed4kAvailable++;
      } else if (statuses.has('No 4K available')) {
        no4kAvailable++;
      } else if (statuses.has('Playback/server error')) {
        playbackErrors++;
      }
    }

    const totalDiscoveredMovies = discoveredSet.size;
    const awaitingTesting = Math.max(0, totalDiscoveredMovies - totalMoviesTested) + 0 * explicitlyNotTestedMovies;

    return {
      totalDiscoveredMovies,
      totalMoviesTested,
      confirmed4kTotal: confirmed4kPlaybackVerified + confirmed4kAvailable,
      confirmed4kPlaybackVerified,
      confirmed4kAvailable,
      no4kAvailable,
      playbackErrors,
      awaitingTesting,
      totalVerificationRecords: records.length,
      cinezoRecords,
      cinesrcRecords,
      lastUpdatedAt
    };
  }

  public appendAuditLog(entry: Omit<LabAuditLogEntry, 'id' | 'timestamp'>): LabAuditLogEntry {
    const logEntry: LabAuditLogEntry = {
      id: `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    this.state.auditLogs.unshift(logEntry);
    if (this.state.auditLogs.length > 500) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 500);
    }
    this.saveToDisk();
    return logEntry;
  }

  public getAuditLogs(limit = 100): LabAuditLogEntry[] {
    return this.state.auditLogs.slice(0, Math.max(1, Math.min(500, limit)));
  }

  private sanitizeCsvCell(value: unknown): string {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) {
      text = `'${text}`;
    }
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }

  public exportRecords(
    format: 'json' | 'csv',
    filters: VerificationQueryOptions,
    admin: { uid: string; email: string }
  ): { content: string; contentType: string; filename: string; count: number } {
    const queried = this.queryRecords({ ...filters, page: 1, pageSize: 10000 });
    const records = queried.items;
    const stamp = new Date().toISOString().slice(0, 10);

    this.appendAuditLog({
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: format === 'csv' ? 'EXPORT_CSV' : 'EXPORT_JSON',
      details: `Exported ${records.length} verification record(s) as ${format.toUpperCase()}.`
    });

    if (format === 'csv') {
      const headers = [
        'Record ID',
        'TMDB ID',
        'Movie Title',
        'Release Year',
        'Provider Tested',
        'Server Used',
        'Observed Resolution',
        'Verification Status',
        'Rating',
        'Genres',
        'Notes',
        'Tested By Admin',
        'Tested At',
        'Updated At',
        'History Count'
      ];

      const rows = records.map((r) =>
        [
          r.id,
          r.tmdbId,
          r.title,
          r.releaseYear ?? '',
          r.provider,
          r.serverUsed,
          r.observedResolution,
          r.status,
          r.rating,
          r.genres.join('; '),
          r.notes,
          r.testedByEmail,
          r.testedAt,
          r.updatedAt,
          r.history.length
        ]
          .map((cell) => this.sanitizeCsvCell(cell))
          .join(',')
      );

      return {
        content: [headers.join(','), ...rows].join('\r\n'),
        contentType: 'text/csv; charset=utf-8',
        filename: `ultra-4k-discovery-lab-${stamp}.csv`,
        count: records.length
      };
    }

    return {
      content: JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          exportedBy: admin.email,
          totalRecords: records.length,
          analytics: this.getAnalytics(),
          records
        },
        null,
        2
      ),
      contentType: 'application/json; charset=utf-8',
      filename: `ultra-4k-discovery-lab-${stamp}.json`,
      count: records.length
    };
  }
}

export const labVerificationStore = new LabVerificationStore();
