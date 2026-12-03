import express, { Request, Response } from 'express';
import {
  CommunityAuthenticatedRequest,
  optionalCommunityUser,
  requireCommunityAdmin,
  requireCommunityUser
} from '../middleware/authTokenVerifier';
import { community4kStore } from '../services/community4kStore';
import {
  pickNextRandomUntestedMovie,
  search4kRestorationsWithAiSearch
} from '../services/watchTestAiService';
import { MIN_4K_POOL_RELEASE_DATE, MIN_4K_POOL_YEAR, tmdbService } from '../services/tmdbService';
import {
  Community4kConfidenceCategory,
  Community4kMovieItem,
  Community4kProvider,
  Community4kReportStatus,
  WatchTestPoolItem
} from '../../src/types/community4k';

export const community4kApiRouter = express.Router();

function sendOk<T>(res: Response, data: T, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
    timestamp: new Date().toISOString()
  });
}

function sendFail(res: Response, statusCode: number, code: string, message: string) {
  return res.status(statusCode).json({
    success: false,
    error: { code, message },
    timestamp: new Date().toISOString()
  });
}

// -------------------------------------------------------------
// REAL-TIME SSE PROVIDER PRIORITY STREAM & PRIORITY ENDPOINT
// -------------------------------------------------------------

community4kApiRouter.get('/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const initPayload = {
    cinesrc4kMovieIds: community4kStore.getCinesrc4kMovieIds(),
    cinezo4kMovieIds: community4kStore.getCinezo4kMovieIds(),
    timestamp: new Date().toISOString()
  };
  res.write(`event: init\ndata: ${JSON.stringify(initPayload)}\n\n`);

  const onUpdate = (payload: any) => {
    try {
      res.write(`event: provider-priority-update\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // client closed
    }
  };

  community4kStore.priorityEvents.on('update', onUpdate);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      // ignore
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    community4kStore.priorityEvents.off('update', onUpdate);
  });
});

community4kApiRouter.get('/provider-priority/:tmdbId', (req: Request, res: Response) => {
  const tmdbId = Number(req.params.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return sendFail(res, 400, 'INVALID_TMDB_ID', 'Valid TMDB movie ID is required.');
  }
  const summary = community4kStore.computeMovieSummary(tmdbId);
  return sendOk(res, {
    tmdbId,
    primaryProvider: summary.primaryMovieProvider,
    cinesrcSupports4k: summary.cinesrcSupports4k,
    cinezoSupports4k: summary.cinezoPositive4kCount > 0,
    summary
  });
});

community4kApiRouter.post('/ai-restoration-search', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 120) : '';
    const reportedIds = community4kStore.getAllReportedTmdbIds();
    const userSeenIds = req.communityUser
      ? community4kStore.getUserSeenTmdbIds(req.communityUser.uid)
      : new Set<number>();
    const recentAvoidTitles = community4kStore.getRecentReportedOrSeenTitles(req.communityUser?.uid, 20);

    const result = await search4kRestorationsWithAiSearch({
      query,
      avoidTitles: recentAvoidTitles,
      maxResults: 6,
      reportedIds,
      userSeenIds
    });

    return sendOk(res, {
      items: result.items,
      sources: result.sources,
      aiUsed: result.aiUsed,
      note: result.note,
      sourcesCount: result.sources.length
    });
  } catch (err: any) {
    return sendFail(res, 500, 'AI_RESTORATION_SEARCH_ERROR', err?.message || 'Unable to search pre-2016 4K restorations.');
  }
});

// -------------------------------------------------------------
// PUBLIC TMDB MOVIE DISCOVERY + ENRICHED COMMUNITY 4K STATUS
// -------------------------------------------------------------

community4kApiRouter.get('/genres', async (_req: Request, res: Response) => {
  try {
    const genres = await tmdbService.getMovieGenres();
    return sendOk(res, {
      genres,
      tmdbConfigured: tmdbService.isConfigured()
    });
  } catch (err: any) {
    return sendFail(res, 500, 'TMDB_GENRES_ERROR', err?.message || 'Failed loading movie genres.');
  }
});

community4kApiRouter.get('/movies', async (req: Request, res: Response) => {
  try {
    const feed = String(req.query.feed || 'trending').toLowerCase();
    const query = String(req.query.query || '').trim();
    const genreId = req.query.genreId ? Number(req.query.genreId) : undefined;
    const year = req.query.year ? Number(req.query.year) : undefined;
    const providerFilter = String(req.query.provider || 'all').toLowerCase();
    const statusFilter = String(req.query.status || 'all');
    const page = Math.max(1, Math.min(500, Number(req.query.page) || 1));

    if (year && Number.isInteger(year) && year < MIN_4K_POOL_YEAR && !query) {
      return sendOk(res, {
        items: [],
        page: 1,
        totalPages: 1,
        filteredPre2016Count: 0,
        tmdbConfigured: tmdbService.isConfigured()
      });
    }

    let result: { items: any[]; page: number; totalPages: number };

    if (query) {
      result = await tmdbService.searchMovies(query, page);
    } else if (
      (genreId && Number.isInteger(genreId) && genreId > 0) ||
      (year && Number.isInteger(year) && year >= MIN_4K_POOL_YEAR)
    ) {
      const sortByMap: Record<string, string> = {
        popular: 'popularity.desc',
        top_rated: 'vote_average.desc',
        upcoming: 'primary_release_date.desc',
        now_playing: 'primary_release_date.desc',
        trending: 'popularity.desc'
      };
      result = await tmdbService.discoverMoviePool(
        {
          genreId: genreId && Number.isInteger(genreId) ? genreId : undefined,
          year: year && Number.isInteger(year) ? year : undefined,
          sortBy: sortByMap[feed] || 'popularity.desc',
          minReleaseDate: MIN_4K_POOL_RELEASE_DATE
        },
        page
      );
    } else {
      switch (feed) {
        case 'popular':
          result = await tmdbService.getPopular('movie', page);
          break;
        case 'top_rated':
          result = await tmdbService.getTopRated('movie', page);
          break;
        case 'now_playing':
          result = await tmdbService.getNowPlayingMovies(page);
          break;
        case 'upcoming':
          result = await tmdbService.getUpcomingMovies(page);
          break;
        case 'trending':
        default:
          result = await tmdbService.getTrending('movie', 'day', page);
          break;
      }
    }

    const rawMovies = result.items.filter((item) => item.type === 'movie');
    let movies = rawMovies.filter((m) =>
      community4kStore.isMovieEligibleFor4kCatalog(m.tmdbId || m.id, m.year, m.releaseDate)
    );
    const filteredPre2016Count = Math.max(0, rawMovies.length - movies.length);

    if (query && genreId && Number.isInteger(genreId)) {
      movies = movies.filter((m) => Array.isArray(m.genreIds) && m.genreIds.includes(genreId));
    }
    if (query && year && Number.isInteger(year)) {
      movies = movies.filter((m) => m.year === year);
    }

    community4kStore.registerMoviesFromFeed(
      movies.map((m) => ({
        tmdbId: m.tmdbId || m.id,
        title: m.title,
        year: m.year,
        posterPath: m.posterPath,
        backdropPath: m.backdropPath,
        rating: m.rating || 0,
        genres: m.genres || []
      }))
    );

    const enriched: Community4kMovieItem[] = movies
      .map((m) => {
        const tmdbId = m.tmdbId || m.id;
        const summary = community4kStore.computeMovieSummary(tmdbId, {
          tmdbId,
          title: m.title,
          releaseYear: m.year ?? null,
          posterPath: m.posterPath,
          backdropPath: m.backdropPath,
          tmdbRating: m.rating || 0,
          genres: m.genres || []
        });
        const restoration = community4kStore.getVerified4kRestoration(tmdbId);
        return {
          id: m.id,
          tmdbId,
          title: m.title,
          overview: m.overview,
          posterPath: m.posterPath,
          backdropPath: m.backdropPath,
          releaseDate: m.releaseDate,
          year: m.year,
          rating: m.rating || 0,
          voteCount: m.voteCount || 0,
          genres: m.genres || [],
          genreIds: m.genreIds || [],
          popularity: m.popularity,
          communitySummary: summary,
          is4kRestoration: Boolean(restoration),
          restorationNote: restoration?.restorationNote,
          restorationSources: restoration?.sources
        };
      })
      .filter((item) => {
        if (providerFilter === 'cinezo' && item.communitySummary.cinezoReportCount === 0) {
          return false;
        }
        if (providerFilter === 'cinesrc' && item.communitySummary.cinesrcReportCount === 0) {
          return false;
        }
        if (statusFilter !== 'all' && item.communitySummary.category !== statusFilter) {
          return false;
        }
        return true;
      });

    return sendOk(res, {
      items: enriched,
      page: result.page,
      totalPages: result.totalPages,
      filteredPre2016Count,
      tmdbConfigured: tmdbService.isConfigured()
    });
  } catch (err: any) {
    return sendFail(res, 500, 'TMDB_DISCOVERY_ERROR', err?.message || 'Failed loading movies.');
  }
});

community4kApiRouter.get('/catalog', async (req: Request, res: Response) => {
  try {
    const genreId = req.query.genreId ? Number(req.query.genreId) : undefined;
    const year = req.query.year ? Number(req.query.year) : undefined;
    const providerFilter = String(req.query.provider || 'all').toLowerCase();
    const statusFilter = String(req.query.status || 'all') as Community4kConfidenceCategory | 'all';
    const search = String(req.query.search || '').trim().toLowerCase();

    let trendingMovies: any[] = [];
    try {
      const trendingResult = await tmdbService.getTrending('movie', 'day', 1);
      trendingMovies = trendingResult.items.filter(
        (m) =>
          m.type === 'movie' &&
          community4kStore.isMovieEligibleFor4kCatalog(m.tmdbId || m.id, m.year, m.releaseDate)
      );
      community4kStore.registerMoviesFromFeed(
        trendingMovies.map((m) => ({
          tmdbId: m.tmdbId || m.id,
          title: m.title,
          year: m.year,
          posterPath: m.posterPath,
          backdropPath: m.backdropPath,
          rating: m.rating || 0,
          genres: m.genres || []
        }))
      );
    } catch {
      // Proceed cleanly with already-known community movies if TMDB fails
    }

    const trendingSummaries = trendingMovies.map((m) =>
      community4kStore.computeMovieSummary(m.tmdbId || m.id, {
        tmdbId: m.tmdbId || m.id,
        title: m.title,
        releaseYear: m.year ?? null,
        posterPath: m.posterPath,
        backdropPath: m.backdropPath,
        tmdbRating: m.rating || 0,
        genres: m.genres || []
      })
    );

    const { sections, allSummaries, stats } = community4kStore.buildCatalogSections(trendingSummaries);

    const matchesFilter = (s: typeof allSummaries[number]) => {
      if (genreId && Number.isInteger(genreId) && !s.genres.some((g) => g.id === genreId)) {
        return false;
      }
      if (year && Number.isInteger(year) && s.releaseYear !== year) {
        return false;
      }
      if (providerFilter === 'cinezo' && s.cinezoReportCount === 0) {
        return false;
      }
      if (providerFilter === 'cinesrc' && s.cinesrcReportCount === 0) {
        return false;
      }
      if (statusFilter !== 'all' && s.category !== statusFilter) {
        return false;
      }
      if (search && !s.title.toLowerCase().includes(search) && !String(s.tmdbId).includes(search)) {
        return false;
      }
      return true;
    };

    return sendOk(res, {
      sections: {
        communityVerified: sections.communityVerified.filter(matchesFilter),
        available4k: sections.available4k.filter(matchesFilter),
        recentlyVerified: sections.recentlyVerified.filter(matchesFilter),
        trendingDiscoveries: sections.trendingDiscoveries.filter(matchesFilter),
        needsTesting: sections.needsTesting.filter(matchesFilter),
        reportedUnavailable: sections.reportedUnavailable.filter(matchesFilter)
      },
      allSummaries: allSummaries.filter(matchesFilter),
      stats
    });
  } catch (err: any) {
    return sendFail(res, 500, 'CATALOG_ERROR', err?.message || 'Failed loading community 4K catalog.');
  }
});

community4kApiRouter.get('/movies/:tmdbId', optionalCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const tmdbId = Number(req.params.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return sendFail(res, 400, 'INVALID_TMDB_ID', 'Valid TMDB movie ID is required.');
  }

  const detail = community4kStore.getMovieDetail(
    tmdbId,
    req.communityUser ? { uid: req.communityUser.uid, role: req.communityUser.role } : undefined
  );
  return sendOk(res, detail);
});

// -------------------------------------------------------------
// WATCH TEST QUEUE: 10,000-MOVIE POOL, SEEN TRACKING & AI PICKER
// -------------------------------------------------------------

community4kApiRouter.get('/watch-test/movie/:tmdbId', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  const tmdbId = Number(req.params.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return sendFail(res, 400, 'INVALID_TMDB_ID', 'Valid TMDB movie ID is required.');
  }

  try {
    const movie = await tmdbService.getMovieDetails(tmdbId);
    let restoration = community4kStore.getVerified4kRestoration(tmdbId);

    // If pre-2016 and not yet verified as a 4K restoration, verify exclusively via AI Google Search grounding
    if (!community4kStore.isMovieEligibleFor4kCatalog(tmdbId, movie.year, movie.releaseDate)) {
      const verifyCheck = await search4kRestorationsWithAiSearch({
        query: `${movie.title} ${movie.year || ''}`.trim(),
        maxResults: 3
      });
      restoration = community4kStore.getVerified4kRestoration(tmdbId);
      if (!restoration && verifyCheck.items.every((it) => it.tmdbId !== tmdbId)) {
        return sendFail(
          res,
          403,
          'PRE_2016_BLOCKED',
          `"${movie.title}" (${movie.year || 'Pre-2016'}) is excluded under the 2016–present policy because AI Search did not find a verified 4K restoration.`
        );
      }
    }

    const reportedIds = community4kStore.getAllReportedTmdbIds();
    const userSeenIds = req.communityUser
      ? community4kStore.getUserSeenTmdbIds(req.communityUser.uid)
      : new Set<number>();

    const summary = community4kStore.computeMovieSummary(tmdbId, {
      tmdbId,
      title: movie.title,
      releaseYear: movie.year ?? null,
      posterPath: movie.posterPath,
      backdropPath: movie.backdropPath,
      tmdbRating: movie.rating || 0,
      genres: movie.genres || []
    });

    const item: WatchTestPoolItem = {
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

    return sendOk(res, { movie: item });
  } catch (err: any) {
    return sendFail(res, 404, 'MOVIE_NOT_FOUND', err?.message || 'Unable to load movie details.');
  }
});

community4kApiRouter.get('/watch-test/pool', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const page = Math.max(1, Math.min(500, Number(req.query.page) || 1));
    const query = String(req.query.query || '').trim();
    const genreId = req.query.genreId ? Number(req.query.genreId) : undefined;
    const year = req.query.year ? Number(req.query.year) : undefined;
    const sortBy = String(req.query.sortBy || 'popularity.desc');
    const hideReported = req.query.hideReported === 'true';
    const hideSeen = req.query.hideSeen === 'true';

    const reportedIds = community4kStore.getAllReportedTmdbIds();
    const userSeenIds = req.communityUser
      ? community4kStore.getUserSeenTmdbIds(req.communityUser.uid)
      : new Set<number>();

    if (year && Number.isInteger(year) && year < MIN_4K_POOL_YEAR && !query) {
      return sendOk(res, {
        items: [],
        page: 1,
        totalPages: 1,
        maxPoolMovies: 10000,
        reportedCount: reportedIds.size,
        seenCount: userSeenIds.size,
        filteredPre2016Count: 0,
        tmdbConfigured: tmdbService.isConfigured()
      });
    }

    let rawResult: { items: any[]; page: number; totalPages: number };
    if (query) {
      const searchRes = await tmdbService.searchMovies(query, page);
      rawResult = {
        items: searchRes.items,
        page: searchRes.page,
        totalPages: Math.min(500, Math.max(1, searchRes.totalPages))
      };
    } else {
      const poolRes = await tmdbService.discoverMoviePool(
        {
          genreId: genreId && Number.isInteger(genreId) ? genreId : undefined,
          year: year && Number.isInteger(year) ? year : undefined,
          sortBy,
          minReleaseDate: MIN_4K_POOL_RELEASE_DATE
        },
        page
      );
      rawResult = {
        items: poolRes.items,
        page: poolRes.page,
        totalPages: poolRes.totalPages
      };
    }

    const rawMovies = rawResult.items.filter((m) => m.type === 'movie');
    const movies = rawMovies.filter((m) =>
      community4kStore.isMovieEligibleFor4kCatalog(m.tmdbId || m.id, m.year, m.releaseDate)
    );
    const filteredPre2016Count = Math.max(0, rawMovies.length - movies.length);

    community4kStore.registerMoviesFromFeed(
      movies.map((m) => ({
        tmdbId: m.tmdbId || m.id,
        title: m.title,
        year: m.year,
        posterPath: m.posterPath,
        backdropPath: m.backdropPath,
        rating: m.rating || 0,
        genres: m.genres || []
      }))
    );

    const enriched: WatchTestPoolItem[] = movies
      .map((m) => {
        const tmdbId = m.tmdbId || m.id;
        const restoration = community4kStore.getVerified4kRestoration(tmdbId);
        return {
          id: m.id,
          tmdbId,
          title: m.title,
          overview: m.overview,
          posterPath: m.posterPath,
          backdropPath: m.backdropPath,
          releaseDate: m.releaseDate,
          year: m.year,
          rating: m.rating || 0,
          voteCount: m.voteCount || 0,
          genres: m.genres || [],
          genreIds: m.genreIds || [],
          popularity: m.popularity,
          communitySummary: community4kStore.computeMovieSummary(tmdbId, {
            tmdbId,
            title: m.title,
            releaseYear: m.year ?? null,
            posterPath: m.posterPath,
            backdropPath: m.backdropPath,
            tmdbRating: m.rating || 0,
            genres: m.genres || []
          }),
          isReported: reportedIds.has(tmdbId),
          isSeenByUser: userSeenIds.has(tmdbId),
          is4kRestoration: Boolean(restoration),
          restorationNote: restoration?.restorationNote,
          restorationSources: restoration?.sources
        };
      })
      .filter((item) => {
        if (hideReported && item.isReported) return false;
        if (hideSeen && item.isSeenByUser) return false;
        return true;
      });

    return sendOk(res, {
      items: enriched,
      page: rawResult.page,
      totalPages: Math.min(500, rawResult.totalPages || 1),
      maxPoolMovies: 10000,
      reportedCount: reportedIds.size,
      seenCount: userSeenIds.size,
      filteredPre2016Count,
      tmdbConfigured: tmdbService.isConfigured()
    });
  } catch (err: any) {
    return sendFail(res, 500, 'WATCH_TEST_POOL_ERROR', err?.message || 'Failed loading 10,000-movie test pool.');
  }
});

community4kApiRouter.get('/watch-test/seen', optionalCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const entries = req.communityUser
    ? community4kStore.getUserSeenEntries(req.communityUser.uid)
    : [];
  const reportedIds = community4kStore.getAllReportedTmdbIds();
  return sendOk(res, {
    entries,
    seenCount: entries.length,
    reportedCount: reportedIds.size
  });
});

community4kApiRouter.post('/watch-test/seen', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const user = req.communityUser!;
  const tmdbId = Number(req.body?.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return sendFail(res, 400, 'INVALID_TMDB_ID', 'Valid TMDB movie ID is required.');
  }

  const rawReason = String(req.body?.reason || 'marked_seen');
  const reason =
    rawReason === 'reported' || rawReason === 'skipped' ? rawReason : 'marked_seen';

  const entry = community4kStore.markMovieSeenInWatchTest(user.uid, {
    tmdbId,
    title: String(req.body?.title || `Movie #${tmdbId}`),
    releaseYear: req.body?.releaseYear ? Number(req.body.releaseYear) : null,
    posterPath: req.body?.posterPath ? String(req.body.posterPath) : null,
    reason
  });

  return sendOk(res, {
    entry,
    seenCount: community4kStore.getUserSeenTmdbIds(user.uid).size
  });
});

