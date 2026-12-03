import express, { Response } from 'express';
import {
  LabAuthenticatedRequest,
  requireLabAdmin,
  revokeAdminSession
} from '../middleware/labAuth';
import {
  labVerificationStore,
  VerificationQueryOptions
} from '../services/labVerificationStore';
import { tmdbService } from '../services/tmdbService';
import { LabProviderId, VerificationStatus } from '../../src/lab/types';

export const labApiRouter = express.Router();

// Every single route under /api/lab requires verified server-side admin authentication
labApiRouter.use(requireLabAdmin);

function sendLabSuccess<T>(res: Response, data: T, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
    timestamp: new Date().toISOString()
  });
}

function sendLabError(res: Response, statusCode: number, code: string, message: string) {
  return res.status(statusCode).json({
    success: false,
    error: { code, message },
    timestamp: new Date().toISOString()
  });
}

// -------------------------------------------------------------
// ADMIN SESSION & AUTH VERIFICATION
// -------------------------------------------------------------

labApiRouter.get('/auth/session', (req: LabAuthenticatedRequest, res: Response) => {
  const admin = req.labAdmin!;
  return sendLabSuccess(res, {
    authorized: true,
    admin: {
      uid: admin.uid,
      email: admin.email,
      displayName: admin.displayName,
      photoURL: admin.photoURL,
      authProvider: admin.authProvider,
      role: admin.role
    }
  });
});

labApiRouter.post('/auth/login-audit', (req: LabAuthenticatedRequest, res: Response) => {
  const admin = req.labAdmin!;
  labVerificationStore.appendAuditLog({
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: 'LOGIN',
    details: `Administrator ${admin.email} verified session for ULTRA+ 4K Discovery Lab.`
  });
  return sendLabSuccess(res, { recorded: true });
});

labApiRouter.post('/auth/logout', (req: LabAuthenticatedRequest, res: Response) => {
  const admin = req.labAdmin!;
  labVerificationStore.appendAuditLog({
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: 'LOGOUT',
    details: `Administrator ${admin.email} signed out and invalidated session tokens.`
  });
  revokeAdminSession(admin.uid);
  return sendLabSuccess(res, { loggedOut: true });
});

// -------------------------------------------------------------
// TMDB MOVIE DISCOVERY PROXY (STRICTLY ADMIN-GATED, MOVIES ONLY)
// -------------------------------------------------------------

labApiRouter.get('/tmdb/genres', async (_req: LabAuthenticatedRequest, res: Response) => {
  try {
    const genres = await tmdbService.getMovieGenres();
    return sendLabSuccess(res, {
      genres,
      tmdbConfigured: tmdbService.isConfigured()
    });
  } catch (err: any) {
    return sendLabError(res, 500, 'TMDB_GENRES_ERROR', err?.message || 'Failed fetching movie genres.');
  }
});

