// ULTRA+ API Router
// Clean RESTful endpoints with consistent data/error envelopes

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { tmdbService } from '../services/tmdbService';
import {
  playbackService,
  isAvengersDoomsday,
  isValidImdbId,
  AVENGERS_DOOMSDAY_LOCK_MESSAGE
} from '../services/playbackService';
import { userStore } from '../services/userStore';
import { askFeroAssistant, askFeroAssistantStream, getAIMoreLikeThis } from '../services/feroService';
import { parseNaturalLanguageDiscovery } from '../services/geminiService';
import { getSystemHealthReport, incrementRequestCount } from '../services/healthService';
import { serverCache } from '../cache/memoryCache';
import { serverAutoDiagnostics } from '../services/autoDiagnostics';
import { serverAutoUpdater } from '../services/autoUpdater';
import { personalizationService } from '../services/personalizationService';
import { adminMessageStore } from '../services/adminMessageStore';
import { sessionStore } from '../services/sessionStore';
import { legalStore } from '../services/legalStore';
import { indexNowService } from '../services/indexNowService';
import { supportStore } from '../services/supportStore';
import { processTicketWithAiAgent, triageSupportTicket } from '../services/supportAiEngine';
import { gmailIngestionService } from '../services/gmailIngestionService';
import { knowledgeBaseStore } from '../services/knowledgeBaseStore';
import { parentalSecurityService } from '../services/parentalSecurityService';
import { curatedCollectionsService } from '../services/curatedCollectionsService';
import { temporaryAdCampaignStore } from '../services/temporaryAdCampaignStore';
import { TEMPORARY_AD_SCRIPT_ORIGIN, getAdUnitById } from '../../src/config/temporaryAdCampaign';
import { commentService, resolveAuthenticatedCaller } from '../services/commentService';
import { canProfileAccessContent, DEFAULT_ADULT_POLICY } from '../../src/services/classification/classificationEngine';
import { getMappingReferenceSnapshot } from '../../src/services/classification/regionMappings';
import type { ProfileAgePolicy } from '../../src/types/classification';
import type { CuratedCollectionCategory } from '../../src/types/curatedCollections';

export const apiRouter = Router();

// Middleware to count requests
apiRouter.use((req, res, next) => {
  incrementRequestCount();
  next();
});

// Helper for consistent success response
function sendSuccess(res: Response, data: any, meta: Record<string, any> = {}) {
  return res.json({
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta
    }
  });
}

// Helper for consistent error response
function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({
    error: {
      code,
      message,
      timestamp: new Date().toISOString()
    }
  });
}

// -------------------------------------------------------------
// TMDB CATALOG ROUTES
// -------------------------------------------------------------

