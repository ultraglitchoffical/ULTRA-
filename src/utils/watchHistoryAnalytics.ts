// Real Watch History Analytics & Enrichment Merger
// Zero fabricated numbers: hours, streaks, genres, cast stats, and heatmap levels
// are computed strictly from real WatchHistoryItem + WatchProgress + TMDB metadata.

import {
  Genre,
  HistoryEnrichmentRecord,
  WatchHistoryItem,
  WatchProgress
} from '../types/index';

export interface MergedHistoryEntry {
  uid: string;
  historyId?: string;
  fromProgressOnly: boolean;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath?: string | null;
  watchedAt: string;
  watchedMs: number;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  watchedSeconds: number;
  durationSeconds: number;
  progressPercentage: number;
  completed: boolean;
  genres: Genre[];
  cast: HistoryEnrichmentRecord['cast'];
  director?: HistoryEnrichmentRecord['director'];
}

export interface GenreWatchStat {
  id: number;
  name: string;
  watchedSeconds: number;
  titleCount: number;
  percentage: number;
}

export interface ActorWatchStat {
  id: number;
  name: string;
  profilePath: string | null;
  titleCount: number;
  watchedSeconds: number;
  formattedTime: string;
}

export interface HeatmapDayCell {
  dateStr: string; // YYYY-MM-DD
  label: string;
  count: number;
  watchedSeconds: number;
  level: 0 | 1 | 2 | 3 | 4;
  inSelectedYear: boolean;
}

export interface HeatmapYearGrid {
  year: number;
  weeks: HeatmapDayCell[][];
  monthLabels: Array<{ colIndex: number; label: string }>;
  totalActiveDays: number;
  totalWatchesInYear: number;
}

export interface HistoryAnalyticsSummary {
  totalTitles: number;
  totalWatchedSeconds: number;
  hasAnyDuration: boolean;
  moviesCount: number;
  episodesCount: number;
  inProgressCount: number;
  completedCount: number;
  watchingSinceIso: string | null;
  watchingSinceFormatted: string | null;
  currentStreakDays: number;
  bestStreakDays: number;
  topGenres: GenreWatchStat[];
  topActors: ActorWatchStat[];
  availableYears: number[];
}

