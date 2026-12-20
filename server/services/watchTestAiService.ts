import crypto from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { ContentItem } from '../../src/types/index';
import { GroundingSource, WatchTestPoolItem } from '../../src/types/community4k';
import { community4kStore } from './community4kStore';
import { MIN_4K_POOL_RELEASE_DATE, MIN_4K_POOL_YEAR, isPost2016Movie, tmdbService } from './tmdbService';

const MAX_POOL_PAGES = 500;
const MAX_POOL_MOVIES = 10000;

const DISCOVER_SORT_MODES = [
  'popularity.desc',
  'vote_count.desc',
  'vote_average.desc',
  'revenue.desc',
  'primary_release_date.desc'
] as const;

let watchTestAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  if (!watchTestAiClient) {
    watchTestAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }
  return watchTestAiClient;
}

function cleanGeminiError(err: any): string {
  if (!err?.message) return 'temporarily unavailable';
  const raw = String(err.message);
  try {
    const parsed = JSON.parse(raw);
    return parsed?.error?.message || raw.slice(0, 140);
  } catch {
    return raw.slice(0, 140);
  }
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function enrichToWatchTestItem(
  movie: ContentItem,
  reportedIds: Set<number>,
  userSeenIds: Set<number>
): WatchTestPoolItem {
  const tmdbId = movie.tmdbId || movie.id;
  const summary = community4kStore.computeMovieSummary(tmdbId, {
    tmdbId,
    title: movie.title,
    releaseYear: movie.year ?? null,
    posterPath: movie.posterPath,
    backdropPath: movie.backdropPath,
    tmdbRating: movie.rating || 0,
    genres: movie.genres || []
  });
  const restoration = community4kStore.getVerified4kRestoration(tmdbId);

  return {
    id: movie.id,
    tmdbId,
    title: movie.title,
    overview: movie.overview,
    posterPath: movie.posterPath,
    backdropPath: movie.backdropPath,
    releaseDate: movie.releaseDate,
    year: movie.year,
    rating: movie.rating || 0,
    voteCount: movie.voteCount || 0,
    genres: movie.genres || [],
    genreIds: movie.genreIds || [],
    popularity: movie.popularity,
    communitySummary: summary,
    isReported: reportedIds.has(tmdbId),
    isSeenByUser: userSeenIds.has(tmdbId),
    is4kRestoration: Boolean(restoration),
    restorationNote: restoration?.restorationNote,
    restorationSources: restoration?.sources
  };
}

function extractGroundingSources(response: any): GroundingSource[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (typeof uri === 'string' && uri.startsWith('http') && !seen.has(uri)) {
      seen.add(uri);
      out.push({
        uri,
        title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : new URL(uri).hostname
      });
    }
  }
  return out;
}

