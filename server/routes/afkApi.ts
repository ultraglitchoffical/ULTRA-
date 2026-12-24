// ULTRA+ AFK Mode & Community Screensavers API Router

import express, { Request, Response } from 'express';
import {
  CommunityAuthenticatedRequest,
  optionalCommunityUser,
  requireCommunityAdmin,
  requireCommunityUser
} from '../middleware/authTokenVerifier';
import {
  communityScreensaverStore,
  VALID_STYLES
} from '../services/communityScreensaverStore';
import {
  MAX_COMMUNITY_IMAGE_BYTES,
  MAX_COMMUNITY_VIDEO_BYTES,
  sanitizePlainText,
  sanitizeTagList,
  validateCommunityMediaUrl,
  validateMediaDimensions
} from '../../src/utils/afkValidation';
import type { AfkOriginalStyle, CommunityModerationStatus } from '../../src/types/afk';

export const afkApiRouter = express.Router();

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

// Public gallery — returns ONLY approved screensavers
afkApiRouter.get('/community', optionalCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const tag = typeof req.query.tag === 'string' ? sanitizePlainText(req.query.tag, 24) : undefined;
  const search = typeof req.query.search === 'string' ? sanitizePlainText(req.query.search, 80) : undefined;
  const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
  const sort = (['popular', 'recent', 'rating', 'featured'].includes(sortRaw)
    ? sortRaw
    : 'popular') as 'popular' | 'recent' | 'rating' | 'featured';

  const items = communityScreensaverStore.listApproved({
    category,
    tag,
    search,
    sort,
    viewerUserId: req.communityUser?.uid
  });
  return sendOk(res, { items, total: items.length });
});

// Authenticated user's own submissions (pending/approved/rejected)
afkApiRouter.get('/community/mine', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const items = communityScreensaverStore.listByCreator(req.communityUser!.uid);
  return sendOk(res, { items });
});

// Submit a new community screensaver (always enters 'pending' moderation)
afkApiRouter.post('/community', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const title = sanitizePlainText(req.body?.title, 80);
  const description = sanitizePlainText(req.body?.description, 400);
  const categoryRaw = typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : '';
  const mediaType = req.body?.mediaType === 'video' ? 'video' : req.body?.mediaType === 'image' ? 'image' : null;
  const rawUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : '';
  const rawThumb = typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl.trim() : '';

  if (title.length < 2) {
    return sendFail(res, 400, 'INVALID_TITLE', 'Please enter a title (at least 2 characters).');
  }
  if (!VALID_STYLES.includes(categoryRaw as AfkOriginalStyle)) {
    return sendFail(res, 400, 'INVALID_CATEGORY', 'Please select a valid screensaver category.');
  }
  if (!mediaType) {
    return sendFail(res, 400, 'INVALID_MEDIA_TYPE', 'Media type must be image or video.');
  }

  const urlCheck = validateCommunityMediaUrl(rawUrl, mediaType);
  if (!urlCheck.valid || !urlCheck.sanitizedUrl) {
    return sendFail(res, 400, 'INVALID_MEDIA_URL', urlCheck.error || 'Invalid media URL.');
  }

  let thumbnailUrl: string | undefined;
  if (rawThumb) {
    const thumbCheck = validateCommunityMediaUrl(rawThumb, 'image');
    if (!thumbCheck.valid || !thumbCheck.sanitizedUrl) {
      return sendFail(res, 400, 'INVALID_THUMBNAIL_URL', thumbCheck.error || 'Invalid thumbnail URL.');
    }
    thumbnailUrl = thumbCheck.sanitizedUrl;
  }

  let width: number | undefined;
  let height: number | undefined;
  if (req.body?.width !== undefined && req.body?.height !== undefined) {
    const w = Number(req.body.width);
    const h = Number(req.body.height);
    const dimCheck = validateMediaDimensions(w, h);
    if (!dimCheck.valid) {
      return sendFail(res, 400, 'INVALID_DIMENSIONS', dimCheck.error || 'Invalid dimensions.');
    }
    width = Math.round(w);
    height = Math.round(h);
  }

  let sizeBytes: number | undefined;
  if (req.body?.sizeBytes !== undefined) {
    const s = Number(req.body.sizeBytes);
    const maxBytes = mediaType === 'video' ? MAX_COMMUNITY_VIDEO_BYTES : MAX_COMMUNITY_IMAGE_BYTES;
    if (!Number.isFinite(s) || s <= 0 || s > maxBytes) {
      return sendFail(
        res,
        400,
        'FILE_TOO_LARGE',
        `File exceeds maximum size (${Math.round(maxBytes / (1024 * 1024))} MB).`
      );
    }
    sizeBytes = Math.round(s);
  }

  const tags = sanitizeTagList(req.body?.tags, 6);
  const user = req.communityUser!;
  const created = communityScreensaverStore.submit({
    title,
    description,
    category: categoryRaw as AfkOriginalStyle,
    tags,
    mediaType,
    mediaUrl: urlCheck.sanitizedUrl,
    thumbnailUrl,
    width,
    height,
    sizeBytes,
    creatorId: user.uid,
    creatorName: sanitizePlainText(user.displayName || 'ULTRA+ Member', 80) || 'ULTRA+ Member'
  });

  return sendOk(res, { item: created, message: 'Submitted for moderator review.' }, 201);
});

