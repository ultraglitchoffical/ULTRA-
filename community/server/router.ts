// Standalone Community Express Router (/api/social/*)
// Reuses existing SocialService, SupabaseSocialRepository & SocialRateLimiter directly
// with standalone Supabase-only JWT auth (zero Firebase or streaming dependencies).

import express, { NextFunction, Request, Response } from 'express';
import { SocialError, SocialRepository, SupabaseSocialRepository } from '../../server/services/socialDb';
import { hashClientIp, SocialRateLimiter, socialRateLimiter } from '../../server/services/socialRateLimiter';
import { SocialActor, SocialService } from '../../server/services/socialService';
import {
  createStandaloneAuthMiddleware,
  StandaloneAuthenticatedRequest
} from './authMiddleware';

function toActor(req: StandaloneAuthenticatedRequest): SocialActor | null {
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
  const msg = err instanceof Error ? err.message : 'Unexpected Community server error.';
  console.error('[Community API Error]', msg);
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred while processing your request.' },
    timestamp: new Date().toISOString()
  });
}

export interface CreateCommunityRouterOptions {
  repo?: SocialRepository;
  rateLimiter?: SocialRateLimiter;
  auth?: ReturnType<typeof createStandaloneAuthMiddleware>;
}

export function createCommunityRouter(options: CreateCommunityRouterOptions = {}) {
  const router = express.Router();
  const repo = options.repo || new SupabaseSocialRepository();
  const socialService = new SocialService(repo);
  const limiter = options.rateLimiter || socialRateLimiter;
  const auth = options.auth || createStandaloneAuthMiddleware();

  const { requireCommunityUser, optionalCommunityUser } = auth;

  function rateLimit(action: string) {
    return (req: StandaloneAuthenticatedRequest, res: Response, next: NextFunction) => {
      const ipHash = hashClientIp(req.ip || req.headers['x-forwarded-for']?.toString());
      const actorKey = req.communityUser?.uid || ipHash;
      const result = limiter.check(action, actorKey);
      if (!result.allowed) {
        res.setHeader('Retry-After', String(result.retryAfterSec));
        return res.status(429).json({
          success: false,
          error: { code: 'RATE_LIMITED', message: `Too many requests. Please try again in ${result.retryAfterSec}s.` },
          timestamp: new Date().toISOString()
        });
      }
      return next();
    };
  }

  // Health & release status
  router.get('/health', async (_req: Request, res: Response) => {
    try { return sendOk(res, await socialService.getHealth()); } catch (err) { return handleError(res, err); }
  });
  router.get('/status', optionalCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.getStatus(toActor(req))); } catch (err) { return handleError(res, err); }
  });

  // Feedback
  router.get('/feedback', optionalCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.getFeedbackSummary(toActor(req))); } catch (err) { return handleError(res, err); }
  });
  router.post('/feedback', requireCommunityUser, rateLimit('feedback_vote'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.submitFeedbackVote(toActor(req)!, req.body?.vote, req.body?.comment)); } catch (err) { return handleError(res, err); }
  });

  // Profiles
  router.get('/me', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try {
      const actor = toActor(req)!;
      const [status, profile] = await Promise.all([socialService.getStatus(actor), socialService.getMyProfile(actor)]);
      return sendOk(res, { status, profile });
    } catch (err) { return handleError(res, err); }
  });
  router.put('/me', requireCommunityUser, rateLimit('profile_write'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.upsertMyProfile(toActor(req)!, req.body || {})); } catch (err) { return handleError(res, err); }
  });
  router.get('/profiles/:handle', optionalCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.getPublicProfileByHandle(toActor(req), req.params.handle)); } catch (err) { return handleError(res, err); }
  });

  // Private media upload
  router.post('/media/upload', requireCommunityUser, rateLimit('media_upload'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try {
      const bucket = req.body?.bucket;
      if (bucket !== 'social-avatars' && bucket !== 'social-post-media' && bucket !== 'social-story-media') {
        throw new SocialError(400, 'INVALID_BUCKET', 'Unsupported media bucket.');
      }
      return sendOk(res, await socialService.uploadMediaBase64(toActor(req)!, bucket, String(req.body?.dataBase64 || ''), String(req.body?.fileName || 'upload')), 201);
    } catch (err) { return handleError(res, err); }
  });

  // Social graph: follows, requests, blocks, mutes
  router.post('/follows/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.followOrRequest(toActor(req)!, req.params.targetUserId)); } catch (err) { return handleError(res, err); }
  });
  router.delete('/follows/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.unfollow(toActor(req)!, req.params.targetUserId); return sendOk(res, { unfollowed: true }); } catch (err) { return handleError(res, err); }
  });
  router.delete('/followers/:followerUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.removeFollower(toActor(req)!, req.params.followerUserId); return sendOk(res, { removed: true }); } catch (err) { return handleError(res, err); }
  });
  router.get('/follow-requests', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listIncomingFollowRequests(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.post('/follow-requests/:requestId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try {
      const decision = req.body?.decision === 'accept' ? 'accept' : req.body?.decision === 'reject' ? 'reject' : null;
      if (!decision) throw new SocialError(400, 'INVALID_DECISION', 'Decision must be accept or reject.');
      await socialService.respondToFollowRequest(toActor(req)!, req.params.requestId, decision);
      return sendOk(res, { decision });
    } catch (err) { return handleError(res, err); }
  });
  router.get('/blocks', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listBlockedUsers(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.post('/blocks/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.blockUser(toActor(req)!, req.params.targetUserId); return sendOk(res, { blocked: true }); } catch (err) { return handleError(res, err); }
  });
  router.delete('/blocks/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.unblockUser(toActor(req)!, req.params.targetUserId); return sendOk(res, { blocked: false }); } catch (err) { return handleError(res, err); }
  });
  router.get('/mutes', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listMutedUsers(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.post('/mutes/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.muteUser(toActor(req)!, req.params.targetUserId); return sendOk(res, { muted: true }); } catch (err) { return handleError(res, err); }
  });
  router.delete('/mutes/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.unmuteUser(toActor(req)!, req.params.targetUserId); return sendOk(res, { muted: false }); } catch (err) { return handleError(res, err); }
  });

  // Feed, posts, polls, likes, saves, hides, comments
  router.get('/feed', optionalCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try {
      return sendOk(res, await socialService.listFeed(toActor(req), {
        tab: typeof req.query.tab === 'string' ? req.query.tab : 'home',
        handle: typeof req.query.handle === 'string' ? req.query.handle : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
        before: typeof req.query.before === 'string' ? req.query.before : undefined
      }));
    } catch (err) { return handleError(res, err); }
  });
  router.post('/posts', requireCommunityUser, rateLimit('post_create'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.createPost(toActor(req)!, req.body || {}), 201); } catch (err) { return handleError(res, err); }
  });
  router.get('/posts/:postId', optionalCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.getPostById(toActor(req), req.params.postId)); } catch (err) { return handleError(res, err); }
  });
  router.patch('/posts/:postId', requireCommunityUser, rateLimit('post_edit'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.editPost(toActor(req)!, req.params.postId, req.body || {})); } catch (err) { return handleError(res, err); }
  });
  router.delete('/posts/:postId', requireCommunityUser, rateLimit('post_edit'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.deletePost(toActor(req)!, req.params.postId); return sendOk(res, { deleted: true }); } catch (err) { return handleError(res, err); }
  });
  router.post('/posts/:postId/like', requireCommunityUser, rateLimit('reaction_toggle'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.togglePostLike(toActor(req)!, req.params.postId, Boolean(req.body?.liked ?? true))); } catch (err) { return handleError(res, err); }
  });
  router.post('/posts/:postId/save', requireCommunityUser, rateLimit('reaction_toggle'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.togglePostSave(toActor(req)!, req.params.postId, Boolean(req.body?.saved ?? true))); } catch (err) { return handleError(res, err); }
  });
  router.post('/posts/:postId/hide', requireCommunityUser, rateLimit('reaction_toggle'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.hidePost(toActor(req)!, req.params.postId); return sendOk(res, { hidden: true }); } catch (err) { return handleError(res, err); }
  });
  router.post('/posts/:postId/vote', requireCommunityUser, rateLimit('reaction_toggle'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.votePoll(toActor(req)!, req.params.postId, String(req.body?.optionId || ''))); } catch (err) { return handleError(res, err); }
  });
  router.get('/posts/:postId/comments', optionalCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listComments(toActor(req), req.params.postId)); } catch (err) { return handleError(res, err); }
  });
  router.post('/posts/:postId/comments', requireCommunityUser, rateLimit('comment_create'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.addComment(toActor(req)!, req.params.postId, req.body?.body, req.body?.parentCommentId), 201); } catch (err) { return handleError(res, err); }
  });
  router.patch('/comments/:commentId', requireCommunityUser, rateLimit('comment_create'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.editComment(toActor(req)!, req.params.commentId, req.body?.body)); } catch (err) { return handleError(res, err); }
  });
  router.delete('/comments/:commentId', requireCommunityUser, rateLimit('comment_create'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.deleteComment(toActor(req)!, req.params.commentId); return sendOk(res, { deleted: true }); } catch (err) { return handleError(res, err); }
  });
  router.post('/comments/:commentId/like', requireCommunityUser, rateLimit('reaction_toggle'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.toggleCommentLike(toActor(req)!, req.params.commentId, Boolean(req.body?.liked ?? true))); } catch (err) { return handleError(res, err); }
  });
  router.post('/comments/:commentId/hide', requireCommunityUser, rateLimit('reaction_toggle'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.hideComment(toActor(req)!, req.params.commentId); return sendOk(res, { hidden: true }); } catch (err) { return handleError(res, err); }
  });

  // Stories
  router.get('/stories', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listActiveStories(toActor(req)!, typeof req.query.handle === 'string' ? req.query.handle : undefined)); } catch (err) { return handleError(res, err); }
  });
  router.post('/stories', requireCommunityUser, rateLimit('story_create'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.createStory(toActor(req)!, req.body || {}), 201); } catch (err) { return handleError(res, err); }
  });
  router.get('/stories/:storyId', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.viewStory(toActor(req)!, req.params.storyId)); } catch (err) { return handleError(res, err); }
  });
  router.delete('/stories/:storyId', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.deleteStory(toActor(req)!, req.params.storyId); return sendOk(res, { deleted: true }); } catch (err) { return handleError(res, err); }
  });
  router.post('/stories/:storyId/react', requireCommunityUser, rateLimit('reaction_toggle'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.reactToStory(toActor(req)!, req.params.storyId, req.body?.reaction ?? null)); } catch (err) { return handleError(res, err); }
  });
  router.post('/stories/:storyId/reply', requireCommunityUser, rateLimit('story_reply'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.replyToStory(toActor(req)!, req.params.storyId, req.body?.body), 201); } catch (err) { return handleError(res, err); }
  });
  router.post('/stories/mute/:targetUserId', requireCommunityUser, rateLimit('follow_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.setStoryMute(toActor(req)!, req.params.targetUserId, Boolean(req.body?.muted ?? true)); return sendOk(res, { muted: Boolean(req.body?.muted ?? true) }); } catch (err) { return handleError(res, err); }
  });

  // Discover
  router.get('/discover', optionalCommunityUser, rateLimit('search'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.discover(toActor(req), typeof req.query.q === 'string' ? req.query.q : undefined)); } catch (err) { return handleError(res, err); }
  });

  // Direct messaging
  router.get('/conversations', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listConversations(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.post('/conversations', requireCommunityUser, rateLimit('message_send'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.startOrGetConversation(toActor(req)!, String(req.body?.targetUserId || ''))); } catch (err) { return handleError(res, err); }
  });
  router.post('/conversations/:conversationId/request', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try {
      const decision = req.body?.decision === 'accept' ? 'accept' : 'decline';
      await socialService.respondToMessageRequest(toActor(req)!, req.params.conversationId, decision);
      return sendOk(res, { decision });
    } catch (err) { return handleError(res, err); }
  });
  router.get('/conversations/:conversationId/messages', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listMessages(toActor(req)!, req.params.conversationId)); } catch (err) { return handleError(res, err); }
  });
  router.post('/conversations/:conversationId/messages', requireCommunityUser, rateLimit('message_send'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.sendMessage(toActor(req)!, req.params.conversationId, req.body?.body), 201); } catch (err) { return handleError(res, err); }
  });

  // Voice & video calling
  router.get('/calls', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listCalls(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.post('/calls', requireCommunityUser, rateLimit('call_create'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.startCall(toActor(req)!, String(req.body?.calleeId || ''), req.body?.callType === 'video' ? 'video' : 'voice'), 201); } catch (err) { return handleError(res, err); }
  });
  router.post('/calls/:callId/state', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try {
      const action = req.body?.action;
      if (action !== 'accept' && action !== 'decline' && action !== 'end' && action !== 'miss') {
        throw new SocialError(400, 'INVALID_ACTION', 'Action must be accept, decline, end, or miss.');
      }
      return sendOk(res, await socialService.updateCallState(toActor(req)!, req.params.callId, action));
    } catch (err) { return handleError(res, err); }
  });
  router.post('/calls/:callId/signals', requireCommunityUser, rateLimit('call_signal'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.sendCallSignal(toActor(req)!, req.params.callId, req.body?.signalType, req.body?.payload), 201); } catch (err) { return handleError(res, err); }
  });
  router.get('/calls/:callId/signals', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listCallSignals(toActor(req)!, req.params.callId, typeof req.query.since === 'string' ? req.query.since : undefined)); } catch (err) { return handleError(res, err); }
  });

  // Notifications
  router.get('/notifications', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listNotifications(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.post('/notifications/:notificationId/read', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.markNotificationRead(toActor(req)!, req.params.notificationId); return sendOk(res, { read: true }); } catch (err) { return handleError(res, err); }
  });
  router.post('/notifications/read-all', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { await socialService.markAllNotificationsRead(toActor(req)!); return sendOk(res, { readAll: true }); } catch (err) { return handleError(res, err); }
  });

  // Reporting & human moderation
  router.post('/reports', requireCommunityUser, rateLimit('report_create'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.submitReport(toActor(req)!, req.body || {}), 201); } catch (err) { return handleError(res, err); }
  });
  router.get('/moderation/reports', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listModerationQueue(toActor(req)!, typeof req.query.status === 'string' ? (req.query.status as any) : undefined)); } catch (err) { return handleError(res, err); }
  });
  router.get('/moderation/actions', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listModerationActions(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.post('/moderation/actions', requireCommunityUser, rateLimit('admin_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.takeModerationAction(toActor(req)!, req.body || {}), 201); } catch (err) { return handleError(res, err); }
  });

  // Admin governance
  router.get('/admin/overview', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.getAdminOverview(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.put('/admin/config', requireCommunityUser, rateLimit('admin_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.updateReleaseConfigAdmin(toActor(req)!, req.body?.config || req.body || {}, req.body?.reason)); } catch (err) { return handleError(res, err); }
  });
  router.post('/admin/testers', requireCommunityUser, rateLimit('admin_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.upsertBetaTesterAdmin(toActor(req)!, req.body || {})); } catch (err) { return handleError(res, err); }
  });
  router.post('/admin/cleanup', requireCommunityUser, rateLimit('admin_action'), async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.runStoryCleanupAdmin(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });
  router.get('/admin/audit-logs', requireCommunityUser, async (req: StandaloneAuthenticatedRequest, res: Response) => {
    try { return sendOk(res, await socialService.listAuditLogsAdmin(toActor(req)!)); } catch (err) { return handleError(res, err); }
  });

  return router;
}