function parseJsonFromGroundedText(rawText: string): any {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const braceStart = candidate.indexOf('{');
    const braceEnd = candidate.lastIndexOf('}');
    if (braceStart >= 0 && braceEnd > braceStart) {
      try {
        return JSON.parse(candidate.slice(braceStart, braceEnd + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Searches exclusively via Gemini Google Search Grounding (tools: [{ googleSearch: {} }])
 * for pre-2016 feature films that officially received a verified "4K restoration".
 * Strict rule: Do NOT pass responseMimeType or responseSchema alongside googleSearch.
 * If Search returns no grounding web citations or AI is unavailable, returns 0 items cleanly.
 */
export async function search4kRestorationsWithAiSearch(options: {
  query?: string;
  avoidTitles?: string[];
  maxResults?: number;
  reportedIds?: Set<number>;
  userSeenIds?: Set<number>;
}): Promise<{
  items: WatchTestPoolItem[];
  sources: GroundingSource[];
  aiUsed: boolean;
  note: string;
}> {
  const client = getGeminiClient();
  const reportedIds = options.reportedIds || community4kStore.getAllReportedTmdbIds();
  const userSeenIds = options.userSeenIds || new Set<number>();
  const maxResults = Math.max(1, Math.min(8, options.maxResults ?? 6));

  if (!client) {
    return {
      items: [],
      sources: [],
      aiUsed: false,
      note: 'GEMINI_API_KEY is required for AI Search grounding of pre-2016 4K restorations. Showing 2016–present releases only.'
    };
  }

  try {
    const cleanQuery = (options.query || '').trim();
    const avoidList = (options.avoidTitles || []).slice(0, 20).join(', ') || 'None';
    const entropy = crypto.randomInt(1000, 9999);

    const prompt = cleanQuery
      ? [
          `Use Google Search to check whether pre-2016 movie(s) matching "${cleanQuery}" have an official verified "4K restoration" or "4K remaster" (original theatrical release strictly BEFORE 2016).`,
          `Only include films released before 2016 where Google Search results explicitly confirm a 4K restoration.`,
          `Do NOT include films released in 2016 or later in this restoration list.`,
          `Return ONLY valid JSON wrapped in \`\`\`json ... \`\`\` with schema: {"restorations":[{"title":"Movie Title","year":1994,"restorationNote":"Short 1-sentence note about the 4K restoration source/release"}]}.`,
          `If no verified pre-2016 4K restoration matches, return {"restorations":[]}.`
        ].join(' ')
      : [
          `Seed ${entropy}. Use Google Search to find ${maxResults} notable pre-2016 classic feature films (released strictly BEFORE 2016, e.g. 1950–2015) that have a confirmed official "4K restoration" (such as Criterion 4K restoration, StudioCanal 4K restoration, Sony/Warner/BFI/Park Circus 4K restoration).`,
          `Exclude these titles if possible: ${avoidList}.`,
          `Return ONLY valid JSON wrapped in \`\`\`json ... \`\`\` with schema: {"restorations":[{"title":"Movie Title","year":1979,"restorationNote":"Short 1-sentence summary confirming the 4K restoration"}]}.`
        ].join(' ');

    // CRITICAL: Never pass responseMimeType or responseSchema together with googleSearch tool
    let response: any = null;
    let lastSearchErr: any = null;
    for (const model of ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']) {
      try {
        response = await client.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a film archival researcher. Only report pre-2016 movies whose official 4K restoration is confirmed via Google Search results. Return strict JSON inside markdown code fences.',
            tools: [{ googleSearch: {} }]
          }
        });
        if (response) break;
      } catch (err) {
        lastSearchErr = err;
      }
    }
    if (!response) throw lastSearchErr || new Error('Gemini search model unavailable');

    const groundingSources = extractGroundingSources(response);
    if (groundingSources.length === 0) {
      return {
        items: [],
        sources: [],
        aiUsed: true,
        note: 'Google Search grounding returned no verifiable web citations for a pre-2016 4K restoration.'
      };
    }

    const parsed = parseJsonFromGroundedText(response.text ?? '');
    const candidates: Array<{ title?: string; year?: number; restorationNote?: string }> = Array.isArray(parsed?.restorations)
      ? parsed.restorations
      : [];

    if (candidates.length === 0) {
      return {
        items: [],
        sources: groundingSources,
        aiUsed: true,
        note: 'No pre-2016 films were confirmed as having an official 4K restoration for that search.'
      };
    }

    const resolvedItems: WatchTestPoolItem[] = [];
    const seenTmdb = new Set<number>();

    for (const c of candidates.slice(0, maxResults)) {
      if (!c?.title) continue;
      try {
        const searchRes = await tmdbService.searchMovies(String(c.title).trim(), 1);
        const match = searchRes.items.find((item) => {
          const yr = item.year ?? (item.releaseDate ? Number(item.releaseDate.slice(0, 4)) : undefined);
          if (!yr || yr >= MIN_4K_POOL_YEAR) return false;
          if (c.year && Math.abs(yr - Number(c.year)) > 1) return false;
          return true;
        });

        if (match) {
          const tmdbId = match.tmdbId || match.id;
          if (seenTmdb.has(tmdbId)) continue;
          seenTmdb.add(tmdbId);

          const note =
            typeof c.restorationNote === 'string' && c.restorationNote.trim()
              ? c.restorationNote.trim()
              : 'Verified pre-2016 4K restoration via AI Search grounding.';

          community4kStore.saveVerified4kRestoration({
            tmdbId,
            title: match.title,
            releaseYear: match.year ?? null,
            restorationNote: note,
            sources: groundingSources
          });

          community4kStore.registerMoviesFromFeed([
            {
              tmdbId,
              title: match.title,
              year: match.year,
              posterPath: match.posterPath,
              backdropPath: match.backdropPath,
              rating: match.rating || 0,
              genres: match.genres || []
            }
          ]);

          const enriched = enrichToWatchTestItem(match, reportedIds, userSeenIds);
          resolvedItems.push(enriched);
        }
      } catch {
        // skip individual search resolution failure
      }
    }

    return {
      items: resolvedItems,
      sources: groundingSources,
      aiUsed: true,
      note:
        resolvedItems.length > 0
          ? `Found ${resolvedItems.length} pre-2016 4K restoration${resolvedItems.length === 1 ? '' : 's'} verified via AI Google Search grounding.`
          : 'No matching pre-2016 TMDB titles were verified with a 4K restoration.'
    };
  } catch (err: any) {
    return {
      items: [],
      sources: [],
      aiUsed: false,
      note: `AI Search for 4K restorations unavailable (${cleanGeminiError(err)}). Strictly enforcing 2016–present releases.`
    };
  }
}

interface GeminiRandomSuggestion {
  suggestedTitles?: Array<{ title: string; year?: number; reason?: string }>;
  suggestedPage?: number;
  summaryNote?: string;
}

export interface PickNextRandomParams {
  excludedIds: Set<number>;
  reportedIds: Set<number>;
  userSeenIds: Set<number>;
  recentAvoidTitles: string[];
  genreId?: number;
  year?: number;
  preferAi?: boolean;
}

export async function pickNextRandomUntestedMovie(params: PickNextRandomParams): Promise<{
  movie: WatchTestPoolItem | null;
  upcomingQueue: WatchTestPoolItem[];
  selectionSource: 'gemini_ai_tmdb' | 'tmdb_random_pool';
  aiUsed: boolean;
  aiRationale: string;
  aiNote?: string;
  sampledPage: number;
  maxPoolPages: number;
  maxPoolMovies: number;
}> {
  const {
    excludedIds,
    reportedIds,
    userSeenIds,
    recentAvoidTitles,
    genreId,
    year,
    preferAi = true
  } = params;

  // Reject pre-2016 explicit year requests unless handled through AI Search 4K restorations
  if (year !== undefined && year < MIN_4K_POOL_YEAR) {
    const restorationSearch = await search4kRestorationsWithAiSearch({
      query: `best ${year} movie 4K restoration`,
      avoidTitles: recentAvoidTitles,
      maxResults: 6,
      reportedIds,
      userSeenIds
    });

    const eligibleRestorations = restorationSearch.items.filter(
      (item) => item.year === year && !excludedIds.has(item.tmdbId)
    );

    return {
      movie: eligibleRestorations[0] || null,
      upcomingQueue: eligibleRestorations.slice(1, 7),
      selectionSource: 'gemini_ai_tmdb',
      aiUsed: restorationSearch.aiUsed,
      aiRationale:
        eligibleRestorations[0]?.restorationNote ||
        `Pre-2016 movies are excluded unless verified as a 4K restoration via AI Search (${restorationSearch.note})`,
      aiNote: restorationSearch.note,
      sampledPage: 1,
      maxPoolPages: MAX_POOL_PAGES,
      maxPoolMovies: MAX_POOL_MOVIES
    };
  }

  const client = preferAi ? getGeminiClient() : null;
  const sortMode = DISCOVER_SORT_MODES[crypto.randomInt(0, DISCOVER_SORT_MODES.length)];
  const fallbackRandomPage = crypto.randomInt(1, 251);

  let aiUsed = false;
  let aiNote: string | undefined;
  let aiSuggestion: GeminiRandomSuggestion | null = null;
  const aiCandidates: Array<{ item: ContentItem; reason?: string }> = [];

  if (client) {
    try {
      const entropySeed = crypto.randomInt(100000, 999999);
      const genreContext = genreId ? `Genre ID constraint: ${genreId}.` : 'Across diverse genres.';
      const yearContext = year
        ? `Release year constraint: ${year}.`
        : `Release dates MUST be strictly from ${MIN_4K_POOL_YEAR} to present ONLY (2016+). Do NOT suggest any movie released before 2016.`;
      const avoidListText = recentAvoidTitles.slice(0, 25).join(', ') || 'None';

      const prompt = [
        `Random seed: ${entropySeed}.`,
        'Select 6 distinct, real feature films worth testing for 4K playback availability.',
        genreContext,
        yearContext,
        `Do NOT suggest any of these already-reported or seen titles: ${avoidListText}.`,
        'Also pick a random TMDB discover page integer between 1 and 500 to sample from the 10,000-movie catalog.'
      ].join(' ');

      let response: any = null;
      let lastPickErr: any = null;
      for (const model of ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']) {
        try {
          response = await client.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction:
                `You are a cinema curator assisting a 4K stream discovery queue. Suggest ONLY real feature films released from ${MIN_4K_POOL_YEAR} to the present (never pre-2016). Return brief 1-sentence reasons why each is a strong 4K test candidate.`,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  suggestedPage: {
                    type: Type.INTEGER,
                    description: 'Random page between 1 and 500 in the 10,000-movie TMDB pool'
                  },
                  summaryNote: {
                    type: Type.STRING,
                    description: 'Short 1-sentence summary of the random selection angle'
                  },
                  suggestedTitles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        year: { type: Type.INTEGER },
                        reason: { type: Type.STRING }
                      }
                    }
                  }
                }
              }
            }
          });
          if (response?.text) break;
        } catch (err) {
          lastPickErr = err;
        }
      }
      if (!response?.text && lastPickErr) throw lastPickErr;

      const rawText = (response?.text ?? '').trim();
      if (rawText) {
        aiSuggestion = JSON.parse(rawText) as GeminiRandomSuggestion;
        aiUsed = true;
      }
    } catch (err: any) {
      aiUsed = false;
      aiNote = `AI picker note: ${cleanGeminiError(err)} — pulled directly from 2016+ TMDB 10,000-movie pool.`;
    }
  } else if (preferAi) {
    aiNote = 'GEMINI_API_KEY is not configured; using randomized 2016–present TMDB 10,000-movie pool sampling.';
  }

  // Resolve AI-proposed titles via TMDB search & strictly enforce 2016+ (or already AI-Search-verified restoration)
  if (aiSuggestion?.suggestedTitles && Array.isArray(aiSuggestion.suggestedTitles)) {
    const shuffledSuggestions = shuffleArray(aiSuggestion.suggestedTitles).slice(0, 6);
    const searchResults = await Promise.all(
      shuffledSuggestions.map(async (entry) => {
        if (!entry?.title) return null;
        try {
          const res = await tmdbService.searchMovies(entry.title, 1);
          const match = res.items.find((item) => {
            const tmdbId = item.tmdbId || item.id;
            if (excludedIds.has(tmdbId)) return false;
            if (!community4kStore.isMovieEligibleFor4kCatalog(tmdbId, item.year, item.releaseDate)) return false;
            if (genreId && !item.genreIds?.includes(genreId)) return false;
            if (year && item.year !== year) return false;
            return true;
          });
          return match ? { item: match, reason: entry.reason } : null;
        } catch {
          return null;
        }
      })
    );

    for (const found of searchResults) {
      if (found) aiCandidates.push(found);
    }
  }

  // Sample random pages from TMDB's 500-page (10,000-movie) pool strictly >= 2016
  const initialTargetPage =
    aiSuggestion?.suggestedPage &&
    Number.isInteger(aiSuggestion.suggestedPage) &&
    aiSuggestion.suggestedPage >= 1 &&
    aiSuggestion.suggestedPage <= MAX_POOL_PAGES
      ? aiSuggestion.suggestedPage
      : fallbackRandomPage;

  let sampledPage = initialTargetPage;
  const poolMatches: ContentItem[] = [];
  const triedPages = new Set<number>();

  for (let attempt = 0; attempt < 4; attempt++) {
    let pageToTry = attempt === 0 ? initialTargetPage : crypto.randomInt(1, MAX_POOL_PAGES + 1);
    while (triedPages.has(pageToTry) && triedPages.size < MAX_POOL_PAGES) {
      pageToTry = crypto.randomInt(1, MAX_POOL_PAGES + 1);
    }
    triedPages.add(pageToTry);

    const poolResult = await tmdbService.discoverMoviePool(
      {
        genreId,
        year,
        sortBy: sortMode,
        minVoteCount: genreId || year ? 10 : 25,
        minReleaseDate: MIN_4K_POOL_RELEASE_DATE
      },
      pageToTry
    );

    if (poolResult.totalPages < pageToTry && poolResult.totalPages >= 1) {
      const clampedPage = crypto.randomInt(1, poolResult.totalPages + 1);
      const retryResult = await tmdbService.discoverMoviePool(
        {
          genreId,
          year,
          sortBy: sortMode,
          minVoteCount: genreId || year ? 5 : 25,
          minReleaseDate: MIN_4K_POOL_RELEASE_DATE
        },
        clampedPage
      );
      sampledPage = retryResult.page;
      const fresh = retryResult.items.filter(
        (m) => !excludedIds.has(m.tmdbId || m.id) && isPost2016Movie(m)
      );
      poolMatches.push(...shuffleArray(fresh));
      if (poolMatches.length >= 6) break;
    } else {
      sampledPage = poolResult.page;
      const fresh = poolResult.items.filter(
        (m) => !excludedIds.has(m.tmdbId || m.id) && isPost2016Movie(m)
      );
      poolMatches.push(...shuffleArray(fresh));
      if (poolMatches.length >= 6) break;
    }
  }

  const seenInBatch = new Set<number>();
  const combinedQueue: Array<{ item: ContentItem; source: 'gemini_ai_tmdb' | 'tmdb_random_pool'; reason?: string }> = [];

  for (const aiPick of aiCandidates) {
    const id = aiPick.item.tmdbId || aiPick.item.id;
    if (!excludedIds.has(id) && !seenInBatch.has(id)) {
      seenInBatch.add(id);
      combinedQueue.push({ item: aiPick.item, source: 'gemini_ai_tmdb', reason: aiPick.reason });
    }
  }

  for (const poolPick of poolMatches) {
    const id = poolPick.tmdbId || poolPick.id;
    if (!excludedIds.has(id) && !seenInBatch.has(id)) {
      seenInBatch.add(id);
      combinedQueue.push({ item: poolPick, source: 'tmdb_random_pool' });
    }
  }

  if (combinedQueue.length > 0) {
    community4kStore.registerMoviesFromFeed(
      combinedQueue.map(({ item }) => ({
        tmdbId: item.tmdbId || item.id,
        title: item.title,
        year: item.year,
        posterPath: item.posterPath,
        backdropPath: item.backdropPath,
        rating: item.rating || 0,
        genres: item.genres || []
      }))
    );
  }

  const primaryPick = combinedQueue[0] || null;
  const upcomingQueue = combinedQueue
    .slice(1, 7)
    .map(({ item }) => enrichToWatchTestItem(item, reportedIds, userSeenIds));

  const selectionSource: 'gemini_ai_tmdb' | 'tmdb_random_pool' =
    primaryPick?.source === 'gemini_ai_tmdb' ? 'gemini_ai_tmdb' : 'tmdb_random_pool';

  const aiRationale = primaryPick
    ? selectionSource === 'gemini_ai_tmdb'
      ? primaryPick.reason ||
        aiSuggestion?.summaryNote ||
        `Selected by Gemini AI + TMDB (2016–present only) from untested titles outside your seen and community-reported history.`
      : `Drawn randomly from 2016–present TMDB catalog page ${sampledPage} of ${MAX_POOL_PAGES} (up to 10,000 movies), skipping already-reported and seen titles.`
    : 'No additional untested 2016–present movies matched the current filters. Try widening genre or year filters.';

  return {
    movie: primaryPick ? enrichToWatchTestItem(primaryPick.item, reportedIds, userSeenIds) : null,
    upcomingQueue,
    selectionSource,
    aiUsed: Boolean(aiUsed && selectionSource === 'gemini_ai_tmdb'),
    aiRationale,
    aiNote,
    sampledPage,
    maxPoolPages: MAX_POOL_PAGES,
    maxPoolMovies: MAX_POOL_MOVIES
  };
}
