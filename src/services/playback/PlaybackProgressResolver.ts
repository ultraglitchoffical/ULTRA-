import { WatchProgress } from '../../types/index';

export const COMPLETION_THRESHOLD_PERCENT = 90;
export const MIN_MEANINGFUL_SECONDS = 5;

export interface TitleResumeAction {
  mode: 'play' | 'resume' | 'rewatch';
  label: string;
  seasonNumber?: number;
  episodeNumber?: number;
  resumePositionSeconds: number;
  percentage: number;
  record: WatchProgress | null;
}

/**
 * Deterministic canonical key separating movies vs individual TV episodes
 * (supports Season 0 Specials as well as regular Seasons >= 1).
 */
export function buildProgressKey(
  tmdbId: number,
  type: 'movie' | 'tv',
  seasonNumber?: number,
  episodeNumber?: number
): string {
  const cleanId = Math.max(0, Math.floor(Number(tmdbId) || 0));
  if (type === 'tv') {
    const rawS = Number(seasonNumber);
    const s = Number.isInteger(rawS) && rawS >= 0 ? rawS : 1;
    const rawE = Number(episodeNumber);
    const e = Number.isInteger(rawE) && rawE > 0 ? rawE : 1;
    return `tv_${cleanId}_s${s}_e${e}`;
  }
  return `movie_${cleanId}`;
}

/**
 * Deterministic record ID scoped by profile or guest identifier.
 */
export function buildScopedProgressRecordId(
  scopePrefix: string,
  tmdbId: number,
  type: 'movie' | 'tv',
  seasonNumber?: number,
  episodeNumber?: number
): string {
  return `${scopePrefix}_${buildProgressKey(tmdbId, type, seasonNumber, episodeNumber)}`;
}

/**
 * Validates and clamps incoming progress payloads cleanly.
 * Rejects invalid TMDB IDs, NaN/Infinity/negative numbers cleanly.
 */
export function normalizeProgressInput(
  raw: Partial<WatchProgress> & {
    tmdbId: number;
    type: 'movie' | 'tv';
    title: string;
    currentTime: number;
    duration?: number;
    explicitEnded?: boolean;
  }
): WatchProgress | null {
  if (!raw || typeof raw !== 'object') return null;

  const tmdbId = Number(raw.tmdbId ?? raw.contentId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return null;

  const type: 'movie' | 'tv' = raw.type === 'tv' ? 'tv' : 'movie';
  const rawPos = Number(raw.currentTime);
  const rawDur = raw.duration !== undefined && raw.duration !== null ? Number(raw.duration) : 0;

  if (!Number.isFinite(rawPos) || rawPos < 0) return null;
  const safeDuration = Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur) : 0;

  // Guard against overshoot when duration is known
  const clampedPos =
    safeDuration > 0
      ? Math.min(safeDuration, Math.max(0, Math.round(rawPos)))
      : Math.max(0, Math.round(rawPos));

  let percentage = 0;
  if (raw.explicitEnded) {
    percentage = 100;
  } else if (safeDuration > 0) {
    percentage = Math.min(100, Math.max(0, Math.round((clampedPos / safeDuration) * 1000) / 10));
  } else if (typeof raw.percentage === 'number' && Number.isFinite(raw.percentage) && raw.percentage > 0) {
    // Only preserve explicit non-zero percentage if caller passed it (e.g., already normalized record)
    percentage = Math.min(100, Math.max(0, Math.round(raw.percentage * 10) / 10));
  }

  const completed = Boolean(
    raw.explicitEnded ||
    raw.completed ||
    (safeDuration >= 60 && percentage >= COMPLETION_THRESHOLD_PERCENT) ||
    percentage >= 95
  );

  if (completed && raw.explicitEnded && percentage < 100) {
    percentage = 100;
  }

  const rawSeason = Number(raw.seasonNumber);
  const seasonNumber =
    type === 'tv'
      ? Number.isInteger(rawSeason) && rawSeason >= 0
        ? rawSeason
        : 1
      : undefined;
  const rawEpisode = Number(raw.episodeNumber);
  const episodeNumber =
    type === 'tv'
      ? Number.isInteger(rawEpisode) && rawEpisode > 0
        ? rawEpisode
        : 1
      : undefined;

  const nowIso = new Date().toISOString();
  const lastWatchedAt =
    raw.lastWatchedAt && !Number.isNaN(Date.parse(raw.lastWatchedAt)) ? raw.lastWatchedAt : nowIso;
  const updatedAt =
    raw.updatedAt && !Number.isNaN(Date.parse(raw.updatedAt)) ? raw.updatedAt : lastWatchedAt;

  return {
    id: raw.id,
    userId: raw.userId,
    profileId: raw.profileId,
    contentId: tmdbId,
    tmdbId,
    type,
    title: (raw.title || '').trim() || `Title #${tmdbId}`,
    posterPath: raw.posterPath ?? null,
    backdropPath: raw.backdropPath ?? null,
    releaseDate: typeof raw.releaseDate === 'string' && raw.releaseDate.trim() ? raw.releaseDate.trim() : undefined,
    seasonNumber,
    episodeNumber,
    episodeTitle: typeof raw.episodeTitle === 'string' && raw.episodeTitle.trim() ? raw.episodeTitle.trim() : undefined,
    currentTime: raw.explicitEnded && safeDuration > 0 ? safeDuration : clampedPos,
    duration: safeDuration,
    percentage,
    completed,
    providerId: raw.providerId || 'cinesrc',
    hiddenFromContinueWatching: Boolean(raw.hiddenFromContinueWatching),
    lastWatchedAt,
    updatedAt
  };
}