// Rate an approved community screensaver (1-5)
afkApiRouter.post('/community/:id/rate', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const id = sanitizePlainText(req.params.id, 64);
  const rating = Math.round(Number(req.body?.rating));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return sendFail(res, 400, 'INVALID_RATING', 'Rating must be an integer between 1 and 5.');
  }
  const updated = communityScreensaverStore.rate(id, req.communityUser!.uid, rating);
  if (!updated) {
    return sendFail(res, 404, 'NOT_FOUND', 'Approved screensaver not found.');
  }
  return sendOk(res, { item: updated });
});

// Report inappropriate community content
afkApiRouter.post('/community/:id/report', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const id = sanitizePlainText(req.params.id, 64);
  const reason = sanitizePlainText(req.body?.reason, 80);
  const details = sanitizePlainText(req.body?.details, 500);
  if (reason.length < 2) {
    return sendFail(res, 400, 'INVALID_REASON', 'Please provide a reason for reporting.');
  }
  const report = communityScreensaverStore.report(id, req.communityUser!.uid, reason, details);
  if (!report) {
    return sendFail(res, 404, 'NOT_FOUND', 'Screensaver not found.');
  }
  return sendOk(res, { report }, 201);
});

// Increment usage count
afkApiRouter.post('/community/:id/use', optionalCommunityUser, (req: Request, res: Response) => {
  const id = sanitizePlainText(req.params.id, 64);
  const ok = communityScreensaverStore.incrementUsage(id);
  if (!ok) return sendFail(res, 404, 'NOT_FOUND', 'Approved screensaver not found.');
  return sendOk(res, { updated: true });
});

// Delete own submission or moderate-delete as admin
afkApiRouter.delete('/community/:id', requireCommunityUser, (req: CommunityAuthenticatedRequest, res: Response) => {
  const id = sanitizePlainText(req.params.id, 64);
  const user = req.communityUser!;
  const outcome = communityScreensaverStore.delete(id, user.uid, user.role === 'admin');
  if (outcome === 'not_found') return sendFail(res, 404, 'NOT_FOUND', 'Screensaver not found.');
  if (outcome === 'forbidden') return sendFail(res, 403, 'FORBIDDEN', 'You can only delete your own submissions.');
  return sendOk(res, { deleted: true });
});

// Moderator-only queue & review actions
afkApiRouter.get(
  '/moderation/queue',
  requireCommunityUser,
  requireCommunityAdmin,
  (_req: CommunityAuthenticatedRequest, res: Response) => {
    return sendOk(res, communityScreensaverStore.getModerationQueue());
  }
);

afkApiRouter.patch(
  '/moderation/:id',
  requireCommunityUser,
  requireCommunityAdmin,
  (req: CommunityAuthenticatedRequest, res: Response) => {
    const id = sanitizePlainText(req.params.id, 64);
    const validStatuses: CommunityModerationStatus[] = [
      'pending',
      'approved',
      'rejected',
      'flagged',
      'removed'
    ];
    const status = typeof req.body?.status === 'string' && validStatuses.includes(req.body.status as CommunityModerationStatus)
      ? (req.body.status as CommunityModerationStatus)
      : undefined;
    const isFeatured = typeof req.body?.isFeatured === 'boolean' ? req.body.isFeatured : undefined;
    const notes = typeof req.body?.notes === 'string' ? sanitizePlainText(req.body.notes, 300) : undefined;

    const updated = communityScreensaverStore.moderate(id, { status, isFeatured, notes });
    if (!updated) return sendFail(res, 404, 'NOT_FOUND', 'Screensaver not found.');
    return sendOk(res, { item: updated });
  }
);
