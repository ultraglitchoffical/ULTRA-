// ULTRA+ Social Platform — Express API Router (/api/social/*)
// Reuses verified Supabase/Firebase token middleware from authTokenVerifier.ts.
// Persists strictly via SupabaseSocialRepository (zero fake/mock fallback data).

import express, { NextFunction, Request, Response } from 'express';
import {
  CommunityAuthenticatedRequest,
  optionalCommunityUser,
  requireCommunityUser
} from '../middleware/authTokenVerifier';
import { SocialError, SupabaseSocialRepository } from '../services/socialDb';
import { hashClientIp, socialRateLimiter } from '../services/socialRateLimiter';
import { SocialActor, SocialService } from '../services/socialService';

export const socialApiRouter = express.Router();

const productionSocialRepo = new SupabaseSocialRepository();
const socialService = new SocialService(productionSocialRepo);

function toActor(req: CommunityAuthenticatedRequest): SocialActor | null {
  const u = req.communityUser;
  if (!u) return null;
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    photoURL: u.photoURL,
    isPlatformAdmin: u.role === 'admin'
  };
}

function sendOk<T>(res: Response, data: T, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
    timestamp: new Date().toISOString()
  });
}

function handleError(res: Response, err: unknown) {
  if (err instanceof SocialError) {
    return res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message },
      timestamp: new Date().toISOString()
    });
  }
  const msg = err instanceof Error ? err.message : 'Unexpected Social server error.';
  console.error('[ULTRA+ Social API Error]', msg);
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred while processing your Social request.' },
    timestamp: new Date().toISOString()
  });
}

function rateLimit(action: string) {
  return (req: CommunityAuthenticatedRequest, res: Response, next: NextFunction) => {
    const ipHash = hashClientIp(req.ip || req.headers['x-forwarded-for']?.toString());
    const actorKey = req.communityUser?.uid || ipHash;
    const result = socialRateLimiter.check(action, actorKey);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      return res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMITED', message: `Too many requests. Please try again in ${result.retryAfterSec}s.` },
        timestamp: new Date().toISOString()
      });
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// HEALTH & RELEASE STATUS
// ---------------------------------------------------------------------------