export function formatWatchedDuration(totalSeconds: number, emptyLabel = '0m'): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec < 60) return emptyLabel;
  const totalMinutes = Math.round(sec / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${mins}m`;
}

function toLocalDateKey(dateMs: number): string {
  const d = new Date(dateMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function mergeWatchHistoryEntries(params: {
  history: WatchHistoryItem[];
  progressRecords: WatchProgress[];
  enrichmentMap: Record<string, HistoryEnrichmentRecord>;
}): MergedHistoryEntry[] {
  const { history, progressRecords, enrichmentMap } = params;

  const progressByExactKey = new Map<string, WatchProgress>();
  const progressByTitleKey = new Map<string, WatchProgress>();

  for (const p of progressRecords || []) {
    if (!p || !p.tmdbId) continue;
    const exactKey =
      p.type === 'tv'
        ? `tv:${p.tmdbId}:s${p.seasonNumber ?? 1}:e${p.episodeNumber ?? 1}`
        : `movie:${p.tmdbId}`;
    progressByExactKey.set(exactKey, p);
    const titleKey = `${p.type}:${p.tmdbId}`;
    const existing = progressByTitleKey.get(titleKey);
    const pTs = new Date(p.lastWatchedAt || p.updatedAt || 0).getTime();
    const eTs = existing ? new Date(existing.lastWatchedAt || existing.updatedAt || 0).getTime() : 0;
    if (!existing || pTs >= eTs) {
      progressByTitleKey.set(titleKey, p);
    }
  }

  const seenExactKeys = new Set<string>();
  const entries: MergedHistoryEntry[] = [];

  for (const h of history || []) {
    if (!h || !h.contentId) continue;
    const enrichment = enrichmentMap[`${h.type}:${h.contentId}`];
    const exactKey =
      h.type === 'tv'
        ? `tv:${h.contentId}:s${h.seasonNumber ?? 1}:e${h.episodeNumber ?? 1}`
        : `movie:${h.contentId}`;
    seenExactKeys.add(exactKey);

    const matchedProg =
      progressByExactKey.get(exactKey) || progressByTitleKey.get(`${h.type}:${h.contentId}`);

    const watchedIso = h.watchedAt || matchedProg?.lastWatchedAt || matchedProg?.updatedAt || new Date().toISOString();
    const watchedMs = new Date(watchedIso).getTime() || Date.now();

    const tmdbRuntimeSec =
      enrichment?.runtimeMinutes && enrichment.runtimeMinutes > 0
        ? enrichment.runtimeMinutes * 60
        : 0;

    const rawDur = Number(h.duration || matchedProg?.duration || 0);
    const durationSeconds = rawDur > 0 ? rawDur : tmdbRuntimeSec;

    const pct = Math.min(
      100,
      Math.max(0, Number(h.progressPercentage ?? matchedProg?.percentage ?? 0))
    );
    const completed = Boolean(matchedProg?.completed || pct >= 90);

    let watchedSeconds = Number(matchedProg?.currentTime || 0);
    if (watchedSeconds <= 0 && durationSeconds > 0) {
      if (completed) watchedSeconds = durationSeconds;
      else if (pct > 0) watchedSeconds = Math.round((pct / 100) * durationSeconds);
    }
    if (durationSeconds > 0 && watchedSeconds > durationSeconds) {
      watchedSeconds = durationSeconds;
    }

    const genres =
      (Array.isArray(enrichment?.genres) && enrichment.genres.length > 0
        ? enrichment.genres
        : h.genres) || [];

    entries.push({
      uid: h.id || `${exactKey}_${watchedMs}`,
      historyId: h.id,
      fromProgressOnly: false,
      contentId: h.contentId,
      type: h.type,
      title: h.title,
      posterPath: h.posterPath || null,
      backdropPath: matchedProg?.backdropPath || null,
      watchedAt: watchedIso,
      watchedMs,
      seasonNumber: h.seasonNumber ?? matchedProg?.seasonNumber,
      episodeNumber: h.episodeNumber ?? matchedProg?.episodeNumber,
      episodeTitle: matchedProg?.episodeTitle,
      watchedSeconds: Math.max(0, watchedSeconds),
      durationSeconds: Math.max(0, durationSeconds),
      progressPercentage: completed && pct === 0 ? 100 : Math.round(pct),
      completed,
      genres,
      cast: enrichment?.cast || [],
      director: enrichment?.director || null
    });
  }

  // Merge real playback progress records not yet reflected in watch_history (e.g. guest mode or active sessions)
  for (const p of progressRecords || []) {
    if (!p || !p.tmdbId) continue;
    if (!p.completed && (p.currentTime || 0) < 5 && (p.percentage || 0) < 2) continue;
    const exactKey =
      p.type === 'tv'
        ? `tv:${p.tmdbId}:s${p.seasonNumber ?? 1}:e${p.episodeNumber ?? 1}`
        : `movie:${p.tmdbId}`;
    if (seenExactKeys.has(exactKey)) continue;
    seenExactKeys.add(exactKey);

    const enrichment = enrichmentMap[`${p.type}:${p.tmdbId}`];
    const tmdbRuntimeSec =
      enrichment?.runtimeMinutes && enrichment.runtimeMinutes > 0
        ? enrichment.runtimeMinutes * 60
        : 0;
    const durationSeconds = p.duration > 0 ? p.duration : tmdbRuntimeSec;
    const watchedIso = p.lastWatchedAt || p.updatedAt || new Date().toISOString();
    const watchedMs = new Date(watchedIso).getTime() || Date.now();
    const completed = Boolean(p.completed || (p.percentage || 0) >= 90);
    let watchedSeconds = Math.max(0, p.currentTime || 0);
    if (watchedSeconds <= 0 && durationSeconds > 0 && completed) {
      watchedSeconds = durationSeconds;
    }

    entries.push({
      uid: `prog_${exactKey}`,
      historyId: undefined,
      fromProgressOnly: true,
      contentId: p.tmdbId,
      type: p.type,
      title: p.title,
      posterPath: p.posterPath || null,
      backdropPath: p.backdropPath || null,
      watchedAt: watchedIso,
      watchedMs,
      seasonNumber: p.seasonNumber,
      episodeNumber: p.episodeNumber,
      episodeTitle: p.episodeTitle,
      watchedSeconds,
      durationSeconds,
      progressPercentage: Math.round(p.percentage || (completed ? 100 : 0)),
      completed,
      genres: enrichment?.genres || [],
      cast: enrichment?.cast || [],
      director: enrichment?.director || null
    });
  }

  return entries.sort((a, b) => b.watchedMs - a.watchedMs);
}

export function computeHistoryAnalytics(entries: MergedHistoryEntry[]): HistoryAnalyticsSummary {
  if (entries.length === 0) {
    return {
      totalTitles: 0,
      totalWatchedSeconds: 0,
      hasAnyDuration: false,
      moviesCount: 0,
      episodesCount: 0,
      inProgressCount: 0,
      completedCount: 0,
      watchingSinceIso: null,
      watchingSinceFormatted: null,
      currentStreakDays: 0,
      bestStreakDays: 0,
      topGenres: [],
      topActors: [],
      availableYears: [new Date().getFullYear()]
    };
  }

  let totalWatchedSeconds = 0;
  let moviesCount = 0;
  let episodesCount = 0;
  let inProgressCount = 0;
  let completedCount = 0;
  let earliestMs = entries[0].watchedMs;

  const uniqueDayKeys = new Set<string>();
  const yearSet = new Set<number>([new Date().getFullYear()]);
  const genreTotals = new Map<number, { name: string; watchedSeconds: number; titles: Set<string> }>();
  const actorTotals = new Map<
    number,
    { id: number; name: string; profilePath: string | null; watchedSeconds: number; titles: Set<string> }
  >();

  // For actor credit aggregation, accumulate once per unique title using max/total time on that title
  const titleTimeMap = new Map<string, { entry: MergedHistoryEntry; totalSec: number }>();

  for (const e of entries) {
    totalWatchedSeconds += e.watchedSeconds;
    if (e.watchedMs < earliestMs) earliestMs = e.watchedMs;
    if (e.type === 'movie') moviesCount++;
    else episodesCount++;
    if (e.completed) completedCount++;
    else inProgressCount++;

    uniqueDayKeys.add(toLocalDateKey(e.watchedMs));
    yearSet.add(new Date(e.watchedMs).getFullYear());

    const titleKey = `${e.type}:${e.contentId}`;
    const existingTitle = titleTimeMap.get(titleKey);
    if (existingTitle) {
      existingTitle.totalSec += e.watchedSeconds;
    } else {
      titleTimeMap.set(titleKey, { entry: e, totalSec: e.watchedSeconds });
    }

    const perGenreWeight = e.watchedSeconds > 0 ? e.watchedSeconds : 60; // fallback 1 unit only for relative percentage ordering when duration unknown
    for (const g of e.genres || []) {
      if (!g || !g.id || !g.name) continue;
      const prev = genreTotals.get(g.id) || {
        name: g.name,
        watchedSeconds: 0,
        titles: new Set<string>()
      };
      prev.watchedSeconds += perGenreWeight;
      prev.titles.add(titleKey);
      genreTotals.set(g.id, prev);
    }
  }

  for (const [titleKey, { entry, totalSec }] of titleTimeMap.entries()) {
    for (const member of entry.cast || []) {
      if (!member || !member.id || !member.name) continue;
      const prev = actorTotals.get(member.id) || {
        id: member.id,
        name: member.name,
        profilePath: member.profilePath,
        watchedSeconds: 0,
        titles: new Set<string>()
      };
      if (!prev.profilePath && member.profilePath) prev.profilePath = member.profilePath;
      prev.watchedSeconds += totalSec;
      prev.titles.add(titleKey);
      actorTotals.set(member.id, prev);
    }
  }

  // Compute consecutive day streaks cleanly from sorted unique YYYY-MM-DD local dates
  const sortedDays = Array.from(uniqueDayKeys).sort();
  let bestStreakDays = 0;
  let running = 0;
  let prevMidnight: number | null = null;

  for (const dayStr of sortedDays) {
    const [y, m, d] = dayStr.split('-').map(Number);
    const midnight = Date.UTC(y, m - 1, d);
    if (prevMidnight !== null && midnight - prevMidnight === 86_400_000) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestStreakDays) bestStreakDays = running;
    prevMidnight = midnight;
  }

  const todayKey = toLocalDateKey(Date.now());
  const yesterdayKey = toLocalDateKey(Date.now() - 86_400_000);
  let currentStreakDays = 0;
  if (uniqueDayKeys.has(todayKey) || uniqueDayKeys.has(yesterdayKey)) {
    let cursorMs = uniqueDayKeys.has(todayKey) ? Date.now() : Date.now() - 86_400_000;
    while (uniqueDayKeys.has(toLocalDateKey(cursorMs))) {
      currentStreakDays += 1;
      cursorMs -= 86_400_000;
    }
  }

  const sortedGenresRaw = Array.from(genreTotals.entries())
    .map(([id, data]) => ({
      id,
      name: data.name,
      watchedSeconds: data.watchedSeconds,
      titleCount: data.titles.size
    }))
    .sort((a, b) => b.watchedSeconds - a.watchedSeconds || b.titleCount - a.titleCount)
    .slice(0, 5);

  const genreSum = sortedGenresRaw.reduce((acc, g) => acc + g.watchedSeconds, 0);
  const topGenres: GenreWatchStat[] = sortedGenresRaw.map((g) => ({
    ...g,
    percentage: genreSum > 0 ? Math.max(1, Math.round((g.watchedSeconds / genreSum) * 100)) : 0
  }));

  const topActors: ActorWatchStat[] = Array.from(actorTotals.values())
    .map((a) => ({
      id: a.id,
      name: a.name,
      profilePath: a.profilePath,
      titleCount: a.titles.size,
      watchedSeconds: a.watchedSeconds,
      formattedTime:
        a.watchedSeconds >= 60 ? formatWatchedDuration(a.watchedSeconds, '') : ''
    }))
    .sort((a, b) => b.titleCount - a.titleCount || b.watchedSeconds - a.watchedSeconds)
    .slice(0, 4);

  const watchingSinceDate = new Date(earliestMs);
  const watchingSinceFormatted = watchingSinceDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  return {
    totalTitles: entries.length,
    totalWatchedSeconds,
    hasAnyDuration: entries.some((e) => e.watchedSeconds > 0),
    moviesCount,
    episodesCount,
    inProgressCount,
    completedCount,
    watchingSinceIso: watchingSinceDate.toISOString(),
    watchingSinceFormatted,
    currentStreakDays,
    bestStreakDays,
    topGenres,
    topActors,
    availableYears: Array.from(yearSet).sort((a, b) => b - a)
  };
}

export function buildAnnualHeatmapGrid(
  entries: MergedHistoryEntry[],
  year: number
): HeatmapYearGrid {
  const countsByDay = new Map<string, { count: number; seconds: number }>();

  for (const e of entries) {
    const dt = new Date(e.watchedMs);
    if (dt.getFullYear() !== year) continue;
    const key = toLocalDateKey(e.watchedMs);
    const prev = countsByDay.get(key) || { count: 0, seconds: 0 };
    prev.count += 1;
    prev.seconds += e.watchedSeconds;
    countsByDay.set(key, prev);
  }

  let maxDaily = 0;
  let totalWatchesInYear = 0;
  for (const val of countsByDay.values()) {
    totalWatchesInYear += val.count;
    if (val.count > maxDaily) maxDaily = val.count;
  }

  // Align grid cleanly to Sunday..Saturday columns covering Jan 1..Dec 31 of `year`
  const jan1 = new Date(year, 0, 1);
  const dec31 = new Date(year, 11, 31);
  const startGrid = new Date(jan1);
  startGrid.setDate(jan1.getDate() - jan1.getDay());

  const endGrid = new Date(dec31);
  endGrid.setDate(dec31.getDate() + (6 - dec31.getDay()));

  const weeks: HeatmapDayCell[][] = [];
  const monthLabels: Array<{ colIndex: number; label: string }> = [];
  let lastMonthSeen = -1;

  const cursor = new Date(startGrid);
  let colIndex = 0;

  while (cursor <= endGrid) {
    const weekCol: HeatmapDayCell[] = [];
    for (let row = 0; row < 7; row++) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const d = cursor.getDate();
      const inYear = y === year;
      const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const stat = inYear ? countsByDay.get(dateStr) : undefined;
      const count = stat?.count || 0;
      const watchedSeconds = stat?.seconds || 0;

      if (inYear && m !== lastMonthSeen && d <= 7) {
        monthLabels.push({
          colIndex,
          label: cursor.toLocaleDateString(undefined, { month: 'short' })
        });
        lastMonthSeen = m;
      }

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (count > 0 && maxDaily > 0) {
        const ratio = count / maxDaily;
        if (ratio >= 0.75 || count >= 4) level = 4;
        else if (ratio >= 0.5 || count === 3) level = 3;
        else if (ratio >= 0.25 || count === 2) level = 2;
        else level = 1;
      }

      weekCol.push({
        dateStr,
        label: cursor.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric'
        }),
        count,
        watchedSeconds,
        level,
        inSelectedYear: inYear
      });

      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(weekCol);
    colIndex += 1;
  }

  return {
    year,
    weeks,
    monthLabels,
    totalActiveDays: countsByDay.size,
    totalWatchesInYear
  };
}

export function groupTimelineEntries(entries: MergedHistoryEntry[]) {
  const now = Date.now();
  const sevenDaysAgo = now - 7 * 86_400_000;
  const currentMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const ninetyDaysAgo = now - 90 * 86_400_000;

  const groups: Array<{ label: string; items: MergedHistoryEntry[] }> = [
    { label: 'Last 7 days', items: [] },
    { label: 'This month', items: [] },
    { label: 'Previous months', items: [] },
    { label: 'Older history', items: [] }
  ];

  for (const item of entries) {
    if (item.watchedMs >= sevenDaysAgo) {
      groups[0].items.push(item);
    } else if (item.watchedMs >= currentMonthStart) {
      groups[1].items.push(item);
    } else if (item.watchedMs >= ninetyDaysAgo) {
      groups[2].items.push(item);
    } else {
      groups[3].items.push(item);
    }
  }

  return groups.filter((g) => g.items.length > 0);
}