community4kApiRouter.post('/watch-test/next', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const reportedIds = community4kStore.getAllReportedTmdbIds();
    const userSeenIds = req.communityUser
      ? community4kStore.getUserSeenTmdbIds(req.communityUser.uid)
      : new Set<number>();

    const excludedIds = new Set<number>([...reportedIds, ...userSeenIds]);
    const rawClientIds = Array.isArray(req.body?.clientExcludedIds) ? req.body.clientExcludedIds : [];
    for (const val of rawClientIds.slice(0, 10000)) {
      const parsed = Number(val);
      if (Number.isInteger(parsed) && parsed > 0) {
        excludedIds.add(parsed);
      }
    }

    const currentId = Number(req.body?.currentTmdbId);
    if (Number.isInteger(currentId) && currentId > 0) {
      excludedIds.add(currentId);
    }

    const genreId = req.body?.genreId ? Number(req.body.genreId) : undefined;
    const year = req.body?.year ? Number(req.body.year) : undefined;
    const preferAi = req.body?.preferAi !== false;
    const recentAvoidTitles = community4kStore.getRecentReportedOrSeenTitles(
      req.communityUser?.uid,
      30
    );

    const pick = await pickNextRandomUntestedMovie({
      excludedIds,
      reportedIds,
      userSeenIds,
      recentAvoidTitles,
      genreId: genreId && Number.isInteger(genreId) ? genreId : undefined,
      year: year && Number.isInteger(year) ? year : undefined,
      preferAi
    });

    return sendOk(res, {
      ...pick,
      excludedReportedCount: reportedIds.size,
      excludedSeenCount: userSeenIds.size
    });
  } catch (err: any) {
    return sendFail(res, 500, 'WATCH_TEST_NEXT_ERROR', err?.message || 'Unable to select next untested movie.');
  }
});