socialApiRouter.get('/health', async (_req: Request, res: Response) => {
  try {
    return sendOk(res, await socialService.getHealth());
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/status', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.getStatus(toActor(req)));
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// COMMUNITY LIKE / NOT LIKE FEEDBACK
// ---------------------------------------------------------------------------

socialApiRouter.get('/feedback', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.getFeedbackSummary(toActor(req)));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/feedback', requireCommunityUser, rateLimit('feedback_vote'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const actor = toActor(req)!;
    const summary = await socialService.submitFeedbackVote(actor, req.body?.vote, req.body?.comment);
    return sendOk(res, summary);
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// SOCIAL IDENTITY & PROFILES
// ---------------------------------------------------------------------------

socialApiRouter.get('/me', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const actor = toActor(req)!;
    const [status, profile] = await Promise.all([
      socialService.getStatus(actor),
      socialService.getMyProfile(actor)
    ]);
    return sendOk(res, { status, profile });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.put('/me', requireCommunityUser, rateLimit('profile_write'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.upsertMyProfile(toActor(req)!, req.body || {}));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/profiles/:handle', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.getPublicProfileByHandle(toActor(req), req.params.handle));
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// PRIVATE MEDIA UPLOAD
// ---------------------------------------------------------------------------

socialApiRouter.post('/media/upload', requireCommunityUser, rateLimit('media_upload'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const bucket = req.body?.bucket;
    if (bucket !== 'social-avatars' && bucket !== 'social-post-media' && bucket !== 'social-story-media') {
      throw new SocialError(400, 'INVALID_BUCKET', 'Unsupported media bucket.');
    }
    const uploaded = await socialService.uploadMediaBase64(
      toActor(req)!,
      bucket,
      String(req.body?.dataBase64 || ''),
      String(req.body?.fileName || 'upload')
    );
    return sendOk(res, uploaded, 201);
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// RELATIONSHIPS: FOLLOWS, REQUESTS, BLOCKS & MUTES
// ---------------------------------------------------------------------------

socialApiRouter.post('/follows/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.followOrRequest(toActor(req)!, req.params.targetUserId));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.delete('/follows/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.unfollow(toActor(req)!, req.params.targetUserId);
    return sendOk(res, { unfollowed: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.delete('/followers/:followerUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.removeFollower(toActor(req)!, req.params.followerUserId);
    return sendOk(res, { removed: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/follow-requests', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listIncomingFollowRequests(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/follow-requests/:requestId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const decision = req.body?.decision === 'accept' ? 'accept' : req.body?.decision === 'reject' ? 'reject' : null;
    if (!decision) throw new SocialError(400, 'INVALID_DECISION', 'Decision must be accept or reject.');
    await socialService.respondToFollowRequest(toActor(req)!, req.params.requestId, decision);
    return sendOk(res, { decision });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/blocks', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listBlockedUsers(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/blocks/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.blockUser(toActor(req)!, req.params.targetUserId);
    return sendOk(res, { blocked: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.delete('/blocks/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.unblockUser(toActor(req)!, req.params.targetUserId);
    return sendOk(res, { blocked: false });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/mutes', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listMutedUsers(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/mutes/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.muteUser(toActor(req)!, req.params.targetUserId);
    return sendOk(res, { muted: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.delete('/mutes/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.unmuteUser(toActor(req)!, req.params.targetUserId);
    return sendOk(res, { muted: false });
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// POSTS, POLLS, LIKES, SAVES, HIDES & COMMENTS
// ---------------------------------------------------------------------------

socialApiRouter.get('/feed', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const result = await socialService.listFeed(toActor(req), {
      tab: typeof req.query.tab === 'string' ? req.query.tab : 'home',
      handle: typeof req.query.handle === 'string' ? req.query.handle : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      before: typeof req.query.before === 'string' ? req.query.before : undefined
    });
    return sendOk(res, result);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/posts', requireCommunityUser, rateLimit('post_create'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.createPost(toActor(req)!, req.body || {}), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/posts/:postId', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.getPostById(toActor(req), req.params.postId));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.patch('/posts/:postId', requireCommunityUser, rateLimit('post_edit'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.editPost(toActor(req)!, req.params.postId, req.body || {}));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.delete('/posts/:postId', requireCommunityUser, rateLimit('post_edit'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.deletePost(toActor(req)!, req.params.postId);
    return sendOk(res, { deleted: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/posts/:postId/like', requireCommunityUser, rateLimit('reaction_toggle'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const liked = Boolean(req.body?.liked ?? true);
    return sendOk(res, await socialService.togglePostLike(toActor(req)!, req.params.postId, liked));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/posts/:postId/save', requireCommunityUser, rateLimit('reaction_toggle'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const saved = Boolean(req.body?.saved ?? true);
    return sendOk(res, await socialService.togglePostSave(toActor(req)!, req.params.postId, saved));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/posts/:postId/hide', requireCommunityUser, rateLimit('reaction_toggle'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.hidePost(toActor(req)!, req.params.postId);
    return sendOk(res, { hidden: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/posts/:postId/vote', requireCommunityUser, rateLimit('reaction_toggle'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.votePoll(toActor(req)!, req.params.postId, String(req.body?.optionId || '')));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/posts/:postId/comments', optionalCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listComments(toActor(req), req.params.postId));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/posts/:postId/comments', requireCommunityUser, rateLimit('comment_create'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.addComment(toActor(req)!, req.params.postId, req.body?.body, req.body?.parentCommentId), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.patch('/comments/:commentId', requireCommunityUser, rateLimit('comment_create'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.editComment(toActor(req)!, req.params.commentId, req.body?.body));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.delete('/comments/:commentId', requireCommunityUser, rateLimit('comment_create'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.deleteComment(toActor(req)!, req.params.commentId);
    return sendOk(res, { deleted: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/comments/:commentId/like', requireCommunityUser, rateLimit('reaction_toggle'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.toggleCommentLike(toActor(req)!, req.params.commentId, Boolean(req.body?.liked ?? true)));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/comments/:commentId/hide', requireCommunityUser, rateLimit('reaction_toggle'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.hideComment(toActor(req)!, req.params.commentId);
    return sendOk(res, { hidden: true });
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// 24-HOUR DISAPPEARING STORIES
// ---------------------------------------------------------------------------

socialApiRouter.get('/stories', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const handle = typeof req.query.handle === 'string' ? req.query.handle : undefined;
    return sendOk(res, await socialService.listActiveStories(toActor(req)!, handle));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/stories', requireCommunityUser, rateLimit('story_create'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.createStory(toActor(req)!, req.body || {}), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/stories/:storyId', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.viewStory(toActor(req)!, req.params.storyId));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.delete('/stories/:storyId', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.deleteStory(toActor(req)!, req.params.storyId);
    return sendOk(res, { deleted: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/stories/:storyId/react', requireCommunityUser, rateLimit('reaction_toggle'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.reactToStory(toActor(req)!, req.params.storyId, req.body?.reaction ?? null));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/stories/:storyId/reply', requireCommunityUser, rateLimit('story_reply'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.replyToStory(toActor(req)!, req.params.storyId, req.body?.body), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/stories/mute/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.setStoryMute(toActor(req)!, req.params.targetUserId, Boolean(req.body?.muted ?? true));
    return sendOk(res, { muted: Boolean(req.body?.muted ?? true) });
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// DISCOVERY & SEARCH
// ---------------------------------------------------------------------------

socialApiRouter.get('/discover', optionalCommunityUser, rateLimit('search'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    return sendOk(res, await socialService.discover(toActor(req), q));
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// PRIVATE DIRECT MESSAGING
// ---------------------------------------------------------------------------

socialApiRouter.get('/conversations', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listConversations(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/conversations', requireCommunityUser, rateLimit('message_send'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.startOrGetConversation(toActor(req)!, String(req.body?.targetUserId || '')));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/conversations/:conversationId/request', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const decision = req.body?.decision === 'accept' ? 'accept' : 'decline';
    await socialService.respondToMessageRequest(toActor(req)!, req.params.conversationId, decision);
    return sendOk(res, { decision });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/conversations/:conversationId/messages', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listMessages(toActor(req)!, req.params.conversationId));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/conversations/:conversationId/messages', requireCommunityUser, rateLimit('message_send'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.sendMessage(toActor(req)!, req.params.conversationId, req.body?.body), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// VOICE & VIDEO CALLING (AUTHENTICATED WEBRTC SIGNALING)
// ---------------------------------------------------------------------------

socialApiRouter.get('/calls', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listCalls(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/calls', requireCommunityUser, rateLimit('call_create'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const callType = req.body?.callType === 'video' ? 'video' : 'voice';
    return sendOk(res, await socialService.startCall(toActor(req)!, String(req.body?.calleeId || ''), callType), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/calls/:callId/state', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const action = req.body?.action;
    if (action !== 'accept' && action !== 'decline' && action !== 'end' && action !== 'miss') {
      throw new SocialError(400, 'INVALID_ACTION', 'Action must be accept, decline, end, or miss.');
    }
    return sendOk(res, await socialService.updateCallState(toActor(req)!, req.params.callId, action));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/calls/:callId/signals', requireCommunityUser, rateLimit('call_signal'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.sendCallSignal(toActor(req)!, req.params.callId, req.body?.signalType, req.body?.payload), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/calls/:callId/signals', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const since = typeof req.query.since === 'string' ? req.query.since : undefined;
    return sendOk(res, await socialService.listCallSignals(toActor(req)!, req.params.callId, since));
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// NOTIFICATIONS
// ---------------------------------------------------------------------------

socialApiRouter.get('/notifications', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listNotifications(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/notifications/:notificationId/read', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.markNotificationRead(toActor(req)!, req.params.notificationId);
    return sendOk(res, { read: true });
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/notifications/read-all', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    await socialService.markAllNotificationsRead(toActor(req)!);
    return sendOk(res, { readAll: true });
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// REPORTING & HUMAN MODERATION
// ---------------------------------------------------------------------------

socialApiRouter.post('/reports', requireCommunityUser, rateLimit('report_create'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.submitReport(toActor(req)!, req.body || {}), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/moderation/reports', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    const status = typeof req.query.status === 'string' ? (req.query.status as any) : undefined;
    return sendOk(res, await socialService.listModerationQueue(toActor(req)!, status));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/moderation/actions', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listModerationActions(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/moderation/actions', requireCommunityUser, rateLimit('admin_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.takeModerationAction(toActor(req)!, req.body || {}), 201);
  } catch (err) {
    return handleError(res, err);
  }
});

// ---------------------------------------------------------------------------
// ADMIN CONTROL CENTER & RELEASE GOVERNANCE
// ---------------------------------------------------------------------------

socialApiRouter.get('/admin/overview', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.getAdminOverview(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.put('/admin/config', requireCommunityUser, rateLimit('admin_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.updateReleaseConfigAdmin(toActor(req)!, req.body?.config || req.body || {}, req.body?.reason));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/admin/testers', requireCommunityUser, rateLimit('admin_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.upsertBetaTesterAdmin(toActor(req)!, req.body || {}));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.post('/admin/cleanup', requireCommunityUser, rateLimit('admin_action'), async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.runStoryCleanupAdmin(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});

socialApiRouter.get('/admin/audit-logs', requireCommunityUser, async (req: CommunityAuthenticatedRequest, res: Response) => {
  try {
    return sendOk(res, await socialService.listAuditLogsAdmin(toActor(req)!));
  } catch (err) {
    return handleError(res, err);
  }
});