/**
 * Watch timestamp used for ordering Continue Watching newest-watched-first.
 */
export function getRecordTimestampMs(record?: Pick<WatchProgress, 'lastWatchedAt' | 'updatedAt'> | null): number {
  if (!record) return 0;
  const primary = record.lastWatchedAt ? Date.parse(record.lastWatchedAt) : Number.NaN;
  if (!Number.isNaN(primary)) return primary;
  const secondary = record.updatedAt ? Date.parse(record.updatedAt) : Number.NaN;
  return Number.isNaN(secondary) ? 0 : secondary;
}

/**
 * Freshness timestamp used for conflict resolution so mutations such as
 * dismissing/hiding from Continue Watching (`updatedAt`) are never overwritten by stale mirrors.
 */
export function getRecordFreshnessMs(record?: Pick<WatchProgress, 'lastWatchedAt' | 'updatedAt'> | null): number {
  if (!record) return 0;
  const watched = record.lastWatchedAt ? Date.parse(record.lastWatchedAt) : Number.NaN;
  const updated = record.updatedAt ? Date.parse(record.updatedAt) : Number.NaN;
  const w = Number.isNaN(watched) ? 0 : watched;
  const u = Number.isNaN(updated) ? 0 : updated;
  return Math.max(w, u);
}

function mergeMetadataFields(winner: WatchProgress, loser: WatchProgress): WatchProgress {
  const needsMerge =
    (!winner.releaseDate && Boolean(loser.releaseDate)) ||
    (!winner.episodeTitle && Boolean(loser.episodeTitle)) ||
    (!winner.posterPath && Boolean(loser.posterPath)) ||
    (!winner.backdropPath && Boolean(loser.backdropPath));
  if (!needsMerge) return winner;
  return {
    ...winner,
    releaseDate: winner.releaseDate || loser.releaseDate,
    episodeTitle: winner.episodeTitle || loser.episodeTitle,
    posterPath: winner.posterPath || loser.posterPath,
    backdropPath: winner.backdropPath || loser.backdropPath
  };
}

/**
 * Resolves conflicts between two records representing the same movie or episode.
 * Uses freshness (`Math.max(lastWatchedAt, updatedAt)`) so hide/dismiss and reset operations
 * cannot be resurrected by stale mirrors.
 */
export function resolveProgressConflict(existing: WatchProgress, incoming: WatchProgress): WatchProgress {
  const existingMs = getRecordFreshnessMs(existing);
  const incomingMs = getRecordFreshnessMs(incoming);

  if (incomingMs > existingMs) {
    return mergeMetadataFields(incoming, existing);
  }
  if (incomingMs < existingMs) {
    return mergeMetadataFields(existing, incoming);
  }

  // Exact freshness tie:
  // If either record explicitly dismissed from Continue Watching without newer watch activity, keep dismissed.
  if (existing.hiddenFromContinueWatching && !incoming.hiddenFromContinueWatching) {
    return mergeMetadataFields(existing, incoming);
  }
  if (incoming.hiddenFromContinueWatching && !existing.hiddenFromContinueWatching) {
    return mergeMetadataFields(incoming, existing);
  }
  if (incoming.completed && !existing.completed) return mergeMetadataFields(incoming, existing);
  if (existing.completed && !incoming.completed) return mergeMetadataFields(existing, incoming);
  return incoming.currentTime >= existing.currentTime
    ? mergeMetadataFields(incoming, existing)
    : mergeMetadataFields(existing, incoming);
}

/**
 * Merges two arrays of WatchProgress records using conflict resolution per canonical key.
 */
export function mergeProgressCollections(
  primary: WatchProgress[],
  secondary: WatchProgress[]
): WatchProgress[] {
  const map = new Map<string, WatchProgress>();

  for (const item of [...primary, ...secondary]) {
    if (!item || !item.tmdbId) continue;
    const key = buildProgressKey(item.tmdbId, item.type, item.seasonNumber, item.episodeNumber);
    const existing = map.get(key);
    map.set(key, existing ? resolveProgressConflict(existing, item) : item);
  }

  return Array.from(map.values()).sort((a, b) => getRecordTimestampMs(b) - getRecordTimestampMs(a));
}