// -------------------------------------------------------------
// AUTHENTICATED COMMUNITY REPORTING & FLAGGING
// -------------------------------------------------------------

community4kApiRouter.put('/reports/:provider/:tmdbId', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const user = req.communityUser!;
  const provider = String(req.params.provider || '').toLowerCase() as Community4kProvider;
  const tmdbId = Number(req.params.tmdbId);

  try {
    const result = community4kStore.upsertUserReport(
      {
        tmdbId,
        provider,
        title: req.body?.title,
        releaseYear: req.body?.releaseYear,
        posterPath: req.body?.posterPath,
        backdropPath: req.body?.backdropPath,
        tmdbRating: req.body?.tmdbRating,
        genres: req.body?.genres,
        serverName: req.body?.serverName,
        observedResolution: req.body?.observedResolution,
        status: req.body?.status as Community4kReportStatus,
        playbackVerified: Boolean(req.body?.playbackVerified),
        notes: req.body?.notes
      },
      {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role
      }
    );

    return sendOk(
      res,
      {
        report: result.report,
        created: result.created,
        summary: result.summary
      },
      result.created ? 201 : 200
    );
  } catch (err: any) {
    const code = err?.message || 'REPORT_ERROR';
    if (code.startsWith('USER_SUSPENDED:')) {
      return sendFail(
        res,
        403,
        'USER_SUSPENDED',
        `Your 4K reporting access is suspended: ${code.replace('USER_SUSPENDED:', '')}`
      );
    }
    if (code === 'REPORT_LOCKED_BY_MODERATION') {
      return sendFail(res, 403, code, 'This report was removed by moderation and cannot be modified.');
    }
    if (code === 'PLAYBACK_CONFIRMATION_REQUIRED') {
      return sendFail(
        res,
        400,
        code,
        'Please confirm that you actually played the movie and observed 4K playback before choosing 4K Playback Verified.'
      );
    }
    return sendFail(res, 400, code, 'Invalid 4K report submission.');
  }
});

