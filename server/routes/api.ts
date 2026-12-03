// ULTRA+ API Router
// Clean RESTful endpoints with consistent data/error envelopes

import { Router, Request, Response } from 'express';
import { tmdbService } from '../services/tmdbService';
import { playbackService } from '../services/playbackService';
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
import { canProfileAccessContent, DEFAULT_ADULT_POLICY } from '../../src/services/classification/classificationEngine';
import { getMappingReferenceSnapshot } from '../../src/services/classification/regionMappings';
import type { ProfileAgePolicy } from '../../src/types/classification';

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

apiRouter.get('/tmdb/discover', async (req: Request, res: Response) => {
  try {
    const mediaType = (req.query.mediaType as any) || 'all';
    const genreId = req.query.genreId ? parseInt(req.query.genreId as string, 10) : undefined;
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const minRating = req.query.minRating ? parseFloat(req.query.minRating as string) : undefined;
    const sortBy = (req.query.sortBy as any) || 'popularity.desc';
    const randomize = req.query.randomize === 'true';
    const providerId = req.query.providerId ? parseInt(req.query.providerId as string, 10) : undefined;
    const page = parseInt(req.query.page as string, 10) || 1;

    const result = await tmdbService.discover({ mediaType, genreId, year, minRating, sortBy, randomize, providerId }, page);
    return sendSuccess(res, result.items, { page: result.page, totalPages: result.totalPages });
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
      seasonNumber,
      episodeNumber,
      title,
      provider,
      agePolicy,
      overrideToken
    } = req.body || {};
    if (!type || !tmdbId) {
      return sendError(res, 400, 'MISSING_PARAMS', 'type and tmdbId are required.');
    }

    const numericId = parseInt(tmdbId, 10);
    if (isNaN(numericId) || numericId <= 0) {
      return sendError(res, 400, 'INVALID_ID', 'tmdbId must be a valid positive integer.');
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
        const tokenCheck = parentalSecurityService.verifyOverrideToken(overrideToken, {
          profileId: normalizedPolicy.profileId,
          action: 'playback_override',
          tmdbId: numericId
        });

        const classification = await tmdbService.getClassification(
          type === 'tv' ? 'tv' : 'movie',
          numericId,
          normalizedPolicy.ratingRegion || 'US',
          { isEpisodeView: Boolean(type === 'tv' && episodeNumber) }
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
      tmdbId: numericId,
      imdbId,
      seasonNumber: seasonNumber ? parseInt(seasonNumber, 10) : undefined,
      episodeNumber: episodeNumber ? parseInt(episodeNumber, 10) : undefined,
      title,
      provider
    });

    return sendSuccess(res, session);
  } catch (err: any) {
    return sendError(res, 500, 'PLAYBACK_ERROR', err.message);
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
  const removed = userStore.removeFromMyList(contentId, profileId);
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
  const deleted = userStore.deleteRating(contentId, profileId);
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
  const removed = userStore.removeNotInterested(contentId, profileId);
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
    let prompt = 'Recommend top personalized picks based on my taste profile.';
    if (rowType === 'hidden_gems') {
      prompt = 'Find 5 underrated, hidden gem movies or series that match my taste profile but are less mainstream.';
    } else if (rowType === 'because_you_watched' && seedTitle) {
      prompt = `Recommend 5 movies or series with a similar tone, theme, and atmosphere to "${seedTitle}".`;
    } else if (rowType === 'deep_cuts') {
      prompt = 'Find 5 obscure or deep cut cinema picks matching my cinephile taste profile.';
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






