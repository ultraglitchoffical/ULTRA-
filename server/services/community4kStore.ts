import crypto from 'crypto';
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import {
  Community4kCatalogSections,
  Community4kCatalogStats,
  Community4kConfidenceCategory,
  Community4kFlag,
  Community4kGenre,
  Community4kHistoryEntry,
  Community4kModerationLog,
  Community4kModerationOverview,
  Community4kMovieDetailResponse,
  Community4kMovieSummary,
  Community4kProvider,
  Community4kReport,
  Community4kReportStatus,
  Community4kSuspension,
  GroundingSource,
  WatchTestSeenEntry,
  WatchTestSeenReason
} from '../../src/types/community4k';
import { supabaseAdmin } from './supabaseServer';
import { playbackConfigStore } from './playbackConfigStore';

interface PersistedMovieMeta {
  tmdbId: number;
  title: string;
  releaseYear: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  tmdbRating: number;
  genres: Community4kGenre[];
  updatedAt: string;
}

export interface Verified4kRestorationRecord {
  tmdbId: number;
  title: string;
  releaseYear: number | null;
  restorationNote: string;
  sources: GroundingSource[];
  verifiedAt: string;
}

interface PersistedCommunity4kDatabase {
  version: number;
  movies: Record<string, PersistedMovieMeta>;
  reports: Community4kReport[];
  flags: Community4kFlag[];
  history: Community4kHistoryEntry[];
  suspensions: Community4kSuspension[];
  moderationLogs: Community4kModerationLog[];
  watchTestSeenByUser: Record<string, WatchTestSeenEntry[]>;
  verifiedRestorations: Record<string, Verified4kRestorationRecord>;
}

export interface UpsertCommunityReportInput {
  tmdbId: number;
  provider: Community4kProvider;
  title: string;
  releaseYear?: number | null;
  posterPath?: string | null;
  backdropPath?: string | null;
  tmdbRating?: number;
  genres?: Community4kGenre[];
  serverName?: string;
  observedResolution?: string;
  status: Community4kReportStatus;
  playbackVerified: boolean;
  notes?: string;
}

const VALID_PROVIDERS: Community4kProvider[] = ['cinezo', 'cinesrc'];
const VALID_STATUSES: Community4kReportStatus[] = [
  'Not Tested',
  '4K Available',
  '4K Playback Verified',
  'No 4K Available',
  'Playback Error'
];

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_FILE_PATH = path.resolve(DATA_DIR, 'community-4k-db.json');

function createEmptyDb(): PersistedCommunity4kDatabase {
  return {
    version: 1,
    movies: {},
    reports: [],
    flags: [],
    history: [],
    suspensions: [],
    moderationLogs: [],
    watchTestSeenByUser: {},
    verifiedRestorations: {}
  };
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizePosterUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://image.tmdb.org/')) return trimmed.slice(0, 400);
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed.slice(0, 200);
  return null;
}

function sanitizeGenres(genres: unknown): Community4kGenre[] {
  if (!Array.isArray(genres)) return [];
  return genres
    .filter((g) => g && typeof g.name === 'string' && Number.isFinite(Number(g.id)))
    .map((g) => ({
      id: Number(g.id),
      name: String(g.name).trim().slice(0, 48)
    }))
    .slice(0, 8);
}

function hasServiceRoleKey(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.length > 20);
}

function maskPublicEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '';
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export class Community4kStore {
  private db: PersistedCommunity4kDatabase;
  public readonly priorityEvents = new EventEmitter();

  constructor() {
    this.priorityEvents.setMaxListeners(100);
    this.db = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedCommunity4kDatabase {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(DB_FILE_PATH)) {
        const empty = createEmptyDb();
        fs.writeFileSync(DB_FILE_PATH, JSON.stringify(empty, null, 2), 'utf8');
        return empty;
      }
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedCommunity4kDatabase>;
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        movies: parsed.movies && typeof parsed.movies === 'object' ? parsed.movies : {},
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        flags: Array.isArray(parsed.flags) ? parsed.flags : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        suspensions: Array.isArray(parsed.suspensions) ? parsed.suspensions : [],
        moderationLogs: Array.isArray(parsed.moderationLogs) ? parsed.moderationLogs : [],
        watchTestSeenByUser:
          parsed.watchTestSeenByUser && typeof parsed.watchTestSeenByUser === 'object'
            ? parsed.watchTestSeenByUser
            : {},
        verifiedRestorations:
          parsed.verifiedRestorations && typeof parsed.verifiedRestorations === 'object'
            ? parsed.verifiedRestorations
            : {}
      };
    } catch {
      return createEmptyDb();
    }
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${DB_FILE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.db, null, 2), 'utf8');
      fs.renameSync(tmpPath, DB_FILE_PATH);
    } catch (err) {
      console.error('[Community4kStore] Persist failed:', err);
    }
  }

  private async mirrorToSupabase(fn: () => Promise<void>): Promise<void> {
    if (!hasServiceRoleKey()) return;
    try {
      await fn();
    } catch {
      // Non-blocking: remote SQL migration might not yet be applied in dashboard
    }
  }

  public registerMoviesFromFeed(
    movies: Array<{
      tmdbId: number;
      title: string;
      year?: number;
      posterPath: string | null;
      backdropPath: string | null;
      rating: number;
      genres: Community4kGenre[];
    }>
  ): void {
    let changed = false;
    const nowIso = new Date().toISOString();
    for (const m of movies) {
      const id = Number(m.tmdbId);
      if (!Number.isInteger(id) || id <= 0) continue;
      const key = String(id);
      const existing = this.db.movies[key];
      const next: PersistedMovieMeta = {
        tmdbId: id,
        title: sanitizeText(m.title, 180) || existing?.title || `Movie #${id}`,
        releaseYear: typeof m.year === 'number' && m.year > 1880 ? m.year : existing?.releaseYear ?? null,
        posterPath: sanitizePosterUrl(m.posterPath) ?? existing?.posterPath ?? null,
        backdropPath: sanitizePosterUrl(m.backdropPath) ?? existing?.backdropPath ?? null,
        tmdbRating: typeof m.rating === 'number' ? Number(m.rating.toFixed(1)) : existing?.tmdbRating ?? 0,
        genres: m.genres?.length ? sanitizeGenres(m.genres) : existing?.genres ?? [],
        updatedAt: nowIso
      };
      if (
        !existing ||
        existing.title !== next.title ||
        existing.posterPath !== next.posterPath ||
        existing.tmdbRating !== next.tmdbRating
      ) {
        this.db.movies[key] = next;
        changed = true;
      }
    }
    if (changed) {
      // Keep movie reference metadata bounded to 600 most recently updated + all movies that have reports
      const reportedIds = new Set(this.db.reports.map((r) => String(r.tmdbId)));
      const keys = Object.keys(this.db.movies);
      if (keys.length > 600) {
        const removable = keys
          .filter((k) => !reportedIds.has(k))
          .sort((a, b) => this.db.movies[a].updatedAt.localeCompare(this.db.movies[b].updatedAt));
        for (const k of removable.slice(0, keys.length - 600)) {
          delete this.db.movies[k];
        }
      }
      this.persist();
    }
  }

  public getUserSuspension(userId: string): Community4kSuspension | null {
    const found = this.db.suspensions.find((s) => s.userId === userId && s.active);
    if (!found) return null;
    if (found.expiresAt && new Date(found.expiresAt).getTime() <= Date.now()) {
      found.active = false;
      found.updatedAt = new Date().toISOString();
      this.persist();
      return null;
    }
    return found;
  }

  public computeMovieSummary(
    tmdbId: number,
    fallbackMeta?: Partial<PersistedMovieMeta>
  ): Community4kMovieSummary {
    const meta = this.db.movies[String(tmdbId)];
    const activeReports = this.db.reports.filter(
      (r) => r.tmdbId === tmdbId && r.moderationStatus !== 'removed' && r.status !== 'Not Tested'
    );

    let available4kCount = 0;
    let verifiedPlaybackCount = 0;
    let no4kCount = 0;
    let playbackErrorCount = 0;
    let cinezoReportCount = 0;
    let cinesrcReportCount = 0;
    let cinezoPositive4kCount = 0;
    let cinesrcPositive4kCount = 0;
    let cinesrcNo4kCount = 0;
    let cinesrcAdminOverridePositive = false;
    let hasAdminOverride = false;
    let lastVerifiedAt: string | null = null;
    const providersTestedSet = new Set<Community4kProvider>();

    const sortedByRecent = [...activeReports].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );

    for (const report of sortedByRecent) {
      providersTestedSet.add(report.provider);
      const isPositive4k = report.status === '4K Available' || (report.status === '4K Playback Verified' && report.playbackVerified);

      if (report.provider === 'cinezo') {
        cinezoReportCount += 1;
        if (isPositive4k) cinezoPositive4kCount += 1;
      }
      if (report.provider === 'cinesrc') {
        cinesrcReportCount += 1;
        if (isPositive4k) {
          cinesrcPositive4kCount += 1;
          if (report.adminOverride) cinesrcAdminOverridePositive = true;
        } else if (report.status === 'No 4K Available') {
          cinesrcNo4kCount += 1;
        }
      }

      if (report.status === '4K Available') {
        available4kCount += 1;
      } else if (report.status === '4K Playback Verified' && report.playbackVerified) {
        verifiedPlaybackCount += 1;
        if (report.adminOverride) {
          hasAdminOverride = true;
        }
        if (!lastVerifiedAt || report.updatedAt > lastVerifiedAt) {
          lastVerifiedAt = report.updatedAt;
        }
      } else if (report.status === 'No 4K Available') {
        no4kCount += 1;
      } else if (report.status === 'Playback Error') {
        playbackErrorCount += 1;
      }
    }

    // Also include playbackConfigStore quality records for real-time parity
    const cfgRecords = playbackConfigStore.getFullConfig().qualityRecords;
    const cinesrcCfg = cfgRecords.find((q) => q.tmdbId === tmdbId && q.providerId === 'cinesrc');
    const cinezoCfg = cfgRecords.find((q) => q.tmdbId === tmdbId && q.providerId === 'cinezo');
    const cinesrcCfgPositive = Boolean(
      cinesrcCfg && (cinesrcCfg.status === '4k_available' || cinesrcCfg.status === '4k_verified')
    );
    const cinezoCfgPositive = Boolean(
      cinezoCfg && (cinezoCfg.status === '4k_available' || cinezoCfg.status === '4k_verified')
    );
    if (cinezoCfgPositive && cinezoPositive4kCount === 0) {
      cinezoPositive4kCount = 1;
    }
    if (cinesrcCfgPositive && cinesrcPositive4kCount === 0) {
      cinesrcPositive4kCount = 1;
    }

    const cinesrcSupports4k = Boolean(
      cinesrcAdminOverridePositive ||
      (cinesrcPositive4kCount > 0 && cinesrcPositive4kCount >= cinesrcNo4kCount)
    );
    const primaryMovieProvider: Community4kProvider = cinesrcSupports4k ? 'cinesrc' : 'cinezo';

    // Strict Confidence Classification:
    // Never treat a single unverified availability report (or uncorroborated single user playback report)
    // as Community Verified 4K. Require admin verification OR >= 2 verified playback confirmations
    // outnumbering "No 4K Available" reports.
    let category: Community4kConfidenceCategory = 'Needs Testing';
    if (hasAdminOverride || (verifiedPlaybackCount >= 2 && verifiedPlaybackCount > no4kCount)) {
      category = 'Community Verified 4K';
    } else if (available4kCount + verifiedPlaybackCount >= 1) {
      category = '4K Available';
    } else if (no4kCount >= 1) {
      category = 'No 4K Available';
    } else if (playbackErrorCount >= 1) {
      category = 'Playback Error';
    }

    const mostRecent = sortedByRecent[0] || null;
    const latestReportFallback = activeReports[0];

    return {
      tmdbId,
      title:
        fallbackMeta?.title ||
        meta?.title ||
        latestReportFallback?.title ||
        `Movie #${tmdbId}`,
      releaseYear:
        fallbackMeta?.releaseYear ??
        meta?.releaseYear ??
        latestReportFallback?.releaseYear ??
        null,
      posterPath:
        fallbackMeta?.posterPath ??
        meta?.posterPath ??
        latestReportFallback?.posterPath ??
        null,
      backdropPath: fallbackMeta?.backdropPath ?? meta?.backdropPath ?? null,
      tmdbRating:
        fallbackMeta?.tmdbRating ??
        meta?.tmdbRating ??
        latestReportFallback?.tmdbRating ??
        0,
      genres:
        (fallbackMeta?.genres && fallbackMeta.genres.length > 0
          ? fallbackMeta.genres
          : meta?.genres || latestReportFallback?.genres) || [],
      category,
      totalReports: activeReports.length,
      available4kCount,
      verifiedPlaybackCount,
      no4kCount,
      playbackErrorCount,
      cinezoReportCount,
      cinesrcReportCount,
      cinezoPositive4kCount,
      cinesrcPositive4kCount,
      cinesrcSupports4k,
      primaryMovieProvider,
      providersTested: Array.from(providersTestedSet),
      mostRecentStatus: mostRecent ? mostRecent.status : null,
      mostRecentProvider: mostRecent ? mostRecent.provider : null,
      lastReportedAt: mostRecent ? mostRecent.updatedAt : null,
      lastVerifiedAt,
      hasAdminOverride
    };
  }

  public getPublicReportView(report: Community4kReport, viewerUid?: string, isAdmin = false): Community4kReport {
    const isOwner = Boolean(viewerUid && viewerUid === report.userId);
    return {
      ...report,
      userEmail: isAdmin || isOwner ? report.userEmail : maskPublicEmail(report.userEmail)
    };
  }

  public getMovieDetail(
    tmdbId: number,
    viewer?: { uid: string; role: 'admin' | 'user' }
  ): Community4kMovieDetailResponse {
    const summary = this.computeMovieSummary(tmdbId);
    const isAdmin = viewer?.role === 'admin';
    const rawReports = this.db.reports
      .filter((r) => r.tmdbId === tmdbId && (isAdmin || r.moderationStatus !== 'removed'))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const reports = rawReports.map((r) => this.getPublicReportView(r, viewer?.uid, isAdmin));

    const myReports: Partial<Record<Community4kProvider, Community4kReport>> = {};
    if (viewer?.uid) {
      for (const r of rawReports) {
        if (r.userId === viewer.uid && r.moderationStatus !== 'removed') {
          myReports[r.provider] = this.getPublicReportView(r, viewer.uid, isAdmin);
        }
      }
    }

    const history = this.db.history
      .filter((h) => h.tmdbId === tmdbId)
      .slice(0, 40)
      .map((h) => ({
        ...h,
        actorEmail: isAdmin || (viewer?.uid && viewer.uid === h.actorUserId)
          ? h.actorEmail
          : maskPublicEmail(h.actorEmail)
      }));

    const suspension = viewer?.uid ? this.getUserSuspension(viewer.uid) : null;

    return {
      tmdbId,
      summary,
      reports,
      myReports,
      history,
      isSuspended: Boolean(suspension),
      suspensionReason: suspension?.reason || null
    };
  }

  public upsertUserReport(
    input: UpsertCommunityReportInput,
    user: { uid: string; email: string; displayName: string; role: 'admin' | 'user' }
  ): { report: Community4kReport; created: boolean; summary: Community4kMovieSummary } {
    const suspension = this.getUserSuspension(user.uid);
    if (suspension) {
      throw new Error(`USER_SUSPENDED:${suspension.reason}`);
    }

    if (!Number.isInteger(input.tmdbId) || input.tmdbId <= 0) {
      throw new Error('INVALID_TMDB_ID');
    }
    if (!VALID_PROVIDERS.includes(input.provider)) {
      throw new Error('INVALID_PROVIDER');
    }
    if (!VALID_STATUSES.includes(input.status)) {
      throw new Error('INVALID_STATUS');
    }
    if (input.status === '4K Playback Verified' && input.playbackVerified !== true) {
      throw new Error('PLAYBACK_CONFIRMATION_REQUIRED');
    }

    const nowIso = new Date().toISOString();
    const cleanTitle = sanitizeText(input.title, 180) || `Movie #${input.tmdbId}`;
    const cleanPoster = sanitizePosterUrl(input.posterPath);
    const cleanBackdrop = sanitizePosterUrl(input.backdropPath);
    const cleanGenres = sanitizeGenres(input.genres);
    const cleanYear =
      typeof input.releaseYear === 'number' && input.releaseYear > 1880
        ? input.releaseYear
        : null;
    const cleanRating =
      typeof input.tmdbRating === 'number' && Number.isFinite(input.tmdbRating)
        ? Number(input.tmdbRating.toFixed(1))
        : 0;

    // Persist movie reference metadata
    this.db.movies[String(input.tmdbId)] = {
      tmdbId: input.tmdbId,
      title: cleanTitle,
      releaseYear: cleanYear ?? this.db.movies[String(input.tmdbId)]?.releaseYear ?? null,
      posterPath: cleanPoster ?? this.db.movies[String(input.tmdbId)]?.posterPath ?? null,
      backdropPath: cleanBackdrop ?? this.db.movies[String(input.tmdbId)]?.backdropPath ?? null,
      tmdbRating: cleanRating || this.db.movies[String(input.tmdbId)]?.tmdbRating || 0,
      genres: cleanGenres.length > 0 ? cleanGenres : this.db.movies[String(input.tmdbId)]?.genres || [],
      updatedAt: nowIso
    };

    const existingIdx = this.db.reports.findIndex(
      (r) =>
        r.userId === user.uid &&
        r.tmdbId === input.tmdbId &&
        r.provider === input.provider
    );

    const existing = existingIdx >= 0 ? this.db.reports[existingIdx] : null;
    if (existing && existing.moderationStatus === 'removed' && user.role !== 'admin') {
      throw new Error('REPORT_LOCKED_BY_MODERATION');
    }

    const previousStatus = existing ? existing.status : null;
    const isPlaybackVerified = input.status === '4K Playback Verified' && Boolean(input.playbackVerified);

    const report: Community4kReport = {
      id: existing?.id || `c4k_${input.tmdbId}_${input.provider}_${crypto.randomUUID().slice(0, 8)}`,
      tmdbId: input.tmdbId,
      title: cleanTitle,
      releaseYear: cleanYear,
      posterPath: cleanPoster,
      tmdbRating: cleanRating,
      genres: cleanGenres,
      userId: user.uid,
      userEmail: user.email,
      userDisplayName: sanitizeText(user.displayName, 80) || user.email.split('@')[0] || 'Member',
      provider: input.provider,
      serverName: sanitizeText(input.serverName, 80),
      observedResolution: sanitizeText(input.observedResolution, 40) || 'Unknown',
      status: input.status,
      playbackVerified: isPlaybackVerified,
      notes: sanitizeText(input.notes, 800),
      moderationStatus: existing?.moderationStatus === 'flagged' ? 'flagged' : 'approved',
      adminOverride: user.role === 'admin' && isPlaybackVerified ? true : false,
      flagCount: existing?.flagCount || 0,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso
    };

    const created = existingIdx < 0;
    if (created) {
      this.db.reports.unshift(report);
    } else {
      this.db.reports[existingIdx] = report;
    }

    const historyEntry: Community4kHistoryEntry = {
      id: `hist_${crypto.randomUUID().slice(0, 10)}`,
      reportId: report.id,
      tmdbId: report.tmdbId,
      provider: report.provider,
      actorUserId: user.uid,
      actorEmail: user.email,
      action: created ? 'CREATED' : 'UPDATED',
      previousStatus,
      newStatus: report.status,
      notes: report.notes || undefined,
      createdAt: nowIso
    };
    this.db.history.unshift(historyEntry);
    if (this.db.history.length > 1000) {
      this.db.history = this.db.history.slice(0, 1000);
    }

    if (report.status !== 'Not Tested') {
      this.recordSeenMovieInternal(user.uid, {
        tmdbId: report.tmdbId,
        title: report.title,
        releaseYear: report.releaseYear,
        posterPath: report.posterPath,
        reason: 'reported'
      });
    }

    this.persist();
    this.notifyPriorityUpdate(report.tmdbId, report.provider);

    void this.mirrorToSupabase(async () => {
      await supabaseAdmin.from('community_movies').upsert({
        tmdb_id: report.tmdbId,
        title: report.title,
        release_year: report.releaseYear,
        poster_path: report.posterPath,
        backdrop_path: cleanBackdrop,
        tmdb_rating: report.tmdbRating,
        genres: report.genres,
        updated_at: nowIso
      });
      await supabaseAdmin.from('community_4k_reports').upsert({
        id: report.id,
        tmdb_id: report.tmdbId,
        title: report.title,
        release_year: report.releaseYear,
        poster_path: report.posterPath,
        tmdb_rating: report.tmdbRating,
        genres: report.genres,
        user_id: report.userId,
        user_email: report.userEmail,
        user_display_name: report.userDisplayName,
        provider: report.provider,
        server_name: report.serverName,
        observed_resolution: report.observedResolution,
        status: report.status,
        playback_verified: report.playbackVerified,
        notes: report.notes,
        moderation_status: report.moderationStatus,
        admin_override: report.adminOverride,
        created_at: report.createdAt,
        updated_at: report.updatedAt
      });
    });

    return {
      report,
      created,
      summary: this.computeMovieSummary(report.tmdbId)
    };
  }

  public deleteUserReport(
    provider: Community4kProvider,
    tmdbId: number,
    user: { uid: string; email: string; role: 'admin' | 'user' }
  ): boolean {
    const idx = this.db.reports.findIndex(
      (r) => r.userId === user.uid && r.tmdbId === tmdbId && r.provider === provider
    );
    if (idx < 0) return false;
    const existing = this.db.reports[idx];
    if (existing.moderationStatus === 'removed' && user.role !== 'admin') {
      throw new Error('REPORT_LOCKED_BY_MODERATION');
    }

    this.db.reports.splice(idx, 1);
    this.db.history.unshift({
      id: `hist_${crypto.randomUUID().slice(0, 10)}`,
      reportId: existing.id,
      tmdbId: existing.tmdbId,
      provider: existing.provider,
      actorUserId: user.uid,
      actorEmail: user.email,
      action: 'DELETED',
      previousStatus: existing.status,
      newStatus: 'Not Tested',
      createdAt: new Date().toISOString()
    });
    this.persist();
    this.notifyPriorityUpdate(existing.tmdbId, existing.provider);
    return true;
  }

  public flagReport(
    reportId: string,
    user: { uid: string; email: string },
    input: { reason: string; details?: string }
  ): { flag: Community4kFlag; alreadyFlagged: boolean } {
    const suspension = this.getUserSuspension(user.uid);
    if (suspension) {
      throw new Error(`USER_SUSPENDED:${suspension.reason}`);
    }

    const report = this.db.reports.find((r) => r.id === reportId);
    if (!report || report.moderationStatus === 'removed') {
      throw new Error('REPORT_NOT_FOUND');
    }

    const existingFlag = this.db.flags.find(
      (f) => f.reportId === reportId && f.flaggedByUserId === user.uid
    );
    if (existingFlag) {
      return { flag: existingFlag, alreadyFlagged: true };
    }

    const cleanReason = sanitizeText(input.reason, 120) || 'Inaccurate or outdated report';
    const flag: Community4kFlag = {
      id: `flag_${crypto.randomUUID().slice(0, 10)}`,
      reportId: report.id,
      tmdbId: report.tmdbId,
      flaggedByUserId: user.uid,
      flaggedByEmail: user.email,
      reason: cleanReason,
      details: sanitizeText(input.details, 500),
      status: 'open',
      resolvedBy: null,
      resolvedAt: null,
      createdAt: new Date().toISOString()
    };

    this.db.flags.unshift(flag);
    report.flagCount = this.db.flags.filter(
      (f) => f.reportId === report.id && f.status === 'open'
    ).length;
    if (report.moderationStatus === 'approved') {
      report.moderationStatus = 'flagged';
    }
    this.persist();

    return { flag, alreadyFlagged: false };
  }

  public buildCatalogSections(trendingFeedSummaries: Community4kMovieSummary[]): {
    sections: Community4kCatalogSections;
    allSummaries: Community4kMovieSummary[];
    stats: Community4kCatalogStats;
  } {
    const tmdbIds = new Set<number>();
    for (const key of Object.keys(this.db.movies)) {
      const id = Number(key);
      if (Number.isInteger(id) && id > 0) tmdbIds.add(id);
    }
    for (const r of this.db.reports) {
      tmdbIds.add(r.tmdbId);
    }

    const allSummaries: Community4kMovieSummary[] = [];
    for (const id of tmdbIds) {
      const summary = this.computeMovieSummary(id);
      if (this.isMovieEligibleFor4kCatalog(summary.tmdbId, summary.releaseYear)) {
        allSummaries.push(summary);
      }
    }

    const communityVerified = allSummaries
      .filter((s) => s.category === 'Community Verified 4K')
      .sort((a, b) => {
        if (b.verifiedPlaybackCount !== a.verifiedPlaybackCount) {
          return b.verifiedPlaybackCount - a.verifiedPlaybackCount;
        }
        return (b.lastVerifiedAt || '').localeCompare(a.lastVerifiedAt || '');
      });

    const available4k = allSummaries
      .filter((s) => s.category === '4K Available')
      .sort((a, b) => (b.lastReportedAt || '').localeCompare(a.lastReportedAt || ''));

    const recentlyVerified = allSummaries
      .filter((s) => s.verifiedPlaybackCount > 0 && s.lastVerifiedAt)
      .sort((a, b) => (b.lastVerifiedAt || '').localeCompare(a.lastVerifiedAt || ''));

    const trendingDiscoveries = trendingFeedSummaries.filter(
      (s) => s.available4kCount + s.verifiedPlaybackCount > 0
    );

    const needsTesting = trendingFeedSummaries.filter((s) => s.totalReports === 0);

    const reportedUnavailable = allSummaries
      .filter((s) => s.category === 'No 4K Available' || (s.no4kCount > 0 && s.verifiedPlaybackCount === 0 && s.available4kCount === 0))
      .sort((a, b) => (b.lastReportedAt || '').localeCompare(a.lastReportedAt || ''));

    const activeReports = this.db.reports.filter(
      (r) => r.moderationStatus !== 'removed' && r.status !== 'Not Tested'
    );

    const stats: Community4kCatalogStats = {
      totalTrackedMovies: allSummaries.length,
      totalActiveReports: activeReports.length,
      communityVerifiedCount: communityVerified.length,
      available4kCount: available4k.length,
      no4kCount: reportedUnavailable.length,
      playbackErrorCount: allSummaries.filter((s) => s.category === 'Playback Error').length
    };

    return {
      sections: {
        communityVerified,
        available4k,
        recentlyVerified,
        trendingDiscoveries,
        needsTesting,
        reportedUnavailable
      },
      allSummaries,
      stats
    };
  }

  // -------------------------------------------------------------
  // ADMIN MODERATION OPERATIONS
  // -------------------------------------------------------------

  public getModerationOverview(): Community4kModerationOverview {
    return {
      flags: [...this.db.flags].slice(0, 200),
      reports: [...this.db.reports].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 300),
      suspensions: [...this.db.suspensions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      history: [...this.db.history].slice(0, 200),
      moderationLogs: [...this.db.moderationLogs].slice(0, 200)
    };
  }

  public moderateReport(
    reportId: string,
    admin: { uid: string; email: string },
    patch: {
      action: 'remove' | 'restore' | 'override';
      status?: Community4kReportStatus;
      observedResolution?: string;
      serverName?: string;
      notes?: string;
      playbackVerified?: boolean;
    }
  ): Community4kReport {
    const report = this.db.reports.find((r) => r.id === reportId);
    if (!report) {
      throw new Error('REPORT_NOT_FOUND');
    }

    const nowIso = new Date().toISOString();
    const prevStatus = report.status;

    if (patch.action === 'remove') {
      report.moderationStatus = 'removed';
      report.adminOverride = false;
      report.updatedAt = nowIso;
      this.db.history.unshift({
        id: `hist_${crypto.randomUUID().slice(0, 10)}`,
        reportId: report.id,
        tmdbId: report.tmdbId,
        provider: report.provider,
        actorUserId: admin.uid,
        actorEmail: admin.email,
        action: 'ADMIN_REMOVED',
        previousStatus: prevStatus,
        newStatus: report.status,
        notes: sanitizeText(patch.notes, 300) || 'Removed by administrator moderation',
        createdAt: nowIso
      });
      this.appendModerationLog(admin.email, 'REMOVE_REPORT', 'report', report.id, `Removed ${report.provider} report for "${report.title}" (${report.tmdbId})`);
    } else if (patch.action === 'restore') {
      report.moderationStatus = 'approved';
      report.updatedAt = nowIso;
      this.db.history.unshift({
        id: `hist_${crypto.randomUUID().slice(0, 10)}`,
        reportId: report.id,
        tmdbId: report.tmdbId,
        provider: report.provider,
        actorUserId: admin.uid,
        actorEmail: admin.email,
        action: 'ADMIN_RESTORED',
        previousStatus: prevStatus,
        newStatus: report.status,
        notes: sanitizeText(patch.notes, 300) || 'Restored by administrator moderation',
        createdAt: nowIso
      });
      this.appendModerationLog(admin.email, 'RESTORE_REPORT', 'report', report.id, `Restored ${report.provider} report for "${report.title}" (${report.tmdbId})`);
    } else if (patch.action === 'override') {
      if (patch.status && !VALID_STATUSES.includes(patch.status)) {
        throw new Error('INVALID_STATUS');
      }
      if (patch.status) report.status = patch.status;
      if (patch.observedResolution !== undefined) {
        report.observedResolution = sanitizeText(patch.observedResolution, 40) || report.observedResolution;
      }
      if (patch.serverName !== undefined) {
        report.serverName = sanitizeText(patch.serverName, 80);
      }
      if (patch.notes !== undefined) {
        report.notes = sanitizeText(patch.notes, 800);
      }
      if (patch.playbackVerified !== undefined) {
        report.playbackVerified = Boolean(patch.playbackVerified);
      } else if (report.status === '4K Playback Verified') {
        report.playbackVerified = true;
      }
      report.moderationStatus = 'approved';
      report.adminOverride = true;
      report.updatedAt = nowIso;

      this.db.history.unshift({
        id: `hist_${crypto.randomUUID().slice(0, 10)}`,
        reportId: report.id,
        tmdbId: report.tmdbId,
        provider: report.provider,
        actorUserId: admin.uid,
        actorEmail: admin.email,
        action: 'ADMIN_OVERRIDE',
        previousStatus: prevStatus,
        newStatus: report.status,
        notes: report.notes || 'Corrected by administrator',
        createdAt: nowIso
      });
      this.appendModerationLog(
        admin.email,
        'OVERRIDE_REPORT',
        'report',
        report.id,
        `Set ${report.provider} report on "${report.title}" (${report.tmdbId}) to ${report.status} (${report.observedResolution})`
      );
    }

    this.persist();
    this.notifyPriorityUpdate(report.tmdbId, report.provider);
    return report;
  }

  public resolveFlag(
    flagId: string,
    admin: { uid: string; email: string },
    decision: 'resolved' | 'dismissed',
    removeTargetReport = false
  ): Community4kFlag {
    const flag = this.db.flags.find((f) => f.id === flagId);
    if (!flag) {
      throw new Error('FLAG_NOT_FOUND');
    }

    const nowIso = new Date().toISOString();
    flag.status = decision;
    flag.resolvedBy = admin.email;
    flag.resolvedAt = nowIso;

    const targetReport = this.db.reports.find((r) => r.id === flag.reportId);
    if (targetReport) {
      targetReport.flagCount = this.db.flags.filter(
        (f) => f.reportId === targetReport.id && f.status === 'open'
      ).length;
      if (removeTargetReport) {
        this.moderateReport(targetReport.id, admin, { action: 'remove' });
      } else if (targetReport.flagCount === 0 && targetReport.moderationStatus === 'flagged') {
        targetReport.moderationStatus = 'approved';
      }
    }

    this.appendModerationLog(
      admin.email,
      decision === 'resolved' ? 'RESOLVE_FLAG' : 'DISMISS_FLAG',
      'flag',
      flag.id,
      `${decision.toUpperCase()} flag on report ${flag.reportId}${removeTargetReport ? ' and removed report' : ''}`
    );

    this.persist();
    return flag;
  }

  public suspendUser(
    input: { userId: string; userEmail: string; reason: string; expiresAt?: string | null },
    admin: { email: string }
  ): Community4kSuspension {
    const cleanUid = sanitizeText(input.userId, 128);
    const cleanEmail = sanitizeText(input.userEmail, 160).toLowerCase();
    if (!cleanUid || !cleanEmail) {
      throw new Error('INVALID_TARGET_USER');
    }
    if (cleanEmail === 'victoradesina418@gmail.com' || cleanEmail === 'ultraglitchsupport@gmail.com') {
      throw new Error('CANNOT_SUSPEND_ADMIN');
    }

    const nowIso = new Date().toISOString();
    const cleanReason = sanitizeText(input.reason, 300) || 'Abusive or inaccurate 4K reporting';
    const existingIdx = this.db.suspensions.findIndex((s) => s.userId === cleanUid);

    const record: Community4kSuspension = {
      userId: cleanUid,
      userEmail: cleanEmail,
      reason: cleanReason,
      suspendedByEmail: admin.email,
      active: true,
      expiresAt: input.expiresAt || null,
      createdAt: existingIdx >= 0 ? this.db.suspensions[existingIdx].createdAt : nowIso,
      updatedAt: nowIso
    };

    if (existingIdx >= 0) {
      this.db.suspensions[existingIdx] = record;
    } else {
      this.db.suspensions.unshift(record);
    }

    this.appendModerationLog(admin.email, 'SUSPEND_USER', 'user', cleanUid, `Suspended ${cleanEmail}: ${cleanReason}`);
    this.persist();
    return record;
  }

  public unsuspendUser(userId: string, admin: { email: string }): boolean {
    const existing = this.db.suspensions.find((s) => s.userId === userId && s.active);
    if (!existing) return false;
    existing.active = false;
    existing.updatedAt = new Date().toISOString();
    this.appendModerationLog(admin.email, 'UNSUSPEND_USER', 'user', userId, `Restored reporting privileges for ${existing.userEmail}`);
    this.persist();
    return true;
  }

  private appendModerationLog(
    adminEmail: string,
    action: string,
    targetType: 'report' | 'flag' | 'user',
    targetId: string,
    details: string
  ): void {
    this.db.moderationLogs.unshift({
      id: `mod_${crypto.randomUUID().slice(0, 10)}`,
      adminEmail,
      action,
      targetType,
      targetId,
      details: details.slice(0, 400),
      createdAt: new Date().toISOString()
    });
    if (this.db.moderationLogs.length > 500) {
      this.db.moderationLogs = this.db.moderationLogs.slice(0, 500);
    }
  }

  // -------------------------------------------------------------
  // WATCH TEST QUEUE: SEEN / REPORTED EXCLUSION TRACKING
  // -------------------------------------------------------------

  private recordSeenMovieInternal(
    userId: string,
    input: {
      tmdbId: number;
      title: string;
      releaseYear?: number | null;
      posterPath?: string | null;
      reason: WatchTestSeenReason;
    }
  ): WatchTestSeenEntry {
    const bucket = this.db.watchTestSeenByUser[userId] || [];
    const nowIso = new Date().toISOString();
    const meta = this.db.movies[String(input.tmdbId)];
    const entry: WatchTestSeenEntry = {
      tmdbId: input.tmdbId,
      title: sanitizeText(input.title, 180) || meta?.title || `Movie #${input.tmdbId}`,
      releaseYear:
        typeof input.releaseYear === 'number' && input.releaseYear > 1880
          ? input.releaseYear
          : meta?.releaseYear ?? null,
      posterPath: sanitizePosterUrl(input.posterPath) ?? meta?.posterPath ?? null,
      reason: input.reason,
      seenAt: nowIso
    };

    const existingIdx = bucket.findIndex((e) => e.tmdbId === input.tmdbId);
    if (existingIdx >= 0) {
      bucket[existingIdx] = entry;
    } else {
      bucket.unshift(entry);
    }

    // Cap per-user history cleanly at 10,000 entries matching the max discovery pool
    this.db.watchTestSeenByUser[userId] = bucket.slice(0, 10000);
    return entry;
  }

  public markMovieSeenInWatchTest(
    userId: string,
    input: {
      tmdbId: number;
      title: string;
      releaseYear?: number | null;
      posterPath?: string | null;
      reason?: WatchTestSeenReason;
    }
  ): WatchTestSeenEntry {
    if (!Number.isInteger(input.tmdbId) || input.tmdbId <= 0) {
      throw new Error('INVALID_TMDB_ID');
    }
    const entry = this.recordSeenMovieInternal(userId, {
      tmdbId: input.tmdbId,
      title: input.title,
      releaseYear: input.releaseYear,
      posterPath: input.posterPath,
      reason: input.reason || 'marked_seen'
    });
    this.persist();
    return entry;
  }

  public getUserSeenEntries(userId: string): WatchTestSeenEntry[] {
    return [...(this.db.watchTestSeenByUser[userId] || [])];
  }

  public getUserSeenTmdbIds(userId: string): Set<number> {
    const bucket = this.db.watchTestSeenByUser[userId] || [];
    return new Set(bucket.map((e) => e.tmdbId));
  }

  public getAllReportedTmdbIds(): Set<number> {
    const ids = new Set<number>();
    for (const report of this.db.reports) {
      if (report.moderationStatus !== 'removed' && report.status !== 'Not Tested') {
        ids.add(report.tmdbId);
      }
    }
    return ids;
  }

  public getRecentReportedOrSeenTitles(userId?: string, limit = 30): string[] {
    const titles: string[] = [];
    const seenTitleSet = new Set<string>();
    if (userId) {
      for (const s of this.db.watchTestSeenByUser[userId] || []) {
        if (s.title && !seenTitleSet.has(s.title.toLowerCase())) {
          seenTitleSet.add(s.title.toLowerCase());
          titles.push(s.title);
        }
        if (titles.length >= limit) return titles;
      }
    }
    for (const r of this.db.reports) {
      if (r.moderationStatus !== 'removed' && r.title && !seenTitleSet.has(r.title.toLowerCase())) {
        seenTitleSet.add(r.title.toLowerCase());
        titles.push(r.title);
      }
      if (titles.length >= limit) break;
    }
    return titles;
  }

  // -------------------------------------------------------------
  // REAL-TIME PROVIDER PRIORITY EVENTS & 4K RESTORATION REGISTRY
  // -------------------------------------------------------------

  public notifyPriorityUpdate(tmdbId: number, provider?: string): void {
    const summary = this.computeMovieSummary(tmdbId);
    const cinezoEligible = summary.cinezoPositive4kCount > 0;
    const cinesrcEligible = summary.cinesrcSupports4k;

    // Mirror community positive CineSRC/Cinezo signals into playbackConfigStore so /api/playback/config reflects live truth
    const nowIso = new Date().toISOString();
    if (provider === 'cinesrc') {
      if (cinesrcEligible) {
        void playbackConfigStore.upsertQualityRecord({
          tmdbId,
          title: summary.title,
          providerId: 'cinesrc',
          status: summary.verifiedPlaybackCount > 0 ? '4k_verified' : '4k_available',
          maxResolution: '2160p (4K UHD)',
          verificationSource: summary.hasAdminOverride ? 'admin_verified' : 'user_reported',
          playbackSuccess: true,
          isUserReported: true,
          notes: 'Promoted to primary for this movie in real time via 4K verification.',
          servers: [{ serverName: 'CineSRC Primary (4K)', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: nowIso }],
          lastVerifiedAt: nowIso
        });
      } else {
        void playbackConfigStore.deleteQualityRecord(tmdbId, 'cinesrc');
      }
    } else if (provider === 'cinezo') {
      if (cinezoEligible) {
        void playbackConfigStore.upsertQualityRecord({
          tmdbId,
          title: summary.title,
          providerId: 'cinezo',
          status: summary.verifiedPlaybackCount > 0 ? '4k_verified' : '4k_available',
          maxResolution: '2160p (4K UHD)',
          verificationSource: summary.hasAdminOverride ? 'admin_verified' : 'user_reported',
          playbackSuccess: true,
          isUserReported: true,
          notes: 'Community-verified 4K availability on Cinezo.',
          servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: nowIso }],
          lastVerifiedAt: nowIso
        });
      }
    }

    this.priorityEvents.emit('update', {
      tmdbId,
      cinesrcSupports4k: summary.cinesrcSupports4k,
      cinezoSupports4k: cinezoEligible,
      primaryMovieProvider: summary.primaryMovieProvider,
      title: summary.title,
      timestamp: new Date().toISOString()
    });
  }

  public getCinesrc4kMovieIds(): number[] {
    const candidateIds = new Set<number>();
    for (const r of this.db.reports) {
      if (r.provider === 'cinesrc' && r.moderationStatus !== 'removed') {
        candidateIds.add(r.tmdbId);
      }
    }
    for (const q of playbackConfigStore.getFullConfig().qualityRecords) {
      if (q.providerId === 'cinesrc' && (q.status === '4k_available' || q.status === '4k_verified')) {
        candidateIds.add(q.tmdbId);
      }
    }
    const positiveIds: number[] = [];
    for (const id of candidateIds) {
      if (this.computeMovieSummary(id).cinesrcSupports4k) {
        positiveIds.push(id);
      }
    }
    return positiveIds;
  }

  public getCinezo4kMovieIds(): number[] {
    const candidateIds = new Set<number>();
    for (const r of this.db.reports) {
      if (r.provider === 'cinezo' && r.moderationStatus !== 'removed') {
        candidateIds.add(r.tmdbId);
      }
    }
    for (const q of playbackConfigStore.getFullConfig().qualityRecords) {
      if (q.providerId === 'cinezo' && (q.status === '4k_available' || q.status === '4k_verified')) {
        candidateIds.add(q.tmdbId);
      }
    }
    const positiveIds: number[] = [];
    for (const id of candidateIds) {
      if (this.computeMovieSummary(id).cinezoPositive4kCount > 0) {
        positiveIds.push(id);
      }
    }
    return positiveIds;
  }

  public saveVerified4kRestoration(input: {
    tmdbId: number;
    title: string;
    releaseYear: number | null;
    restorationNote: string;
    sources: GroundingSource[];
  }): Verified4kRestorationRecord {
    const record: Verified4kRestorationRecord = {
      tmdbId: input.tmdbId,
      title: sanitizeText(input.title, 180) || `Movie #${input.tmdbId}`,
      releaseYear: input.releaseYear,
      restorationNote: sanitizeText(input.restorationNote, 320) || 'Verified 4K restoration via AI Search.',
      sources: (input.sources || []).slice(0, 4),
      verifiedAt: new Date().toISOString()
    };
    this.db.verifiedRestorations[String(input.tmdbId)] = record;
    this.persist();
    return record;
  }

  public getVerified4kRestoration(tmdbId: number): Verified4kRestorationRecord | null {
    return this.db.verifiedRestorations[String(tmdbId)] || null;
  }

  public isVerified4kRestoration(tmdbId: number): boolean {
    return Boolean(this.db.verifiedRestorations[String(tmdbId)]);
  }

  public isMovieEligibleFor4kCatalog(
    tmdbId: number,
    releaseYear?: number | null,
    releaseDate?: string | null
  ): boolean {
    if (this.isVerified4kRestoration(tmdbId)) return true;
    if (typeof releaseYear === 'number' && Number.isFinite(releaseYear) && releaseYear > 1800) {
      return releaseYear >= 2016;
    }
    if (typeof releaseDate === 'string' && releaseDate.length >= 4) {
      const y = Number(releaseDate.slice(0, 4));
      if (Number.isFinite(y) && y > 1800) {
        return y >= 2016;
      }
    }
    return false;
  }
}

export const community4kStore = new Community4kStore();