community4kApiRouter.delete('/reports/:provider/:tmdbId', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const user = req.communityUser!;
  const provider = String(req.params.provider || '').toLowerCase() as Community4kProvider;
  const tmdbId = Number(req.params.tmdbId);

  if (provider !== 'cinezo' && provider !== 'cinesrc') {
    return sendFail(res, 400, 'INVALID_PROVIDER', 'Provider must be cinezo or cinesrc.');
  }
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return sendFail(res, 400, 'INVALID_TMDB_ID', 'Valid TMDB ID is required.');
  }

  try {
    const deleted = community4kStore.deleteUserReport(provider, tmdbId, {
      uid: user.uid,
      email: user.email,
      role: user.role
    });
    if (!deleted) {
      return sendFail(res, 404, 'REPORT_NOT_FOUND', 'Report not found.');
    }
    return sendOk(res, { deleted: true, summary: community4kStore.computeMovieSummary(tmdbId) });
  } catch (err: any) {
    return sendFail(res, 403, err?.message || 'DELETE_FORBIDDEN', 'Unable to delete report.');
  }
});

community4kApiRouter.post('/reports/:reportId/flag', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const user = req.communityUser!;
  const reportId = String(req.params.reportId || '').trim();
  if (!reportId) {
    return sendFail(res, 400, 'INVALID_REPORT_ID', 'Report ID is required.');
  }

  try {
    const result = community4kStore.flagReport(
      reportId,
      { uid: user.uid, email: user.email },
      { reason: req.body?.reason, details: req.body?.details }
    );
    return sendOk(res, result, result.alreadyFlagged ? 200 : 201);
  } catch (err: any) {
    const code = err?.message || 'FLAG_ERROR';
    if (code.startsWith('USER_SUSPENDED:')) {
      return sendFail(res, 403, 'USER_SUSPENDED', `Account suspended: ${code.replace('USER_SUSPENDED:', '')}`);
    }
    if (code === 'REPORT_NOT_FOUND') {
      return sendFail(res, 404, code, 'Target report was not found.');
    }
    return sendFail(res, 400, code, 'Could not submit report flag.');
  }
});