labApiRouter.get('/tmdb/movies', async (req: LabAuthenticatedRequest, res: Response) => {
  try {
    const feed = String(req.query.feed || 'trending').toLowerCase();
    const query = String(req.query.query || '').trim();
    const genreId = req.query.genreId ? Number(req.query.genreId) : undefined;
    const page = Math.max(1, Math.min(500, Number(req.query.page) || 1));

    let result: { items: any[]; page: number; totalPages: number };

    if (query) {
      result = await tmdbService.searchMovies(query, page);
    } else if (genreId && Number.isInteger(genreId) && genreId > 0) {
      const sortByMap: Record<string, string> = {
        popular: 'popularity.desc',
        top_rated: 'vote_average.desc',
        upcoming: 'primary_release_date.desc',
        now_playing: 'primary_release_date.desc',
        trending: 'popularity.desc'
      };
      result = await tmdbService.discover(
        {
          mediaType: 'movie',
          genreId,
          sortBy: sortByMap[feed] || 'popularity.desc'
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

    const movies = result.items.filter((item) => item.type === 'movie');
    labVerificationStore.registerDiscoveredMovies(movies.map((m) => m.tmdbId || m.id));

    return sendLabSuccess(res, {
      items: movies,
      page: result.page,
      totalPages: result.totalPages,
      tmdbConfigured: tmdbService.isConfigured()
    });
  } catch (err: any) {
    return sendLabError(res, 500, 'TMDB_DISCOVERY_ERROR', err?.message || 'Failed discovering TMDB movies.');
  }
});

// -------------------------------------------------------------
// VERIFICATION RECORDS, ANALYTICS & CLOUD SYNC
// -------------------------------------------------------------

labApiRouter.get('/verifications', (req: LabAuthenticatedRequest, res: Response) => {
  const options: VerificationQueryOptions = {
    search: req.query.search ? String(req.query.search) : undefined,
    status: (req.query.status as VerificationStatus | 'all') || 'all',
    provider: (req.query.provider as LabProviderId | 'all') || 'all',
    resolution: req.query.resolution ? String(req.query.resolution) : undefined,
    sortBy: (req.query.sortBy as VerificationQueryOptions['sortBy']) || 'updatedAt',
    sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
    page: Number(req.query.page) || 1,
    pageSize: Number(req.query.pageSize) || 24
  };

  const paginated = labVerificationStore.queryRecords(options);
  const analytics = labVerificationStore.getAnalytics();

  return sendLabSuccess(res, {
    ...paginated,
    allRecords: labVerificationStore.getAllRecords(),
    analytics
  });
});

labApiRouter.put('/verifications/:provider/:tmdbId', (req: LabAuthenticatedRequest, res: Response) => {
  const admin = req.labAdmin!;
  const provider = String(req.params.provider || '').toLowerCase() as LabProviderId;
  const tmdbId = Number(req.params.tmdbId);

  try {
    const result = labVerificationStore.upsertRecord(
      {
        tmdbId,
        provider,
        title: req.body?.title,
        releaseYear: req.body?.releaseYear,
        posterPath: req.body?.posterPath,
        rating: req.body?.rating,
        genres: req.body?.genres,
        serverUsed: req.body?.serverUsed,
        observedResolution: req.body?.observedResolution,
        status: req.body?.status,
        notes: req.body?.notes,
        testedAt: req.body?.testedAt
      },
      { uid: admin.uid, email: admin.email }
    );

    return sendLabSuccess(
      res,
      {
        record: result.record,
        created: result.created,
        analytics: labVerificationStore.getAnalytics()
      },
      result.created ? 201 : 200
    );
  } catch (err: any) {
    return sendLabError(res, 400, err?.message || 'VALIDATION_ERROR', 'Invalid verification record payload.');
  }
});

labApiRouter.post('/verifications/sync', (req: LabAuthenticatedRequest, res: Response) => {
  const admin = req.labAdmin!;
  const incoming = Array.isArray(req.body?.records) ? req.body.records : [];
  const { mergedCount } = labVerificationStore.syncExternalRecords(incoming, {
    uid: admin.uid,
    email: admin.email
  });

  return sendLabSuccess(res, {
    mergedCount,
    allRecords: labVerificationStore.getAllRecords(),
    analytics: labVerificationStore.getAnalytics()
  });
});

labApiRouter.delete('/verifications/:provider/:tmdbId', (req: LabAuthenticatedRequest, res: Response) => {
  const admin = req.labAdmin!;
  const provider = String(req.params.provider || '').toLowerCase() as LabProviderId;
  const tmdbId = Number(req.params.tmdbId);

  if (provider !== 'cinezo' && provider !== 'cinesrc') {
    return sendLabError(res, 400, 'INVALID_PROVIDER', 'Provider must be cinezo or cinesrc.');
  }
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return sendLabError(res, 400, 'INVALID_TMDB_ID', 'Valid TMDB ID is required.');
  }

  const deleted = labVerificationStore.deleteRecord(provider, tmdbId, {
    uid: admin.uid,
    email: admin.email
  });

  if (!deleted) {
    return sendLabError(res, 404, 'RECORD_NOT_FOUND', 'Verification record not found.');
  }

  return sendLabSuccess(res, {
    deletedId: deleted.id,
    analytics: labVerificationStore.getAnalytics()
  });
});

// -------------------------------------------------------------
// ANALYTICS, AUDIT LOGS & EXPORTS
// -------------------------------------------------------------

labApiRouter.get('/analytics', (_req: LabAuthenticatedRequest, res: Response) => {
  return sendLabSuccess(res, labVerificationStore.getAnalytics());
});

labApiRouter.get('/audit-logs', (req: LabAuthenticatedRequest, res: Response) => {
  const limit = Number(req.query.limit) || 100;
  return sendLabSuccess(res, {
    logs: labVerificationStore.getAuditLogs(limit)
  });
});

labApiRouter.get('/export', (req: LabAuthenticatedRequest, res: Response) => {
  const admin = req.labAdmin!;
  const format = String(req.query.format || 'json').toLowerCase() === 'csv' ? 'csv' : 'json';
  const filters: VerificationQueryOptions = {
    search: req.query.search ? String(req.query.search) : undefined,
    status: (req.query.status as VerificationStatus | 'all') || 'all',
    provider: (req.query.provider as LabProviderId | 'all') || 'all',
    resolution: req.query.resolution ? String(req.query.resolution) : undefined,
    sortBy: (req.query.sortBy as VerificationQueryOptions['sortBy']) || 'updatedAt',
    sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc'
  };

  const exported = labVerificationStore.exportRecords(format, filters, {
    uid: admin.uid,
    email: admin.email
  });

  res.setHeader('Content-Type', exported.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(exported.content);
});