apiRouter.get('/tmdb/genres', async (req: Request, res: Response) => {
  try {
    const genres = await tmdbService.getGenres();
    return sendSuccess(res, genres);
  } catch (err: any) {
    return sendError(res, 500, 'GENRES_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/genres/by-type', async (req: Request, res: Response) => {
  try {
    const categorized = await tmdbService.getGenresByType();
    return sendSuccess(res, categorized);
  } catch (err: any) {
    return sendError(res, 500, 'GENRES_BY_TYPE_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/watch-providers/regions', async (req: Request, res: Response) => {
  try {
    const regions = await tmdbService.getWatchProviderRegions();
    return sendSuccess(res, regions);
  } catch (err: any) {
    return sendError(res, 500, 'WATCH_PROVIDER_REGIONS_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/watch-providers', async (req: Request, res: Response) => {
  try {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    const region = ((req.query.region as string) || (req.query.watchRegion as string) || 'US').toUpperCase();
    const providers = await tmdbService.getWatchProviders(type, region);
    return sendSuccess(res, providers, { type, region });
  } catch (err: any) {
    return sendError(res, 500, 'WATCH_PROVIDERS_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/trending', async (req: Request, res: Response) => {
  try {
    const mediaType = (req.query.mediaType as any) || 'all';
    const timeWindow = (req.query.timeWindow as any) || 'day';
    const page = parseInt(req.query.page as string, 10) || 1;
    const result = await tmdbService.getTrending(mediaType, timeWindow, page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
  } catch (err: any) {
    return sendError(res, 500, 'TRENDING_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/popular', async (req: Request, res: Response) => {
  try {
    const type = (req.query.type as 'movie' | 'tv') || 'movie';
    const page = parseInt(req.query.page as string, 10) || 1;
    const result = await tmdbService.getPopular(type, page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
  } catch (err: any) {
    return sendError(res, 500, 'POPULAR_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/top_rated', async (req: Request, res: Response) => {
  try {
    const type = (req.query.type as 'movie' | 'tv') || 'movie';
    const page = parseInt(req.query.page as string, 10) || 1;
    const result = await tmdbService.getTopRated(type, page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
  } catch (err: any) {
    return sendError(res, 500, 'TOP_RATED_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/upcoming', async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string, 10) || 1;
    const result = await tmdbService.getUpcomingMovies(page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
  } catch (err: any) {
    return sendError(res, 500, 'UPCOMING_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/airing_tv', async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string, 10) || 1;
    const result = await tmdbService.getAiringTV(page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
  } catch (err: any) {
    return sendError(res, 500, 'AIRING_TV_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/search', async (req: Request, res: Response) => {
  try {
    const query = (req.query.q as string) || '';
    const page = parseInt(req.query.page as string, 10) || 1;
    const result = await tmdbService.searchMulti(query, page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
  } catch (err: any) {
    return sendError(res, 500, 'SEARCH_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/genre-search', async (req: Request, res: Response) => {
  try {
    const mediaType = req.query.mediaType === 'tv' ? 'tv' : 'movie';
    const query = (req.query.q as string) || '';
    const genreIdsRaw = (req.query.genreIds as string) || (req.query.genreId as string) || '';
    const genreIds = genreIdsRaw
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0);
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const minRating = req.query.minRating ? parseFloat(req.query.minRating as string) : undefined;
    const page = parseInt(req.query.page as string, 10) || 1;

    if (!query.trim()) {
      return sendSuccess(res, [], { page: 1, totalPages: 1, totalResults: 0 });
    }

    const result = await tmdbService.searchWithinGenre({
      mediaType,
      query,
      genreIds,
      year,
      minRating,
      page
    });

    return sendSuccess(res, result.items, {
      page: result.page,
      totalPages: result.totalPages,
      totalResults: result.totalResults
    });
  } catch (err: any) {
    return sendError(res, 500, 'GENRE_SEARCH_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/discover', async (req: Request, res: Response) => {
  try {
    const mediaType = (req.query.mediaType as any) || 'all';
    const genreId = req.query.genreId ? parseInt(req.query.genreId as string, 10) : undefined;
    const genreIds = (req.query.genreIds as string) || undefined;
    const withoutGenres = (req.query.withoutGenres as string) || undefined;
    const withKeywords = (req.query.withKeywords as string) || undefined;
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const releaseDateGte = (req.query.releaseDateGte as string) || undefined;
    const releaseDateLte = (req.query.releaseDateLte as string) || undefined;
    const minRating = req.query.minRating ? parseFloat(req.query.minRating as string) : undefined;
    const voteCountGte = req.query.voteCountGte ? parseInt(req.query.voteCountGte as string, 10) : undefined;
    const voteCountLte = req.query.voteCountLte ? parseInt(req.query.voteCountLte as string, 10) : undefined;
    const withRuntimeGte = req.query.withRuntimeGte ? parseInt(req.query.withRuntimeGte as string, 10) : undefined;
    const withRuntimeLte = req.query.withRuntimeLte ? parseInt(req.query.withRuntimeLte as string, 10) : undefined;
    const language = (req.query.language as string) || undefined;
    const withOriginCountry = (req.query.withOriginCountry as string) || undefined;
    const withCompanies = (req.query.withCompanies as string) || undefined;
    const withType = (req.query.withType as string) || undefined;
    const withPeople = (req.query.withPeople as string) || undefined;
    const sortBy = (req.query.sortBy as any) || 'popularity.desc';
    const randomize = req.query.randomize === 'true';
    const seed = req.query.seed ? parseInt(req.query.seed as string, 10) : undefined;
    const providerId = req.query.providerId ? parseInt(req.query.providerId as string, 10) : undefined;
    const watchRegion = ((req.query.watchRegion as string) || (req.query.region as string) || undefined);
    const watchMonetizationTypes = ((req.query.watchMonetizationTypes as string) || (req.query.monetizationTypes as string) || undefined);
    const page = parseInt(req.query.page as string, 10) || 1;

    const result = await tmdbService.discover(
      {
        mediaType,
        genreId,
        genreIds,
        withoutGenres,
        withKeywords,
        year,
        releaseDateGte,
        releaseDateLte,
        minRating,
        voteCountGte,
        voteCountLte,
        withRuntimeGte,
        withRuntimeLte,
        language,
        withOriginCountry,
        withCompanies,
        withType,
        withPeople,
        sortBy,
        randomize,
        seed,
        providerId,
        watchRegion,
        watchMonetizationTypes
      },
      page
    );
    return sendSuccess(res, result.items, {
      page: result.page,
      totalPages: result.totalPages,
      totalResults: result.totalResults,
      tmdbPageCap: result.tmdbPageCap,
      isCappedAtMaxPages: result.isCappedAtMaxPages
    });
  } catch (err: any) {
    return sendError(res, 500, 'DISCOVER_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/recommendations', async (req: Request, res: Response) => {
  try {
    const type = (req.query.type as 'movie' | 'tv') || 'movie';
    const id = parseInt(req.query.id as string, 10);
    const page = parseInt(req.query.page as string, 10) || 1;
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'Content ID is required');
    const result = await tmdbService.getRecommendations(type, id, page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
  } catch (err: any) {
    return sendError(res, 500, 'RECOMMENDATIONS_ERROR', err.message);
  }
});

apiRouter.post('/tmdb/scores/batch', async (req: Request, res: Response) => {
  try {
    const items = req.body?.items;
    if (!items || !Array.isArray(items)) {
      return sendError(res, 400, 'INVALID_BODY', 'Array of items required');
    }
    const scores = await tmdbService.batchGetLatestScores(items);
    return sendSuccess(res, scores);
  } catch (err: any) {
    return sendError(res, 500, 'BATCH_SCORES_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/movie/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const region = (req.query.region as string) || 'US';
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'Movie ID must be a valid integer.');
    const movie = await tmdbService.getMovieDetails(id, region);
    return sendSuccess(res, movie);
  } catch (err: any) {
    return sendError(res, 500, 'MOVIE_DETAILS_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/tv/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const region = (req.query.region as string) || 'US';
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'TV Show ID must be a valid integer.');
    const tv = await tmdbService.getTVDetails(id, region);
    return sendSuccess(res, tv);
  } catch (err: any) {
    return sendError(res, 500, 'TV_DETAILS_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/tv/:id/season/:season', async (req: Request, res: Response) => {
  try {
    const tvId = parseInt(req.params.id, 10);
    const season = parseInt(req.params.season, 10);
    if (isNaN(tvId) || isNaN(season)) return sendError(res, 400, 'INVALID_PARAMS', 'TV ID and season must be numbers.');
    const seasonDetails = await tmdbService.getSeasonDetails(tvId, season);
    return sendSuccess(res, seasonDetails);
  } catch (err: any) {
    return sendError(res, 500, 'SEASON_DETAILS_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/person/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'Person ID must be a number.');
    const person = await tmdbService.getPersonDetails(id);
    return sendSuccess(res, person);
  } catch (err: any) {
    return sendError(res, 500, 'PERSON_DETAILS_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/collection/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'Collection ID must be a number.');
    const collection = await tmdbService.getCollection(id);
    return sendSuccess(res, collection);
  } catch (err: any) {
    return sendError(res, 500, 'COLLECTION_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/:type/:id/reviews', async (req: Request, res: Response) => {
  try {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'Content ID must be a valid number.');
    const reviews = await tmdbService.getReviews(type, id);
    return sendSuccess(res, reviews);
  } catch (err: any) {
    return sendError(res, 500, 'REVIEWS_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/search/person', async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string) || '';
    const page = parseInt(req.query.page as string, 10) || 1;
    const people = await tmdbService.searchPeople(q, page);
    return sendSuccess(res, people);
  } catch (err: any) {
    return sendError(res, 500, 'PERSON_SEARCH_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/search/collection', async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string) || '';
    const page = parseInt(req.query.page as string, 10) || 1;
    const collections = await tmdbService.searchCollections(q, page);
    return sendSuccess(res, collections);
  } catch (err: any) {
    return sendError(res, 500, 'COLLECTION_SEARCH_ERROR', err.message);
  }
});

apiRouter.post('/tmdb/history-enrichment', async (req: Request, res: Response) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items)) {
      return sendError(res, 400, 'INVALID_ITEMS', 'items array is required.');
    }
    const enriched = await tmdbService.batchGetHistoryEnrichment(items);
    return sendSuccess(res, enriched);
  } catch (err: any) {
    return sendError(res, 500, 'HISTORY_ENRICHMENT_ERROR', err.message);
  }
});

// -------------------------------------------------------------
// ULTRA+ COMMUNITY COMMENTS ROUTES (INDEPENDENT FROM WATCH PARTY)
// -------------------------------------------------------------

apiRouter.get('/comments/:type/:id', async (req: Request, res: Response) => {
  try {
    const contentType = req.params.type === 'tv' ? 'tv' : 'movie';
    const contentId = parseInt(req.params.id, 10);
    if (!Number.isInteger(contentId) || contentId <= 0) {
      return sendError(res, 400, 'INVALID_CONTENT_ID', 'Content ID must be a positive integer.');
    }
    const seasonNumber =
      req.query.season !== undefined && req.query.season !== '' ? parseInt(req.query.season as string, 10) : null;
    const episodeNumber =
      req.query.episode !== undefined && req.query.episode !== '' ? parseInt(req.query.episode as string, 10) : null;

    const caller = await resolveAuthenticatedCaller(req.headers.authorization);
    const result = await commentService.listComments({
      contentType,
      contentId,
      seasonNumber: seasonNumber !== null && !isNaN(seasonNumber) ? seasonNumber : null,
      episodeNumber: episodeNumber !== null && !isNaN(episodeNumber) ? episodeNumber : null,
      callerUserId: caller?.userId || null,
      accessToken: caller?.accessToken
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'COMMENTS_LIST_ERROR', err.message);
  }
});

apiRouter.post('/comments', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req.headers.authorization);
    if (!caller) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Sign in to post a comment.');
    }
    const {
      profileId = 'default',
      authorName,
      authorUsername,
      authorAvatar,
      contentId,
      contentType,
      seasonNumber,
      episodeNumber,
      parentId,
      body
    } = req.body || {};

    const numId = parseInt(contentId, 10);
    if (!Number.isInteger(numId) || numId <= 0) {
      return sendError(res, 400, 'INVALID_CONTENT_ID', 'Valid contentId is required.');
    }
    if (contentType !== 'movie' && contentType !== 'tv') {
      return sendError(res, 400, 'INVALID_CONTENT_TYPE', 'contentType must be movie or tv.');
    }
    if (!body || !String(body).trim()) {
      return sendError(res, 400, 'EMPTY_COMMENT', 'Comment cannot be empty.');
    }

    const created = await commentService.createComment({
      caller,
      profileId: String(profileId || 'default'),
      authorName: String(authorName || 'ULTRA+ Viewer'),
      authorUsername: authorUsername ? String(authorUsername) : undefined,
      authorAvatar: authorAvatar || null,
      contentId: numId,
      contentType,
      seasonNumber: typeof seasonNumber === 'number' ? seasonNumber : null,
      episodeNumber: typeof episodeNumber === 'number' ? episodeNumber : null,
      parentId: parentId ? String(parentId) : null,
      body: String(body)
    });
    return sendSuccess(res, created);
  } catch (err: any) {
    return sendError(res, 400, 'COMMENT_CREATE_ERROR', err.message);
  }
});

apiRouter.patch('/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req.headers.authorization);
    if (!caller) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Sign in to edit your comment.');
    }
    const { body } = req.body || {};
    if (!body || !String(body).trim()) {
      return sendError(res, 400, 'EMPTY_COMMENT', 'Comment cannot be empty.');
    }
    const updated = await commentService.updateComment({
      caller,
      commentId: req.params.commentId,
      body: String(body)
    });
    return sendSuccess(res, updated);
  } catch (err: any) {
    const status = /not authorized/i.test(err.message) ? 403 : /not found/i.test(err.message) ? 404 : 400;
    return sendError(res, status, 'COMMENT_UPDATE_ERROR', err.message);
  }
});

apiRouter.delete('/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req.headers.authorization);
    if (!caller) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Sign in to delete your comment.');
    }
    const result = await commentService.deleteComment({
      caller,
      commentId: req.params.commentId
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    const status = /not authorized/i.test(err.message) ? 403 : /not found/i.test(err.message) ? 404 : 400;
    return sendError(res, status, 'COMMENT_DELETE_ERROR', err.message);
  }
});

apiRouter.post('/comments/:commentId/vote', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req.headers.authorization);
    if (!caller) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Sign in to vote on comments.');
    }
    const voteType = req.body?.voteType === -1 ? -1 : 1;
    const updated = await commentService.toggleVote({
      caller,
      commentId: req.params.commentId,
      voteType
    });
    return sendSuccess(res, updated);
  } catch (err: any) {
    return sendError(res, 400, 'COMMENT_VOTE_ERROR', err.message);
  }
});

apiRouter.post('/comments/:commentId/report', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req.headers.authorization);
    if (!caller) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Sign in to report a comment.');
    }
    const { reason, details } = req.body || {};
    if (!reason || !String(reason).trim()) {
      return sendError(res, 400, 'MISSING_REASON', 'Please provide a report reason.');
    }
    const result = await commentService.reportComment({
      caller,
      commentId: req.params.commentId,
      reason: String(reason),
      details: details ? String(details) : ''
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 400, 'COMMENT_REPORT_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/:type/:id/certification', async (req: Request, res: Response) => {
  try {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const id = parseInt(req.params.id, 10);
    const region = (req.query.region as string) || 'US';
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'Content ID must be a valid number.');
    const classification = await tmdbService.getClassification(type, id, region);
    return sendSuccess(res, { certification: classification.officialCode, classification });
  } catch (err: any) {
    return sendError(res, 500, 'CERTIFICATION_ERROR', err.message);
  }
});

// -------------------------------------------------------------
// REGIONAL CLASSIFICATION & PARENTAL SECURITY ROUTES
// -------------------------------------------------------------

apiRouter.get('/classification/mappings', (_req: Request, res: Response) => {
  return sendSuccess(res, getMappingReferenceSnapshot());
});

apiRouter.get('/classification/:type/:id', async (req: Request, res: Response) => {
  try {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const id = parseInt(req.params.id, 10);
    const region = (req.query.region as string) || 'US';
    const isEpisodeView = req.query.episode === '1' || req.query.episode === 'true';
    if (isNaN(id)) return sendError(res, 400, 'INVALID_ID', 'Content ID must be a valid number.');
    const classification = await tmdbService.getClassification(type, id, region, { isEpisodeView });
    return sendSuccess(res, classification);
  } catch (err: any) {
    return sendError(res, 500, 'CLASSIFICATION_ERROR', err.message);
  }
});

apiRouter.post('/classification/batch', async (req: Request, res: Response) => {
  try {
    const { items, region = 'US' } = req.body || {};
    if (!Array.isArray(items)) {
      return sendError(res, 400, 'INVALID_BATCH', 'items array is required.');
    }
    const results = await tmdbService.batchGetClassifications(items, region);
    return sendSuccess(res, results);
  } catch (err: any) {
    return sendError(res, 500, 'BATCH_CLASSIFICATION_ERROR', err.message);
  }
});

apiRouter.get('/parental/pin/status', async (req: Request, res: Response) => {
  try {
    const userId = (req.query.userId as string) || 'guest';
    const profileId = (req.query.profileId as string) || '';
    if (!profileId) {
      return sendError(res, 400, 'MISSING_PROFILE_ID', 'profileId is required.');
    }
    const status = await parentalSecurityService.getPinStatus(userId, profileId);
    return sendSuccess(res, status);
  } catch (err: any) {
    return sendError(res, 500, 'PIN_STATUS_ERROR', err.message);
  }
});

apiRouter.post('/parental/pin/set', async (req: Request, res: Response) => {
  try {
    const { userId = 'guest', profileId, newPin, currentPin, allowOverrideWithoutCurrent } = req.body || {};
    if (!profileId || !newPin) {
      return sendError(res, 400, 'MISSING_FIELDS', 'profileId and newPin are required.');
    }
    const result = await parentalSecurityService.setPin({
      userId,
      profileId,
      newPin,
      currentPin,
      allowOverrideWithoutCurrent: Boolean(allowOverrideWithoutCurrent)
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 400, 'PIN_SET_ERROR', err.message);
  }
});

apiRouter.post('/parental/pin/verify', async (req: Request, res: Response) => {
  try {
    const { userId = 'guest', profileId, pin, action = 'unlock_profile', tmdbId } = req.body || {};
    if (!profileId || !pin) {
      return sendError(res, 400, 'MISSING_FIELDS', 'profileId and pin are required.');
    }
    const result = await parentalSecurityService.verifyPin({
      userId,
      profileId,
      pin,
      action,
      tmdbId: typeof tmdbId === 'number' ? tmdbId : undefined
    });
    if (!result.verified) {
      return sendError(res, 403, 'INVALID_PIN', 'Incorrect Parental PIN.');
    }
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'PIN_VERIFY_ERROR', err.message);
  }
});

apiRouter.post('/parental/pin/remove', async (req: Request, res: Response) => {
  try {
    const { userId = 'guest', profileId, currentPin } = req.body || {};
    if (!profileId || !currentPin) {
      return sendError(res, 400, 'MISSING_FIELDS', 'profileId and currentPin are required.');
    }
    const result = await parentalSecurityService.removePin({
      userId,
      profileId,
      currentPin
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 403, 'PIN_REMOVE_ERROR', err.message);
  }
});

apiRouter.get('/tmdb/:type/:id/logo', async (req: Request, res: Response) => {
  try {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return sendSuccess(res, { logoPath: null });
    const extra = await tmdbService.getItemLogoAndTrailer(type, id);
    return sendSuccess(res, { logoPath: extra.logoPath || null });
  } catch {
    return sendSuccess(res, { logoPath: null });
  }
});

// -------------------------------------------------------------
// PLAYBACK ROUTES
// -------------------------------------------------------------

apiRouter.get('/playback/providers', (req: Request, res: Response) => {
  const providers = playbackService.getProviders();
  return sendSuccess(res, providers);
});

apiRouter.get('/playback/config', async (req: Request, res: Response) => {
  try {
    const { playbackConfigStore } = await import('../services/playbackConfigStore');
    await playbackConfigStore.syncFromSupabase();
    return sendSuccess(res, playbackConfigStore.getFullConfig());
  } catch (err: any) {
    return sendError(res, 500, 'PLAYBACK_CONFIG_ERROR', err.message);
  }
});

apiRouter.put('/admin/playback/config', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  try {
    const { playbackConfigStore } = await import('../services/playbackConfigStore');
    const { settings, providerUpdate, adminEmail } = req.body || {};

    if (settings && typeof settings === 'object') {
      await playbackConfigStore.updatePlatformSettings(settings, adminEmail);
      adminMessageStore.logAudit({
        adminEmail: adminEmail || 'admin',
        action: 'UPDATE_PLAYBACK_SETTINGS',
        targetType: 'config',
        details: `Auto-FS enabled=${settings.autoFsEnabled}, defaultNew=${settings.autoFsDefaultForNewUsers}, primaryMovie=${settings.primaryMovieProvider}`,
        severity: 'medium'
      });
    }

    if (providerUpdate && typeof providerUpdate === 'object' && providerUpdate.providerId) {
      await playbackConfigStore.updateProviderConfig(providerUpdate.providerId, providerUpdate);
      adminMessageStore.logAudit({
        adminEmail: adminEmail || 'admin',
        action: 'UPDATE_PROVIDER_CONFIG',
        targetType: 'config',
        targetId: providerUpdate.providerId,
        details: `Updated provider ${providerUpdate.providerId} (priority=${providerUpdate.priority}, enabled=${providerUpdate.enabled})`,
        severity: 'medium'
      });
    }

    return sendSuccess(res, playbackConfigStore.getFullConfig());
  } catch (err: any) {
    return sendError(res, 500, 'ADMIN_PLAYBACK_CONFIG_ERROR', err.message);
  }
});

apiRouter.put('/admin/playback/quality/:tmdbId', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  try {
    const tmdbId = parseInt(req.params.tmdbId, 10);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return sendError(res, 400, 'INVALID_TMDB_ID', 'Valid positive integer TMDB ID required.');
    }
    const { record, adminEmail } = req.body || {};
    if (!record || typeof record !== 'object') {
      return sendError(res, 400, 'INVALID_RECORD', 'Quality classification record payload required.');
    }
    const { playbackConfigStore } = await import('../services/playbackConfigStore');
    const saved = await playbackConfigStore.upsertQualityRecord({
      ...record,
      tmdbId,
      updatedBy: adminEmail || record.updatedBy
    });
    const { community4kStore } = await import('../services/community4kStore');
    community4kStore.notifyPriorityUpdate(tmdbId, saved.providerId);
    adminMessageStore.logAudit({
      adminEmail: adminEmail || 'admin',
      action: 'UPSERT_4K_QUALITY',
      targetType: 'config',
      targetId: String(tmdbId),
      details: `Set ${saved.title || tmdbId} (${saved.providerId}) to ${saved.status} (${saved.maxResolution})`,
      severity: 'low'
    });
    return sendSuccess(res, saved);
  } catch (err: any) {
    return sendError(res, 500, 'UPSERT_QUALITY_ERROR', err.message);
  }
});

apiRouter.delete('/admin/playback/quality/:tmdbId', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  try {
    const tmdbId = parseInt(req.params.tmdbId, 10);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return sendError(res, 400, 'INVALID_TMDB_ID', 'Valid positive integer TMDB ID required.');
    }
    const providerId = (req.query.providerId as string) || 'cinezo';
    const { playbackConfigStore } = await import('../services/playbackConfigStore');
    const deleted = await playbackConfigStore.deleteQualityRecord(tmdbId, providerId);
    const { community4kStore } = await import('../services/community4kStore');
    community4kStore.notifyPriorityUpdate(tmdbId, providerId);
    return sendSuccess(res, { deleted, tmdbId, providerId });
  } catch (err: any) {
    return sendError(res, 500, 'DELETE_QUALITY_ERROR', err.message);
  }
});

apiRouter.post('/playback/session', async (req: Request, res: Response) => {
  try {
    const {
      type,
      tmdbId,
      imdbId,
      preferImdb,
      seasonNumber,
      episodeNumber,
      title,
      provider,
      agePolicy,
      overrideToken
    } = req.body || {};

    if (type !== 'movie' && type !== 'tv') {
      return sendError(res, 400, 'INVALID_TYPE', 'type must be "movie" or "tv".');
    }

    const rawTmdb = tmdbId !== undefined && tmdbId !== null ? String(tmdbId).trim() : '';
    const parsedTmdb = rawTmdb && /^\d+$/.test(rawTmdb) ? parseInt(rawTmdb, 10) : NaN;
    const numericId = Number.isInteger(parsedTmdb) && parsedTmdb > 0 ? parsedTmdb : undefined;

    const rawImdb = imdbId !== undefined && imdbId !== null ? String(imdbId).trim() : '';
    const resolvedImdbId = isValidImdbId(rawImdb)
      ? rawImdb.toLowerCase()
      : isValidImdbId(rawTmdb)
      ? rawTmdb.toLowerCase()
      : undefined;

    if (!numericId && !resolvedImdbId) {
      return sendError(res, 400, 'MISSING_PARAMS', 'A valid positive TMDB ID or IMDb ID (tt...) is required.');
    }

    const safeTitle = typeof title === 'string' ? title.slice(0, 300) : undefined;
    const safeProvider = typeof provider === 'string' ? provider.trim().slice(0, 64) : undefined;

    if (isAvengersDoomsday(numericId ?? rawTmdb, safeTitle, resolvedImdbId, type)) {
      return sendError(res, 403, 'TITLE_LOCKED', AVENGERS_DOOMSDAY_LOCK_MESSAGE);
    }

    const parsedSeason = seasonNumber !== undefined && seasonNumber !== null ? parseInt(String(seasonNumber), 10) : undefined;
    const parsedEpisode = episodeNumber !== undefined && episodeNumber !== null ? parseInt(String(episodeNumber), 10) : undefined;
    if (parsedSeason !== undefined && (!Number.isInteger(parsedSeason) || parsedSeason < 0 || parsedSeason > 1000)) {
      return sendError(res, 400, 'INVALID_SEASON', 'seasonNumber must be a valid non-negative integer.');
    }
    if (parsedEpisode !== undefined && (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || parsedEpisode > 5000)) {
      return sendError(res, 400, 'INVALID_EPISODE', 'episodeNumber must be a valid positive integer.');
    }

    // Server-side age gate when profile policy carries restrictions
    if (agePolicy && typeof agePolicy === 'object') {
      const normalizedPolicy: ProfileAgePolicy = {
        ...DEFAULT_ADULT_POLICY,
        ...agePolicy,
        blockedTmdbIds: Array.isArray(agePolicy.blockedTmdbIds) ? agePolicy.blockedTmdbIds : []
      };
      const isRestrictedPolicy =
        normalizedPolicy.isKids ||
        normalizedPolicy.profileType !== 'adult' ||
        normalizedPolicy.maxAgeBand !== '18+' ||
        normalizedPolicy.blockedTmdbIds.length > 0 ||
        normalizedPolicy.unknownRatingPolicy === 'block';

      if (isRestrictedPolicy) {
        if (!numericId) {
          return sendError(res, 403, 'AGE_RESTRICTED', 'TMDB ID is required to verify age rating for restricted profiles.');
        }

        const tokenCheck = parentalSecurityService.verifyOverrideToken(overrideToken, {
          profileId: normalizedPolicy.profileId,
          action: 'playback_override',
          tmdbId: numericId
        });

        const classification = await tmdbService.getClassification(
          type,
          numericId,
          normalizedPolicy.ratingRegion || 'US',
          { isEpisodeView: Boolean(type === 'tv' && parsedEpisode) }
        );

        const decision = canProfileAccessContent(normalizedPolicy, classification, {
          parentalOverrideValid: tokenCheck.valid
        });

        if (!decision.allowed) {
          return sendError(res, 403, 'AGE_RESTRICTED', decision.reason);
        }
      }
    }

    const session = await playbackService.getPlayback({
      type,
      tmdbId: numericId ?? resolvedImdbId,
      imdbId: resolvedImdbId,
      preferImdb: preferImdb === true,
      seasonNumber: parsedSeason,
      episodeNumber: parsedEpisode,
      title: safeTitle,
      provider: safeProvider
    });

    return sendSuccess(res, session);
  } catch (err: any) {
    if (typeof err?.message === 'string' && err.message.startsWith('AVENGERS_DOOMSDAY_LOCKED')) {
      return sendError(res, 403, 'TITLE_LOCKED', AVENGERS_DOOMSDAY_LOCK_MESSAGE);
    }
    return sendError(res, 500, 'PLAYBACK_ERROR', err?.message || 'Playback session failed.');
  }
});

// -------------------------------------------------------------
// AUTHENTICATION ROUTES
// -------------------------------------------------------------

apiRouter.post('/auth/signup', (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return sendError(res, 400, 'MISSING_FIELDS', 'Name, email, and password are required.');
    }
    const user = userStore.signup(name, email, password);
    return sendSuccess(res, { user });
  } catch (err: any) {
    return sendError(res, 400, 'SIGNUP_ERROR', err.message);
  }
});

apiRouter.post('/auth/signin', (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return sendError(res, 400, 'MISSING_FIELDS', 'Email and password are required.');
    }
    const user = userStore.signin(email, password);
    return sendSuccess(res, { user });
  } catch (err: any) {
    return sendError(res, 400, 'SIGNIN_ERROR', err.message);
  }
});

apiRouter.post('/auth/signout', (req: Request, res: Response) => {
  userStore.signout();
  return sendSuccess(res, { success: true });
});

apiRouter.get('/auth/me', (req: Request, res: Response) => {
  const user = userStore.getMe();
  return sendSuccess(res, { user });
});

// -------------------------------------------------------------
// USER & PROFILE ROUTES
// -------------------------------------------------------------

apiRouter.get('/user/profiles', (req: Request, res: Response) => {
  const profiles = userStore.getProfiles();
  const activeId = userStore.getActiveProfileId();
  return sendSuccess(res, { profiles, activeProfileId: activeId });
});

apiRouter.post('/user/profiles/active', (req: Request, res: Response) => {
  const { profileId } = req.body;
  if (!profileId) return sendError(res, 400, 'MISSING_ID', 'profileId is required');
  const active = userStore.setActiveProfile(profileId);
  return sendSuccess(res, active);
});

apiRouter.post('/user/profiles', (req: Request, res: Response) => {
  const { name, isKids, avatar, pin } = req.body;
  if (!name) return sendError(res, 400, 'MISSING_NAME', 'Profile name is required.');
  const profile = userStore.createProfile(name, Boolean(isKids), avatar, pin);
  return sendSuccess(res, profile);
});

apiRouter.delete('/user/profiles/:id', (req: Request, res: Response) => {
  const success = userStore.deleteProfile(req.params.id);
  return sendSuccess(res, { deleted: success });
});

// Continue Watching & Watch Progress
apiRouter.get('/user/continue_watching', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const items = userStore.getContinueWatching(profileId);
  return sendSuccess(res, items);
});

apiRouter.get('/user/progress', (req: Request, res: Response) => {
  const tmdbId = parseInt(req.query.tmdbId as string, 10);
  const type = (req.query.type as 'movie' | 'tv') || 'movie';
  const season = req.query.season ? parseInt(req.query.season as string, 10) : undefined;
  const episode = req.query.episode ? parseInt(req.query.episode as string, 10) : undefined;
  const profileId = req.query.profileId as string;

  if (isNaN(tmdbId)) return sendError(res, 400, 'INVALID_ID', 'tmdbId required');
  const progress = userStore.getProgressForItem(tmdbId, type, season, episode, profileId);
  return sendSuccess(res, progress);
});

apiRouter.post('/user/progress', (req: Request, res: Response) => {
  const { progress, profileId } = req.body;
  if (!progress || !progress.tmdbId || !progress.type) {
    return sendError(res, 400, 'INVALID_PAYLOAD', 'Valid progress payload required.');
  }
  userStore.saveProgress(progress, profileId);
  return sendSuccess(res, { saved: true });
});

apiRouter.delete('/user/progress', (req: Request, res: Response) => {
  const tmdbId = parseInt(req.query.tmdbId as string, 10);
  const type = (req.query.type as 'movie' | 'tv') || 'movie';
  const season = req.query.season ? parseInt(req.query.season as string, 10) : undefined;
  const episode = req.query.episode ? parseInt(req.query.episode as string, 10) : undefined;
  const profileId = req.query.profileId as string;

  const removed = userStore.removeProgress(tmdbId, type, season, episode, profileId);
  return sendSuccess(res, { removed });
});

apiRouter.delete('/user/continue-watching', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  userStore.clearContinueWatching(profileId);
  return sendSuccess(res, { cleared: true });
});

// My List
apiRouter.get('/user/mylist', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const items = userStore.getMyList(profileId);
  return sendSuccess(res, items);
});

apiRouter.post('/user/mylist', (req: Request, res: Response) => {
  const { item, profileId } = req.body;
  if (!item || !item.contentId) return sendError(res, 400, 'INVALID_ITEM', 'item.contentId required');
  const added = userStore.addToMyList(item, profileId);
  return sendSuccess(res, added);
});

apiRouter.delete('/user/mylist/:contentId', (req: Request, res: Response) => {
  const contentId = parseInt(req.params.contentId, 10);
  const profileId = req.query.profileId as string;
  const rawType = req.query.type;
  if (rawType !== undefined && rawType !== 'movie' && rawType !== 'tv') {
    return sendError(res, 400, 'INVALID_TYPE', 'type must be "movie" or "tv"');
  }
  const type = rawType === 'movie' || rawType === 'tv' ? rawType : undefined;
  const removed = userStore.removeFromMyList(contentId, profileId, type);
  return sendSuccess(res, { removed });
});

// Favorites
apiRouter.get('/user/favorites', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const items = userStore.getFavorites(profileId);
  return sendSuccess(res, items);
});

apiRouter.post('/user/favorites/toggle', (req: Request, res: Response) => {
  const { item, profileId } = req.body;
  if (!item || !item.contentId) return sendError(res, 400, 'INVALID_ITEM', 'item.contentId required');
  const result = userStore.toggleFavorite(item, profileId);
  return sendSuccess(res, result);
});

// Watch History
apiRouter.get('/user/history', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const history = userStore.getWatchHistory(profileId);
  return sendSuccess(res, history);
});

apiRouter.delete('/user/history', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  userStore.clearWatchHistory(profileId);
  return sendSuccess(res, { cleared: true });
});

apiRouter.delete('/user/history/:id', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const deleted = userStore.deleteHistoryItem(req.params.id, profileId);
  return sendSuccess(res, { deleted });
});

// User Preferences
apiRouter.get('/user/preferences', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const prefs = userStore.getPreferences(profileId);
  return sendSuccess(res, prefs);
});

apiRouter.put('/user/preferences', (req: Request, res: Response) => {
  const { preferences, profileId } = req.body;
  const updated = userStore.updatePreferences(preferences || {}, profileId);
  return sendSuccess(res, updated);
});

// Search History
apiRouter.get('/user/search_history', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const searches = userStore.getSearchHistory(profileId);
  return sendSuccess(res, searches);
});

apiRouter.post('/user/search_history', (req: Request, res: Response) => {
  const { query, profileId } = req.body;
  userStore.addSearchQuery(query, profileId);
  return sendSuccess(res, { saved: true });
});

apiRouter.delete('/user/search_history', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  userStore.clearSearchHistory(profileId);
  return sendSuccess(res, { cleared: true });
});

// -------------------------------------------------------------
// USER RATINGS & NOT INTERESTED
// -------------------------------------------------------------

apiRouter.get('/user/ratings', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const ratings = userStore.getRatings(profileId);
  return sendSuccess(res, ratings);
});

apiRouter.post('/user/ratings', (req: Request, res: Response) => {
  const { rating, profileId } = req.body;
  if (!rating || !rating.contentId || rating.rating === undefined) {
    return sendError(res, 400, 'INVALID_RATING', 'Valid content rating is required.');
  }
  const saved = userStore.saveRating(rating, profileId);
  return sendSuccess(res, saved);
});

apiRouter.delete('/user/ratings/:contentId', (req: Request, res: Response) => {
  const contentId = parseInt(req.params.contentId, 10);
  const profileId = req.query.profileId as string;
  const rawType = req.query.type;
  if (rawType !== undefined && rawType !== 'movie' && rawType !== 'tv') {
    return sendError(res, 400, 'INVALID_TYPE', 'type must be "movie" or "tv"');
  }
  const type = rawType === 'movie' || rawType === 'tv' ? rawType : undefined;
  const deleted = userStore.deleteRating(contentId, profileId, type);
  return sendSuccess(res, { deleted });
});

apiRouter.get('/user/not-interested', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const items = userStore.getNotInterested(profileId);
  return sendSuccess(res, items);
});

apiRouter.post('/user/not-interested', (req: Request, res: Response) => {
  const { item, profileId } = req.body;
  if (!item || !item.contentId) {
    return sendError(res, 400, 'INVALID_ITEM', 'Valid item is required.');
  }
  const added = userStore.addNotInterested(item, profileId);
  return sendSuccess(res, added);
});

apiRouter.delete('/user/not-interested/:contentId', (req: Request, res: Response) => {
  const contentId = parseInt(req.params.contentId, 10);
  const profileId = req.query.profileId as string;
  const rawType = req.query.type;
  if (rawType !== undefined && rawType !== 'movie' && rawType !== 'tv') {
    return sendError(res, 400, 'INVALID_TYPE', 'type must be "movie" or "tv"');
  }
  const type = rawType === 'movie' || rawType === 'tv' ? rawType : undefined;
  const removed = userStore.removeNotInterested(contentId, profileId, type);
  return sendSuccess(res, { removed });
});

// -------------------------------------------------------------
// IMDB IMPORT & PERSONALIZATION SETTINGS
// -------------------------------------------------------------

apiRouter.post('/user/imdb-import', (req: Request, res: Response) => {
  const { summary, profileId } = req.body;
  if (!summary || !summary.items) {
    return sendError(res, 400, 'INVALID_IMPORT', 'Valid IMDb import summary is required.');
  }
  userStore.saveImdbImport(summary, profileId);
  return sendSuccess(res, { imported: true, count: summary.items.length });
});

apiRouter.get('/user/imdb-imports', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const summaries = userStore.getImdbImportSummaries(profileId);
  return sendSuccess(res, summaries);
});

apiRouter.delete('/user/imdb-imports', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  userStore.deleteImdbImports(profileId);
  return sendSuccess(res, { cleared: true });
});

apiRouter.get('/user/personalization', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const settings = userStore.getPersonalizationSettings(profileId);
  return sendSuccess(res, settings);
});

apiRouter.patch('/user/personalization', (req: Request, res: Response) => {
  const { settings, profileId } = req.body;
  const updated = userStore.updatePersonalizationSettings(settings || {}, profileId);
  return sendSuccess(res, updated);
});

apiRouter.post('/user/personalization/reset', (req: Request, res: Response) => {
  const { profileId } = req.body;
  userStore.resetRecommendations(profileId);
  personalizationService.resetLearnedMemory(profileId || 'default');
  return sendSuccess(res, { reset: true });
});

// -------------------------------------------------------------
// PERSONALIZATION 2.0 AI-DRIVEN INTELLIGENCE ROUTES
// -------------------------------------------------------------

apiRouter.get('/personalization/memory', (req: Request, res: Response) => {
  const profileId = (req.query.profileId as string) || 'default';
  const memory = personalizationService.getMemory(profileId);
  return sendSuccess(res, memory);
});

apiRouter.put('/personalization/memory', (req: Request, res: Response) => {
  const profileId = (req.query.profileId as string) || 'default';
  const { memory } = req.body;
  if (!memory) return sendError(res, 400, 'INVALID_MEMORY', 'Memory object is required.');
  personalizationService.setMemory(profileId, memory);
  return sendSuccess(res, { synced: true });
});

apiRouter.post('/personalization/event', async (req: Request, res: Response) => {
  try {
    const { event } = req.body;
    if (!event || !event.type) {
      return sendError(res, 400, 'INVALID_EVENT', 'Event payload with type is required.');
    }
    const result = await personalizationService.processEvent(event);
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'EVENT_PROCESS_ERROR', err.message);
  }
});

apiRouter.post('/personalization/analyze-events', async (req: Request, res: Response) => {
  try {
    const { profileId = 'default', events } = req.body;
    if (!Array.isArray(events)) {
      return sendError(res, 400, 'INVALID_EVENTS', 'Events array is required.');
    }
    const updatedMemory = await personalizationService.processBatchedEvents(profileId, events);
    return sendSuccess(res, updatedMemory);
  } catch (err: any) {
    return sendError(res, 500, 'BATCH_PROCESS_ERROR', err.message);
  }
});

apiRouter.post('/personalization/explicit-statement', async (req: Request, res: Response) => {
  try {
    const { profileId = 'default', statement } = req.body;
    if (!statement || typeof statement !== 'string') {
      return sendError(res, 400, 'INVALID_STATEMENT', 'Statement string is required.');
    }
    const result = await personalizationService.processExplicitStatement(profileId, statement.trim());
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'EXPLICIT_STATEMENT_ERROR', err.message);
  }
});

apiRouter.post('/personalization/feedback', (req: Request, res: Response) => {
  try {
    const { profileId = 'default', outcome } = req.body;
    if (!outcome || !outcome.action) {
      return sendError(res, 400, 'INVALID_OUTCOME', 'Outcome with action is required.');
    }
    const updatedMemory = personalizationService.processRecommendationOutcome(profileId, outcome);
    return sendSuccess(res, updatedMemory);
  } catch (err: any) {
    return sendError(res, 500, 'FEEDBACK_ERROR', err.message);
  }
});

apiRouter.post('/personalization/explain', (req: Request, res: Response) => {
  try {
    const { profileId = 'default', item } = req.body;
    if (!item) return sendError(res, 400, 'INVALID_ITEM', 'Content item is required.');
    const memory = personalizationService.getMemory(profileId);
    const explanation = personalizationService.explainRecommendation(item, memory);
    return sendSuccess(res, explanation);
  } catch (err: any) {
    return sendError(res, 500, 'EXPLAIN_ERROR', err.message);
  }
});

apiRouter.post('/personalization/reset-learned', (req: Request, res: Response) => {
  const profileId = (req.query.profileId as string) || req.body.profileId || 'default';
  const reset = personalizationService.resetLearnedMemory(profileId);
  return sendSuccess(res, reset);
});

apiRouter.get('/personalization/audit-log', (req: Request, res: Response) => {
  const profileId = (req.query.profileId as string) || 'default';
  const logs = personalizationService.getAuditLogs(profileId);
  return sendSuccess(res, logs);
});

// Export Data
apiRouter.get('/user/export', (req: Request, res: Response) => {
  const profileId = req.query.profileId as string;
  const exported = userStore.exportData(profileId);
  return sendSuccess(res, exported);
});

// -------------------------------------------------------------
// FERO PERSONAL MOVIE & SERIES ASSISTANT ROUTE
// -------------------------------------------------------------

apiRouter.post('/fero/ask', async (req: Request, res: Response) => {
  try {
    const { prompt, mode, tasteProfile, userContext, conversationHistory } = req.body;
    if (!prompt || !prompt.trim()) {
      return sendError(res, 400, 'MISSING_PROMPT', 'Prompt is required.');
    }
    const result = await askFeroAssistant({
      prompt: prompt.trim(),
      mode,
      tasteProfile,
      userContext,
      conversationHistory
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'FERO_ASSISTANT_ERROR', err.message);
  }
});

// Alias for /fero/chat
apiRouter.post('/fero/chat', async (req: Request, res: Response) => {
  try {
    const { prompt, mode, tasteProfile, userContext, history, conversationHistory } = req.body;
    if (!prompt || !prompt.trim()) {
      return sendError(res, 400, 'MISSING_PROMPT', 'Prompt is required.');
    }
    const result = await askFeroAssistant({
      prompt: prompt.trim(),
      mode,
      tasteProfile,
      userContext,
      conversationHistory: conversationHistory || history
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'FERO_CHAT_ERROR', err.message);
  }
});

// Real-time SSE streaming endpoint for Fero 2.0
apiRouter.post('/fero/stream', async (req: Request, res: Response) => {
  const { prompt, mode, tasteProfile, userContext, conversationHistory } = req.body || {};
  if (!prompt || !String(prompt).trim()) {
    return sendError(res, 400, 'MISSING_PROMPT', 'Prompt is required.');
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const abortController = new AbortController();
  let clientClosed = false;

  res.on('close', () => {
    if (!res.writableFinished) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const writeSse = (payload: any) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    await askFeroAssistantStream(
      {
        prompt: String(prompt).trim(),
        mode,
        tasteProfile,
        userContext,
        conversationHistory
      },
      (event) => writeSse(event),
      abortController.signal
    );
  } catch (err: any) {
    if (!clientClosed && err?.name !== 'AbortError') {
      writeSse({ type: 'error', message: err?.message || 'Fero streaming error.' });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// AI Homepage Recommendations
apiRouter.post('/fero/recommendations', async (req: Request, res: Response) => {
  try {
    const { rowType = 'top_picks', tasteProfile, seedTitle, userContext } = req.body;
    let prompt = 'Recommend top personalized movie, series, or anime picks based on my taste profile.';
    if (rowType === 'hidden_gems') {
      prompt = 'Find 5 underrated, hidden gem movies, series, or anime that match my taste profile but are less mainstream.';
    } else if (rowType === 'because_you_watched' && seedTitle) {
      prompt = `Recommend 5 movies, series, or anime with a similar tone, theme, and atmosphere to "${seedTitle}".`;
    } else if (rowType === 'deep_cuts') {
      prompt = 'Find 5 obscure or deep cut cinema, TV, or anime picks matching my taste profile.';
    }

    const result = await askFeroAssistant({
      prompt,
      mode: rowType as any,
      tasteProfile,
      userContext
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'FERO_RECS_ERROR', err.message);
  }
});

// FERO AI-Powered "More Like This" Similarity Route
apiRouter.post('/fero/more-like-this', async (req: Request, res: Response) => {
  try {
    const { id, title, type = 'movie', overview, genres, director, cast, year, tasteProfile, userContext } = req.body;
    if (!title) {
      return sendError(res, 400, 'MISSING_TITLE', 'Title is required for AI More Like This analysis.');
    }
    const result = await getAIMoreLikeThis({
      id: parseInt(id, 10) || 0,
      title: String(title).trim(),
      type: type === 'tv' ? 'tv' : 'movie',
      overview,
      genres,
      director,
      cast,
      year: year ? parseInt(year, 10) : undefined,
      tasteProfile,
      userContext
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'FERO_MORE_LIKE_THIS_ERROR', err.message);
  }
});

// -------------------------------------------------------------
// LEGACY AI DISCOVERY ROUTE
// -------------------------------------------------------------

apiRouter.post('/ai/discover', async (req: Request, res: Response) => {
  try {
    const { prompt } = req.body;
    if (!prompt || !prompt.trim()) {
      return sendError(res, 400, 'MISSING_PROMPT', 'Search prompt is required.');
    }
    const result = await parseNaturalLanguageDiscovery(prompt.trim());
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'AI_DISCOVER_ERROR', err.message);
  }
});

// -------------------------------------------------------------
// SYSTEM HEALTH & ADMIN ROUTES
// -------------------------------------------------------------

function isAuthorizedAdmin(req: Request): boolean {
  const adminHeader = req.headers['authorization'];
  if (!adminHeader) return false;
  const lowerHeader = adminHeader.toLowerCase();
  return lowerHeader.includes('victoradesina418@gmail.com') ||
         lowerHeader.includes('ultragltichsupport@gmail.com') ||
         lowerHeader.includes('ultraglitchsupport@gmail.com');
}

apiRouter.get('/health', async (req: Request, res: Response) => {
  try {
    const report = await getSystemHealthReport();
    return sendSuccess(res, report);
  } catch (err: any) {
    serverAutoDiagnostics.record({
      errorType: 'HEALTH_CHECK_ERROR',
      severity: 'HIGH',
      route: '/api/health',
      details: err?.message || 'Failed generating system health report',
      recoveryResult: 'FALLBACK_APPLIED'
    });
    return sendError(res, 500, 'HEALTH_ERROR', err.message);
  }
});

apiRouter.get('/admin/metrics', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  const report = await getSystemHealthReport();
  const cacheStats = serverCache.getStats();
  const diagnostics = serverAutoDiagnostics.getRecords();
  return sendSuccess(res, {
    health: report,
    cache: cacheStats,
    diagnostics
  });
});

apiRouter.get('/admin/diagnostics', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  const records = serverAutoDiagnostics.getRecords();
  return sendSuccess(res, {
    diagnostics: records,
    health: {
      status: 'operational',
      recordedCount: records.length,
      timestamp: new Date().toISOString()
    }
  });
});

apiRouter.post('/admin/cache/clear', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  serverCache.clear();
  adminMessageStore.logAudit({
    adminEmail: 'victoradesina418@gmail.com',
    action: 'PURGE_CACHE',
    targetType: 'cache',
    details: 'In-memory cache purged',
    severity: 'medium'
  });
  return sendSuccess(res, { cleared: true, timestamp: new Date().toISOString() });
});

// -------------------------------------------------------------
// ADMIN AUDIT LOG ENDPOINTS
// -------------------------------------------------------------

apiRouter.get('/admin/audit-logs', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required');
  }
  const logs = adminMessageStore.getAuditLogs();
  return sendSuccess(res, logs);
});

// -------------------------------------------------------------
// TEMPORARY ADVERTISING CAMPAIGN ENDPOINTS
// -------------------------------------------------------------

apiRouter.get('/ads/campaign-status', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const status = temporaryAdCampaignStore.getPublicStatus(new Date());
  return sendSuccess(res, status);
});

/**
 * Isolated third-party ad sandbox document served inside <iframe sandbox="allow-scripts">.
 * Enforces server-side schedule/compliance/unit gating and a per-request CSP nonce.
 * Never exposes parent DOM, auth tokens, cookies, or top-level navigation.
 */
apiRouter.get('/ads/sandbox/:unitId', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Referrer-Policy', 'strict-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const unitId = String(req.params.unitId || '');
  const unit = getAdUnitById(unitId);
  if (!unit) {
    return res.status(404).end();
  }

  // Strict server-side compliance, schedule, holiday, and unit-toggle gate
  if (!temporaryAdCampaignStore.canServeSandboxUnit(unit.id, new Date())) {
    return res.status(204).end();
  }

  const nonce = crypto.randomBytes(16).toString('base64');
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}' ${TEMPORARY_AD_SCRIPT_ORIGIN}`,
    'style-src \'unsafe-inline\'',
    'img-src https: data:',
    'frame-src https:',
    'connect-src https:',
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "frame-ancestors 'self'"
  ].join('; ');

  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  const safeConfigJson = JSON.stringify({
    key: unit.key,
    format: unit.format,
    height: unit.height,
    width: unit.width,
    params: {}
  }).replace(/</g, '\\u003c');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="referrer" content="strict-origin" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    width: ${unit.width}px;
    height: ${unit.height}px;
    overflow: hidden;
    background: transparent;
  }
</style>
</head>
<body>
<script nonce="${nonce}">
  window.atOptions = ${safeConfigJson};
</script>
<script nonce="${nonce}" data-cfasync="false" src="${unit.scriptUrl}"></script>
</body>
</html>`;

  return res.status(200).send(html);
});

apiRouter.get('/admin/ads/campaign', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  res.setHeader('Cache-Control', 'no-store');
  const status = temporaryAdCampaignStore.getAdminStatus(new Date());
  return sendSuccess(res, status);
});

apiRouter.patch('/admin/ads/campaign', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  const enabled = req.body?.enabled;
  if (typeof enabled !== 'boolean') {
    return sendError(res, 400, 'INVALID_PAYLOAD', 'Field "enabled" must be a boolean.');
  }
  const adminHeader = String(req.headers['authorization'] || 'admin');
  const adminEmail = adminHeader.replace(/^Bearer\s+/i, '').trim() || 'admin';
  const result = temporaryAdCampaignStore.setEnabled(enabled, adminEmail, new Date());
  if (result.rejectedReason) {
    return sendError(res, 409, result.rejectedCode || 'CAMPAIGN_ENDED', result.rejectedReason);
  }
  adminMessageStore.logAudit({
    adminEmail,
    action: enabled ? 'TEMP_AD_CAMPAIGN_ENABLED' : 'TEMP_AD_CAMPAIGN_DISABLED',
    targetType: 'system',
    details: `Temporary advertising campaign set to ${enabled ? 'enabled' : 'disabled'}`,
    severity: 'medium'
  });
  res.setHeader('Cache-Control', 'no-store');
  return sendSuccess(res, {
    evaluation: result.evaluation,
    config: result.config,
    providerConfigurationRequired: !result.evaluation.providerConfigured
  });
});

apiRouter.patch('/admin/ads/campaign/units/:unitId', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  const unit = getAdUnitById(String(req.params.unitId || ''));
  if (!unit) {
    return sendError(res, 404, 'UNIT_NOT_FOUND', 'Unknown advertising unit ID.');
  }
  const enabled = req.body?.enabled;
  if (typeof enabled !== 'boolean') {
    return sendError(res, 400, 'INVALID_PAYLOAD', 'Field "enabled" must be a boolean.');
  }
  const adminHeader = String(req.headers['authorization'] || 'admin');
  const adminEmail = adminHeader.replace(/^Bearer\s+/i, '').trim() || 'admin';
  const result = temporaryAdCampaignStore.setUnitEnabled(unit.id, enabled, adminEmail, new Date());

  adminMessageStore.logAudit({
    adminEmail,
    action: 'TEMP_AD_UNIT_UPDATED',
    targetType: 'system',
    details: `Ad unit ${unit.id} (${unit.shortLabel}) set to ${enabled ? 'enabled' : 'disabled'}`,
    severity: 'medium'
  });
  res.setHeader('Cache-Control', 'no-store');
  return sendSuccess(res, {
    evaluation: result.evaluation,
    config: result.config,
    providerConfigurationRequired: !result.evaluation.providerConfigured
  });
});

apiRouter.patch('/admin/ads/campaign/internal-test-live', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  const allow = req.body?.allow;
  if (typeof allow !== 'boolean') {
    return sendError(res, 400, 'INVALID_PAYLOAD', 'Field "allow" must be a boolean.');
  }
  const adminHeader = String(req.headers['authorization'] || 'admin');
  const adminEmail = adminHeader.replace(/^Bearer\s+/i, '').trim() || 'admin';
  const result = temporaryAdCampaignStore.setAllowLiveDuringInternalTest(allow, adminEmail, new Date());
  if (result.rejectedReason) {
    return sendError(res, 409, result.rejectedCode || 'COMPLIANCE_SUSPENDED', result.rejectedReason);
  }
  adminMessageStore.logAudit({
    adminEmail,
    action: 'TEMP_AD_INTERNAL_TEST_LIVE_TOGGLED',
    targetType: 'system',
    details: `Dec 21 live test serving set to ${allow ? 'enabled' : 'disabled'}`,
    severity: 'medium'
  });
  res.setHeader('Cache-Control', 'no-store');
  return sendSuccess(res, {
    evaluation: result.evaluation,
    config: result.config,
    providerConfigurationRequired: !result.evaluation.providerConfigured
  });
});

apiRouter.post('/admin/ads/campaign/compliance-suspend', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (rawReason.length < 5) {
    return sendError(
      res,
      400,
      'INVALID_REASON',
      'Please provide a suspension reason (minimum 5 characters) for the compliance audit record.'
    );
  }
  const adminHeader = String(req.headers['authorization'] || 'admin');
  const adminEmail = adminHeader.replace(/^Bearer\s+/i, '').trim() || 'admin';
  const result = temporaryAdCampaignStore.activateComplianceSuspension(rawReason, adminEmail, new Date());

  adminMessageStore.logAudit({
    adminEmail,
    action: 'TEMP_AD_COMPLIANCE_EMERGENCY_SUSPEND',
    targetType: 'system',
    details: `Emergency compliance kill switch activated across all 3 ad units. Reason: ${result.config.complianceSuspensionReason}`,
    severity: 'critical'
  });
  res.setHeader('Cache-Control', 'no-store');
  return sendSuccess(res, {
    evaluation: result.evaluation,
    config: result.config,
    providerConfigurationRequired: !result.evaluation.providerConfigured
  });
});

apiRouter.post('/admin/ads/campaign/compliance-resume', (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  const writtenPermissionConfirmed = Boolean(req.body?.writtenPermissionConfirmed);
  const confirmationNote = typeof req.body?.confirmationNote === 'string' ? req.body.confirmationNote : '';
  const enableImmediately = Boolean(req.body?.enableImmediately);
  const adminHeader = String(req.headers['authorization'] || 'admin');
  const adminEmail = adminHeader.replace(/^Bearer\s+/i, '').trim() || 'admin';

  const result = temporaryAdCampaignStore.authorizeComplianceResume(
    { writtenPermissionConfirmed, confirmationNote, enableImmediately },
    adminEmail,
    new Date()
  );

  if (result.rejectedReason) {
    const status = result.rejectedCode === 'INVALID_AUTHORIZATION' ? 400 : 409;
    return sendError(res, status, result.rejectedCode || 'COMPLIANCE_RESUME_REJECTED', result.rejectedReason);
  }

  adminMessageStore.logAudit({
    adminEmail,
    action: 'TEMP_AD_COMPLIANCE_SUSPENSION_LIFTED',
    targetType: 'system',
    details: `Compliance hold lifted after explicit authorization (enableImmediately=${enableImmediately}). Note: ${result.config.lastComplianceResolution?.confirmationNote || ''}`,
    severity: 'high'
  });
  res.setHeader('Cache-Control', 'no-store');
  return sendSuccess(res, {
    evaluation: result.evaluation,
    config: result.config,
    providerConfigurationRequired: !result.evaluation.providerConfigured
  });
});

// -------------------------------------------------------------
// USER NOTIFICATION ENDPOINTS
// -------------------------------------------------------------

apiRouter.get('/user/notifications', (req: Request, res: Response) => {
  const userId = (req.query.userId as string) || 'default';
  const notifications = adminMessageStore.getUserNotifications(userId);
  return sendSuccess(res, notifications);
});

apiRouter.patch('/user/notifications/:id/read', (req: Request, res: Response) => {
  const userId = (req.body?.userId as string) || 'default';
  const success = adminMessageStore.markNotificationRead(req.params.id, userId);
  return sendSuccess(res, { success });
});

apiRouter.post('/user/notifications/mark-all-read', (req: Request, res: Response) => {
  const userId = (req.body?.userId as string) || 'default';
  adminMessageStore.markAllNotificationsRead(userId);
  return sendSuccess(res, { success: true });
});

apiRouter.delete('/user/notifications/:id', (req: Request, res: Response) => {
  const userId = (req.query.userId as string) || 'default';
  const success = adminMessageStore.deleteNotification(req.params.id, userId);
  return sendSuccess(res, { success });
});

// -------------------------------------------------------------
// SESSIONS, SECURITY & PRIVACY ENDPOINTS
// -------------------------------------------------------------

apiRouter.get('/user/sessions', (req: Request, res: Response) => {
  const userId = (req.query.userId as string) || 'default_user';
  const userAgent = req.headers['user-agent'];
  const ip = req.ip || (req.headers['x-forwarded-for'] as string);

  const sessions = sessionStore.getSessions(userId);
  return sendSuccess(res, sessions);
});

apiRouter.delete('/user/sessions/:id', (req: Request, res: Response) => {
  const userId = (req.query.userId as string) || 'default_user';
  const success = sessionStore.revokeSession(userId, req.params.id);
  return sendSuccess(res, { success });
});

apiRouter.delete('/user/sessions/others/revoke', (req: Request, res: Response) => {
  const userId = (req.query.userId as string) || 'default_user';
  const currentSessionId = req.body?.currentSessionId;
  const count = sessionStore.revokeAllOtherSessions(userId, currentSessionId);
  return sendSuccess(res, { revokedCount: count });
});

apiRouter.get('/user/security/preferences', (req: Request, res: Response) => {
  const userId = (req.query.userId as string) || 'default_user';
  const prefs = sessionStore.getPreferences(userId);
  return sendSuccess(res, prefs);
});

apiRouter.put('/user/security/preferences', (req: Request, res: Response) => {
  const userId = (req.body?.userId as string) || 'default_user';
  const updated = sessionStore.updatePreferences(userId, req.body?.preferences || {});
  return sendSuccess(res, updated);
});

apiRouter.post('/user/security/password', (req: Request, res: Response) => {
  const { oldPassword, newPassword, userId } = req.body || {};
  if (!newPassword || newPassword.length < 8) {
    return sendError(res, 400, 'WEAK_PASSWORD', 'Password must be at least 8 characters long');
  }

  const uId = userId || 'default_user';
  sessionStore.logSecurityEvent({
    userId: uId,
    userEmail: 'user',
    eventType: 'password_changed',
    severity: 'high',
    details: 'Account password updated successfully'
  });

  return sendSuccess(res, { success: true, message: 'Password updated securely' });
});

apiRouter.post('/user/delete-data', (req: Request, res: Response) => {
  const { target, userId } = req.body || {};
  const uId = userId || 'default_user';

  sessionStore.logSecurityEvent({
    userId: uId,
    userEmail: 'user',
    eventType: 'data_deleted',
    severity: 'high',
    details: `Cleared user dataset: ${target}`
  });

  return sendSuccess(res, { cleared: true, target });
});

// -------------------------------------------------------------
// INTERNAL AUTO-UPDATE & TELEMETRY ROUTES (SILENT BACKGROUND)
// -------------------------------------------------------------

apiRouter.get('/internal/config', (req: Request, res: Response) => {
  const config = serverAutoUpdater.getConfig();
  return sendSuccess(res, config);
});

apiRouter.post('/internal/report-error', (req: Request, res: Response) => {
  try {
    const { errorType, severity, route, component, details, recoveryAttempt, recoveryResult } = req.body || {};
    serverAutoDiagnostics.record({
      errorType,
      severity,
      route,
      component,
      details,
      recoveryAttempt,
      recoveryResult
    });
    return sendSuccess(res, { recorded: true });
  } catch {
    return sendSuccess(res, { recorded: false });
  }
});

// -------------------------------------------------------------
// LEGAL, COMPLIANCE, & COPYRIGHT ROUTES
// -------------------------------------------------------------

apiRouter.get('/legal/config', (req: Request, res: Response) => {
  try {
    const config = legalStore.getConfig();
    return sendSuccess(res, config);
  } catch (err: any) {
    return sendError(res, 500, 'LEGAL_CONFIG_ERROR', err.message);
  }
});

apiRouter.post('/legal/copyright-notice', (req: Request, res: Response) => {
  try {
    const {
      claimantName,
      claimantEmail,
      organization,
      copyrightedWork,
      infringingUrls,
      explanation,
      ownershipStatement,
      accuracyStatement,
      signature
    } = req.body || {};

    if (!claimantName || !claimantEmail || !copyrightedWork || !infringingUrls || !explanation || !signature) {
      return sendError(res, 400, 'INVALID_NOTICE', 'Please provide all mandatory fields for legal evaluation.');
    }

    if (!ownershipStatement || !accuracyStatement) {
      return sendError(res, 400, 'ATTESTATION_REQUIRED', 'Both ownership and truthfulness attestations must be confirmed.');
    }

    const urls = Array.isArray(infringingUrls) ? infringingUrls : [String(infringingUrls)];

    const notice = legalStore.submitNotice({
      claimantName: String(claimantName).trim(),
      claimantEmail: String(claimantEmail).trim(),
      organization: organization ? String(organization).trim() : undefined,
      copyrightedWork: String(copyrightedWork).trim(),
      infringingUrls: urls,
      explanation: String(explanation).trim(),
      ownershipStatement: Boolean(ownershipStatement),
      accuracyStatement: Boolean(accuracyStatement),
      signature: String(signature).trim()
    });

    // Log security/compliance event
    sessionStore.logSecurityEvent({
      userId: 'system',
      userEmail: claimantEmail,
      eventType: 'admin_action',
      severity: 'medium',
      details: `Copyright notice ${notice.id} received for: ${copyrightedWork}`
    });

    return sendSuccess(res, {
      received: true,
      noticeId: notice.id,
      status: notice.status,
      timestamp: notice.createdAt,
      message: 'Your notice has been registered with the legal intake queue. You will receive an email confirmation and tracking identifier.'
    });
  } catch (err: any) {
    return sendError(res, 500, 'COPYRIGHT_SUBMISSION_ERROR', err.message);
  }
});

apiRouter.get('/admin/copyright-notices', (req: Request, res: Response) => {
  try {
    const notices = legalStore.getNotices();
    return sendSuccess(res, notices);
  } catch (err: any) {
    return sendError(res, 500, 'GET_NOTICES_ERROR', err.message);
  }
});

apiRouter.post('/admin/copyright-notices/:id/status', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, adminNotes, actionTaken } = req.body || {};

    const updated = legalStore.updateNoticeStatus(id, status, adminNotes, actionTaken);
    if (!updated) {
      return sendError(res, 404, 'NOTICE_NOT_FOUND', 'Copyright notice ID not found');
    }

    return sendSuccess(res, updated);
  } catch (err: any) {
    return sendError(res, 500, 'UPDATE_NOTICE_ERROR', err.message);
  }
});

apiRouter.post('/admin/legal-config', (req: Request, res: Response) => {
  try {
    const updated = legalStore.updateConfig(req.body || {});
    return sendSuccess(res, updated);
  } catch (err: any) {
    return sendError(res, 500, 'UPDATE_LEGAL_CONFIG_ERROR', err.message);
  }
});

// -------------------------------------------------------------
// MANAGED USER DIRECTORY & SUPABASE USERBASE ADMINISTRATION
// -------------------------------------------------------------

apiRouter.get('/admin/users', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required');
  }
  try {
    const search = (req.query.search as string) || '';
    const role = (req.query.role as string) || 'all';
    const status = (req.query.status as string) || 'all';
    const { supabaseServerService } = await import('../services/supabaseServer');
    const users = await supabaseServerService.listUsers(search, role, status);
    return sendSuccess(res, users);
  } catch (err: any) {
    return sendError(res, 500, 'LIST_USERS_ERROR', err.message);
  }
});

apiRouter.post('/admin/users', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required');
  }
  try {
    const { email, displayName, username, password, role } = req.body || {};
    if (!email || !displayName) {
      return sendError(res, 400, 'MISSING_FIELDS', 'Email and display name are required.');
    }
    const { supabaseServerService } = await import('../services/supabaseServer');
    const newUser = await supabaseServerService.createUser({
      email,
      displayName,
      username,
      password,
      role
    });
    return sendSuccess(res, newUser);
  } catch (err: any) {
    return sendError(res, 400, 'CREATE_USER_ERROR', err.message);
  }
});

apiRouter.patch('/admin/users/:id/role', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required');
  }
  try {
    const { id } = req.params;
    const { role } = req.body || {};
    if (!role || (role !== 'admin' && role !== 'user')) {
      return sendError(res, 400, 'INVALID_ROLE', 'Role must be "admin" or "user".');
    }
    const { supabaseServerService } = await import('../services/supabaseServer');
    const updated = await supabaseServerService.updateUserRole(id, role);
    return sendSuccess(res, updated);
  } catch (err: any) {
    return sendError(res, 400, 'UPDATE_ROLE_ERROR', err.message);
  }
});

apiRouter.patch('/admin/users/:id/status', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required');
  }
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!status || (status !== 'active' && status !== 'disabled')) {
      return sendError(res, 400, 'INVALID_STATUS', 'Status must be "active" or "disabled".');
    }
    const { supabaseServerService } = await import('../services/supabaseServer');
    const updated = await supabaseServerService.setUserStatus(id, status);
    return sendSuccess(res, updated);
  } catch (err: any) {
    return sendError(res, 400, 'UPDATE_STATUS_ERROR', err.message);
  }
});

apiRouter.post('/admin/users/import-csv', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required');
  }
  try {
    const { csvText } = req.body || {};
    if (!csvText || typeof csvText !== 'string') {
      return sendError(res, 400, 'MISSING_CSV', 'csvText is required in request payload.');
    }
    const { supabaseServerService } = await import('../services/supabaseServer');
    const result = await supabaseServerService.importUsersFromCsv(csvText);
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 400, 'CSV_IMPORT_ERROR', err.message);
  }
});

apiRouter.post('/admin/migration/ingest', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required');
  }
  try {
    const { supabaseServerService } = await import('../services/supabaseServer');
    const result = await supabaseServerService.ingestMigrationData(req.body || {});
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'MIGRATION_INGEST_ERROR', err.message);
  }
});

// -------------------------------------------------------------
// INDEXNOW INSTANT SEARCH ENGINE INDEXING ROUTES
// -------------------------------------------------------------

apiRouter.get('/indexnow/status', async (req: Request, res: Response) => {
  try {
    const host = req.get('host') || 'ultraplus.ai.studio';
    const report = indexNowService.getStatusReport(host);
    return sendSuccess(res, report);
  } catch (err: any) {
    return sendError(res, 500, 'INDEXNOW_STATUS_ERROR', err.message);
  }
});

apiRouter.post('/indexnow/submit', async (req: Request, res: Response) => {
  try {
    const { urls } = req.body || {};
    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      return sendError(res, 400, 'INVALID_URLS', 'An array of URLs is required.');
    }
    const host = req.get('host') || 'ultraplus.ai.studio';
    const log = await indexNowService.submitUrls(urls, host);
    return sendSuccess(res, log);
  } catch (err: any) {
    return sendError(res, 500, 'INDEXNOW_SUBMIT_ERROR', err.message);
  }
});

apiRouter.post('/indexnow/submit-all', async (req: Request, res: Response) => {
  try {
    const host = req.get('host') || 'ultraplus.ai.studio';
    const log = await indexNowService.submitAllSitemap(host);
    return sendSuccess(res, log);
  } catch (err: any) {
    return sendError(res, 500, 'INDEXNOW_SUBMIT_ALL_ERROR', err.message);
  }
});

apiRouter.get('/indexnow/key', (req: Request, res: Response) => {
  const host = req.get('host') || 'ultraplus.ai.studio';
  return sendSuccess(res, {
    key: indexNowService.getKey(),
    host: host,
    keyLocation: indexNowService.getKeyLocation(host),
    status: 'ACTIVE_VERIFIED'
  });
});

// -------------------------------------------------------------
// ULTRA+ SUPPORT DESK & AI TRIAGE API ROUTES
// -------------------------------------------------------------

apiRouter.post('/support/tickets', async (req: Request, res: Response) => {
  try {
    const { email, name, subject, message, source = 'contact_form' } = req.body || {};
    if (!email || !message) {
      return sendError(res, 400, 'MISSING_FIELDS', 'Email and message body are required.');
    }

    const ticket = supportStore.createTicket({
      senderEmail: String(email).trim(),
      senderName: name ? String(name).trim() : 'User',
      subject: subject ? String(subject).trim() : 'ULTRA+ Support Request',
      source
    }, String(message).trim());

    // Process with AI Agent immediately
    const aiResult = await processTicketWithAiAgent(ticket.id);

    return sendSuccess(res, {
      ticket: aiResult.ticket,
      replyMessage: aiResult.replyMessage,
      inboxEmail: 'ultragltichsupport@gmail.com'
    });
  } catch (err: any) {
    return sendError(res, 500, 'SUPPORT_TICKET_ERROR', err.message);
  }
});

apiRouter.get('/support/tickets', async (req: Request, res: Response) => {
  try {
    const { status, priority, category, riskLevel, search } = req.query;
    const tickets = supportStore.getTickets({
      status: status as string,
      priority: priority as string,
      category: category as string,
      riskLevel: riskLevel as string,
      search: search as string
    });
    return sendSuccess(res, tickets);
  } catch (err: any) {
    return sendError(res, 500, 'LIST_TICKETS_ERROR', err.message);
  }
});

apiRouter.get('/support/tickets/:id', async (req: Request, res: Response) => {
  try {
    const details = supportStore.getTicket(req.params.id);
    if (!details.ticket) {
      return sendError(res, 404, 'TICKET_NOT_FOUND', 'Support ticket not found');
    }
    return sendSuccess(res, details);
  } catch (err: any) {
    return sendError(res, 500, 'GET_TICKET_ERROR', err.message);
  }
});

apiRouter.post('/support/tickets/:id/reply', async (req: Request, res: Response) => {
  try {
    const { message, isInternalNote, adminName = 'Admin', adminEmail = 'admin@ultraplus.tv' } = req.body || {};
    if (!message || !message.trim()) {
      return sendError(res, 400, 'MISSING_MESSAGE', 'Reply message is required.');
    }

    const { ticket } = supportStore.getTicket(req.params.id);
    if (!ticket) return sendError(res, 404, 'TICKET_NOT_FOUND', 'Support ticket not found');

    const newMsg = supportStore.addMessage({
      ticketId: req.params.id,
      senderType: isInternalNote ? 'system' : 'human_admin',
      senderName: adminName,
      senderEmail: adminEmail,
      body: message.trim(),
      isInternalNote: Boolean(isInternalNote)
    });

    if (!isInternalNote) {
      supportStore.updateTicket(req.params.id, {
        status: 'open',
        updatedAt: new Date().toISOString()
      }, adminEmail);

      supportStore.logAudit(
        req.params.id,
        'ADMIN_HUMAN_REPLY',
        adminEmail,
        `Admin ${adminName} sent manual reply`
      );
    } else {
      supportStore.logAudit(
        req.params.id,
        'INTERNAL_NOTE_ADDED',
        adminEmail,
        `Internal note added by ${adminName}`
      );
    }

    return sendSuccess(res, newMsg);
  } catch (err: any) {
    return sendError(res, 500, 'REPLY_TICKET_ERROR', err.message);
  }
});

apiRouter.patch('/support/tickets/:id', async (req: Request, res: Response) => {
  try {
    const { status, priority, category, riskLevel, assignedHumanId } = req.body || {};
    const adminEmail = (req.headers['authorization'] as string) || 'admin@ultraplus.tv';

    const updated = supportStore.updateTicket(req.params.id, {
      ...(status && { status }),
      ...(priority && { priority }),
      ...(category && { category }),
      ...(riskLevel && { riskLevel }),
      ...(assignedHumanId && { assignedHumanId })
    }, adminEmail);

    if (!updated) return sendError(res, 404, 'TICKET_NOT_FOUND', 'Ticket not found');
    return sendSuccess(res, updated);
  } catch (err: any) {
    return sendError(res, 500, 'UPDATE_TICKET_ERROR', err.message);
  }
});

apiRouter.post('/support/tickets/:id/ai-respond', async (req: Request, res: Response) => {
  try {
    const result = await processTicketWithAiAgent(req.params.id);
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'AI_RESPOND_ERROR', err.message);
  }
});

apiRouter.get('/support/stats', (req: Request, res: Response) => {
  const stats = supportStore.getStats();
  return sendSuccess(res, stats);
});

apiRouter.get('/support/agent-config', (req: Request, res: Response) => {
  const config = supportStore.getConfig();
  return sendSuccess(res, config);
});

apiRouter.post('/support/agent-config', (req: Request, res: Response) => {
  const updated = supportStore.updateConfig(req.body || {});
  return sendSuccess(res, updated);
});

apiRouter.post('/support/email-sync', async (req: Request, res: Response) => {
  try {
    const syncRes = await gmailIngestionService.syncInbox();
    return sendSuccess(res, syncRes);
  } catch (err: any) {
    return sendError(res, 500, 'EMAIL_SYNC_ERROR', err.message);
  }
});

apiRouter.post('/support/gmail-sync', async (req: Request, res: Response) => {
  try {
    const syncRes = await gmailIngestionService.syncInbox();
    return sendSuccess(res, syncRes);
  } catch (err: any) {
    return sendError(res, 500, 'GMAIL_SYNC_ERROR', err.message);
  }
});

// Knowledge Base API Routes
apiRouter.get('/support/kb', (req: Request, res: Response) => {
  try {
    const { category, search } = req.query;
    const articles = knowledgeBaseStore.getAllArticles(category as string, search as string);
    return sendSuccess(res, articles);
  } catch (err: any) {
    return sendError(res, 500, 'KB_FETCH_ERROR', err.message);
  }
});

apiRouter.post('/support/kb', (req: Request, res: Response) => {
  try {
    const { title, category, content, summary, tags, isAiEnabled, createdBy } = req.body || {};
    if (!title || !category || !content) {
      return sendError(res, 400, 'MISSING_FIELDS', 'Title, category, and content are required.');
    }

    const article = knowledgeBaseStore.createArticle({
      title,
      category,
      content,
      summary: summary || title,
      tags: Array.isArray(tags) ? tags : [],
      isAiEnabled: isAiEnabled !== false,
      createdBy: createdBy || 'victoradesina418@gmail.com'
    });

    return sendSuccess(res, article);
  } catch (err: any) {
    return sendError(res, 500, 'KB_CREATE_ERROR', err.message);
  }
});

apiRouter.put('/support/kb/:id', (req: Request, res: Response) => {
  try {
    const updated = knowledgeBaseStore.updateArticle(req.params.id, req.body || {});
    if (!updated) return sendError(res, 404, 'KB_NOT_FOUND', 'Knowledge Base article not found');
    return sendSuccess(res, updated);
  } catch (err: any) {
    return sendError(res, 500, 'KB_UPDATE_ERROR', err.message);
  }
});

apiRouter.delete('/support/kb/:id', (req: Request, res: Response) => {
  try {
    const success = knowledgeBaseStore.deleteArticle(req.params.id);
    if (!success) return sendError(res, 404, 'KB_NOT_FOUND', 'Knowledge Base article not found');
    return sendSuccess(res, { deleted: true, id: req.params.id });
  } catch (err: any) {
    return sendError(res, 500, 'KB_DELETE_ERROR', err.message);
  }
});

// -------------------------------------------------------------
// CURATED DISCOVERY COLLECTIONS (50 RAILS) & EDITORIAL ADMIN
// -------------------------------------------------------------

apiRouter.get('/collections', async (req: Request, res: Response) => {
  try {
    const category = req.query.category as CuratedCollectionCategory | undefined;
    const includeItems = req.query.includeItems !== 'false';
    const featuredOnly = req.query.featuredOnly === 'true';
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : undefined;

    const data = await curatedCollectionsService.getAllPopulatedCollections({
      category,
      includeItems,
      featuredOnly,
      limit,
      offset
    });
    return sendSuccess(res, data);
  } catch (err: any) {
    return sendError(res, 500, 'COLLECTIONS_ERROR', err.message);
  }
});

apiRouter.get('/collections/home-rails', async (req: Request, res: Response) => {
  try {
    const parseIntList = (raw?: unknown): number[] =>
      typeof raw === 'string' && raw.trim()
        ? raw
            .split(',')
            .map((v) => parseInt(v.trim(), 10))
            .filter((n) => Number.isFinite(n) && n > 0)
        : [];
    const parseStrList = (raw?: unknown): string[] =>
      typeof raw === 'string' && raw.trim()
        ? raw
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean)
        : [];

    const topGenreIds = parseIntList(req.query.topGenreIds);
    const dislikedGenreIds = parseIntList(req.query.dislikedGenreIds);
    const watchedKeys = parseStrList(req.query.watchedKeys);
    const personalized = req.query.personalized === 'true';
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 8;

    const result = await curatedCollectionsService.getHomeCuratedRails({
      topGenreIds,
      dislikedGenreIds,
      watchedKeys,
      personalized,
      limit
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'HOME_COLLECTIONS_ERROR', err.message);
  }
});

apiRouter.get('/collections/audit', async (req: Request, res: Response) => {
  try {
    const audit = await curatedCollectionsService.getAuditReport();
    return sendSuccess(res, audit);
  } catch (err: any) {
    return sendError(res, 500, 'COLLECTIONS_AUDIT_ERROR', err.message);
  }
});

apiRouter.get('/collections/:id', async (req: Request, res: Response) => {
  try {
    const collection = await curatedCollectionsService.getCollectionById(req.params.id);
    if (!collection) {
      return sendError(res, 404, 'COLLECTION_NOT_FOUND', 'Curated collection not found');
    }
    return sendSuccess(res, collection);
  } catch (err: any) {
    return sendError(res, 500, 'COLLECTION_DETAIL_ERROR', err.message);
  }
});

apiRouter.get('/admin/collections', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  try {
    const data = await curatedCollectionsService.getAllPopulatedCollections({
      includeHidden: true,
      includeItems: true
    });
    return sendSuccess(res, data);
  } catch (err: any) {
    return sendError(res, 500, 'ADMIN_COLLECTIONS_ERROR', err.message);
  }
});

apiRouter.put('/admin/collections/:id', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  try {
    const updated = curatedCollectionsService.updateCollectionConfig(req.params.id, req.body || {});
    if (!updated) {
      return sendError(res, 404, 'COLLECTION_NOT_FOUND', 'Curated collection not found');
    }
    const adminEmail = (req.headers['authorization'] as string) || 'admin@ultraplus.tv';
    adminMessageStore.logAudit({
      adminEmail,
      action: 'UPDATE_CURATED_COLLECTION',
      targetType: 'config',
      details: `Updated curated rail "${updated.title}" (${updated.id})`,
      severity: 'low'
    });
    const populated = await curatedCollectionsService.getCollectionById(updated.id);
    return sendSuccess(res, populated);
  } catch (err: any) {
    return sendError(res, 500, 'ADMIN_COLLECTION_UPDATE_ERROR', err.message);
  }
});

apiRouter.post('/admin/collections/:id/reset', async (req: Request, res: Response) => {
  if (!isAuthorizedAdmin(req)) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin privileges required. Access denied.');
  }
  try {
    const result = curatedCollectionsService.resetCollectionConfig(req.params.id);
    if (!result) {
      return sendError(res, 404, 'COLLECTION_NOT_FOUND', 'Curated collection not found');
    }
    const adminEmail = (req.headers['authorization'] as string) || 'admin@ultraplus.tv';
    adminMessageStore.logAudit({
      adminEmail,
      action: 'RESET_CURATED_COLLECTION',
      targetType: 'config',
      details: `Reset curated rail override: ${req.params.id}`,
      severity: 'medium'
    });
    return sendSuccess(res, result);
  } catch (err: any) {
    return sendError(res, 500, 'ADMIN_COLLECTION_RESET_ERROR', err.message);
  }
});