// -------------------------------------------------------------
// ADMIN MODERATION ROUTES (SERVER-SIDE ADMIN ONLY)
// -------------------------------------------------------------

community4kApiRouter.get(
  '/moderation/overview',
  requireCommunityUser,
  requireCommunityAdmin,
  (_req: CommunityAuthenticatedRequest, res: Response) => {
    return sendOk(res, community4kStore.getModerationOverview());
  }
);

community4kApiRouter.patch(
  '/moderation/reports/:reportId',
  requireCommunityUser,
  requireCommunityAdmin,
  (req: CommunityAuthenticatedRequest, res: Response) => {
    const admin = req.communityUser!;
    const reportId = String(req.params.reportId || '').trim();
    const action = req.body?.action as 'remove' | 'restore' | 'override';

    if (!['remove', 'restore', 'override'].includes(action)) {
      return sendFail(res, 400, 'INVALID_ACTION', 'Moderation action must be remove, restore, or override.');
    }

    try {
      const updated = community4kStore.moderateReport(reportId, { uid: admin.uid, email: admin.email }, {
        action,
        status: req.body?.status,
        observedResolution: req.body?.observedResolution,
        serverName: req.body?.serverName,
        notes: req.body?.notes,
        playbackVerified: req.body?.playbackVerified
      });
      return sendOk(res, {
        report: updated,
        summary: community4kStore.computeMovieSummary(updated.tmdbId)
      });
    } catch (err: any) {
      return sendFail(res, 404, err?.message || 'MODERATION_FAILED', 'Unable to moderate report.');
    }
  }
);