/**
 * Determines whether an individual progress record belongs in the active Continue Watching queue.
 */
export function isResumableInContinueWatching(record: WatchProgress): boolean {
  if (!record || !record.tmdbId) return false;
  if (record.hiddenFromContinueWatching) return false;
  if (record.completed) return false;
  if (record.percentage >= COMPLETION_THRESHOLD_PERCENT) return false;
  return record.currentTime >= MIN_MEANINGFUL_SECONDS || record.percentage >= 1;
}

/**
 * Builds the curated, deduplicated Continue Watching list sorted newest-first.
 * Each TV show surfaces at most one card (the most recently watched unfinished episode).
 */
export function getContinueWatchingItems(records: WatchProgress[]): WatchProgress[] {
  const sorted = [...(records || [])]
    .filter(isResumableInContinueWatching)
    .sort((a, b) => getRecordTimestampMs(b) - getRecordTimestampMs(a));

  const dedupedSeries = new Set<string>();
  const result: WatchProgress[] = [];

  for (const rec of sorted) {
    const titleKey = `${rec.type}_${rec.tmdbId}`;
    if (dedupedSeries.has(titleKey)) continue;
    dedupedSeries.add(titleKey);
    result.push(rec);
  }

  return result;
}

/**
 * Computes the hero/detail CTA state ("Play", "Resume", "Watch Again") for a movie or TV series.
 */
export function getTitleResumeAction(
  records: WatchProgress[],
  type: 'movie' | 'tv',
  tmdbId: number
): TitleResumeAction {
  const matching = (records || [])
    .filter((r) => r && r.type === type && r.tmdbId === tmdbId)
    .sort((a, b) => getRecordTimestampMs(b) - getRecordTimestampMs(a));

  if (matching.length === 0) {
    return {
      mode: 'play',
      label: 'Play',
      seasonNumber: type === 'tv' ? 1 : undefined,
      episodeNumber: type === 'tv' ? 1 : undefined,
      resumePositionSeconds: 0,
      percentage: 0,
      record: null
    };
  }

  if (type === 'movie') {
    const rec = matching[0];
    if (!rec.completed && rec.currentTime >= MIN_MEANINGFUL_SECONDS && rec.percentage < COMPLETION_THRESHOLD_PERCENT) {
      return {
        mode: 'resume',
        label: 'Resume',
        resumePositionSeconds: rec.currentTime,
        percentage: rec.percentage,
        record: rec
      };
    }
    if (rec.completed || rec.percentage >= COMPLETION_THRESHOLD_PERCENT) {
      return {
        mode: 'rewatch',
        label: 'Watch Again',
        resumePositionSeconds: 0,
        percentage: rec.percentage,
        record: rec
      };
    }
    return {
      mode: 'play',
      label: 'Play',
      resumePositionSeconds: 0,
      percentage: rec.percentage,
      record: rec
    };
  }

  // TV: Prefer most recent unfinished episode first (ignoring hidden-from-continue? No, episode detail/hero still knows it exists unless cleared; actually unfinished means any unfinished watched episode)
  const unfinished = matching.find(
    (r) => !r.completed && r.currentTime >= MIN_MEANINGFUL_SECONDS && r.percentage < COMPLETION_THRESHOLD_PERCENT
  );
  if (unfinished) {
    const s = unfinished.seasonNumber ?? 1;
    const e = unfinished.episodeNumber || 1;
    return {
      mode: 'resume',
      label: `Resume S${s} E${e}`,
      seasonNumber: s,
      episodeNumber: e,
      resumePositionSeconds: unfinished.currentTime,
      percentage: unfinished.percentage,
      record: unfinished
    };
  }

  const latest = matching[0];
  return {
    mode: 'rewatch',
    label: `Watch Again S${latest.seasonNumber ?? 1} E${latest.episodeNumber || 1}`,
    seasonNumber: latest.seasonNumber ?? 1,
    episodeNumber: latest.episodeNumber || 1,
    resumePositionSeconds: 0,
    percentage: latest.percentage,
    record: latest
  };
}

/**
 * Formats seconds into compact MM:SS or H:MM:SS timestamps for UI display.
 */
export function formatPlaybackTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

/**
 * Formats remaining duration nicely ONLY when real duration is known (e.g. "42m left", "1h 12m left").
 */
export function formatRemainingTime(currentTime: number, duration: number): string | null {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const safeCurrent = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const remainingSec = Math.max(0, Math.round(duration - safeCurrent));
  if (remainingSec < 60) return `${remainingSec}s left`;
  const totalMins = Math.round(remainingSec / 60);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}hr ${mins}m left` : `${hours}hr left`;
  }
  return `${totalMins}m left`;
}