community4kApiRouter.patch(
  '/moderation/flags/:flagId',
  requireCommunityUser,
  requireCommunityAdmin,
  (req: CommunityAuthenticatedRequest, res: Response) => {
    const admin = req.communityUser!;
    const flagId = String(req.params.flagId || '').trim();
    const decision = req.body?.decision as 'resolved' | 'dismissed';

    if (decision !== 'resolved' && decision !== 'dismissed') {
      return sendFail(res, 400, 'INVALID_DECISION', 'Decision must be resolved or dismissed.');
    }

    try {
      const updated = community4kStore.resolveFlag(
        flagId,
        { uid: admin.uid, email: admin.email },
        decision,
        Boolean(req.body?.removeTargetReport)
      );
      return sendOk(res, { flag: updated });
    } catch (err: any) {
      return sendFail(res, 404, err?.message || 'FLAG_RESOLVE_FAILED', 'Flag not found.');
    }
  }
);

community4kApiRouter.post(
  '/moderation/suspensions',
  requireCommunityUser,
  requireCommunityAdmin,
  (req: CommunityAuthenticatedRequest, res: Response) => {
    const admin = req.communityUser!;
    try {
      const suspension = community4kStore.suspendUser(
        {
          userId: req.body?.userId,
          userEmail: req.body?.userEmail,
          reason: req.body?.reason,
          expiresAt: req.body?.expiresAt || null
        },
        { email: admin.email }
      );
      return sendOk(res, { suspension }, 201);
    } catch (err: any) {
      return sendFail(res, 400, err?.message || 'SUSPEND_FAILED', 'Could not suspend user.');
    }
  }
);

community4kApiRouter.delete(
  '/moderation/suspensions/:userId',
  requireCommunityUser,
  requireCommunityAdmin,
  (req: CommunityAuthenticatedRequest, res: Response) => {
    const admin = req.communityUser!;
    const userId = String(req.params.userId || '').trim();
    const unsuspended = community4kStore.unsuspendUser(userId, { email: admin.email });
    if (!unsuspended) {
      return sendFail(res, 404, 'SUSPENSION_NOT_FOUND', 'Active suspension not found for this user.');
    }
    return sendOk(res, { unsuspended: true });
  }
);
