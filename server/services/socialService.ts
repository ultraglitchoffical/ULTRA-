// ULTRA+ Social Platform — Server-Side Domain Service
// Centralizes ALL business logic, authorization, launch-timer authority,
// 24h Story expiration, privacy/block enforcement, messaging, WebRTC call signaling,
// human moderation (NO AI moderator), community feedback, and audit logging.

import crypto from 'crypto';
import {
  SOCIAL_DEFAULT_LAUNCH_UTC,
  SOCIAL_DEFAULT_NOTIFICATION_PREFS,
  SOCIAL_LIMITS,
  SOCIAL_POST_TYPES,
  SOCIAL_REPORT_CATEGORIES,
  SocialAccountStatus,
  SocialAuditLog,
  SocialAudienceOption,
  SocialCallSession,
  SocialCallSignal,
  SocialCallType,
  SocialComment,
  SocialConversation,
  SocialEffectiveStatus,
  SocialFeedbackSummary,
  SocialFeedbackVote,
  SocialMessage,
  SocialModerationActionType,
  SocialNotification,
  SocialNotificationType,
  SocialPost,
  SocialPostType,
  SocialProfile,
  SocialReleaseConfig,
  SocialReleaseState,
  SocialReport,
  SocialReportCategory,
  SocialReportStatus,
  SocialReportTargetType,
  SocialRole,
  SocialStory,
  SocialStoryReaction,
  SocialStoryType,
  SocialVisibility
} from '../../src/types/social';
import {
  detectSafeMediaMime,
  extractMentions,
  isValidIsoUtcTimestamp,
  normalizeHandle,
  sanitizePlainText,
  sanitizeSafeHttpUrl,
  sanitizeStorageFileName,
  validateContentRef,
  validateHandle
} from '../../src/utils/socialValidation';
import {
  RawSocialCommentRecord,
  RawSocialPostRecord,
  RawSocialStoryRecord,
  SocialDbHealth,
  SocialError,
  SocialRepository,
  toProfileSummary
} from './socialDb';

export interface SocialActor {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  isPlatformAdmin: boolean;
}

const VALID_RELEASE_STATES: SocialReleaseState[] = [
  'planned', 'beta', 'approved', 'scheduled', 'live', 'delayed', 'paused', 'cancelled'
];
const VALID_VISIBILITIES: SocialVisibility[] = ['public', 'followers', 'private'];
const VALID_AUDIENCES: SocialAudienceOption[] = ['everyone', 'followers', 'nobody'];
const VALID_STORY_REACTIONS: SocialStoryReaction[] = ['like', 'love', 'laugh', 'wow', 'fire', 'clap'];
const VALID_REPORT_TARGETS: SocialReportTargetType[] = ['account', 'post', 'comment', 'story', 'message'];
const VALID_REPORT_CATEGORY_IDS = new Set<string>(SOCIAL_REPORT_CATEGORIES.map((c) => c.id));
const VALID_MOD_ACTIONS: SocialModerationActionType[] = [
  'warn', 'remove_content', 'restore_content', 'hide_content',
  'restrict_account', 'suspend_account', 'reinstate_account',
  'dismiss_report', 'escalate'
];

export function getCallingInfraStatus(signalingAvailable: boolean) {
  const turnUrl = (process.env.SOCIAL_TURN_URL || '').trim();
  const turnUser = (process.env.SOCIAL_TURN_USERNAME || '').trim();
  const turnCred = (process.env.SOCIAL_TURN_CREDENTIAL || '').trim();
  const turnConfigured = Boolean(turnUrl && turnUser && turnCred);
  const stunServers = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];

  if (!signalingAvailable) {
    return {
      signalingAvailable: false,
      turnConfigured,
      stunServers,
      availabilityLabel: 'unavailable' as const,
      notice: 'Voice and video calling requires Supabase Social signaling tables and server configuration before calls can connect.'
    };
  }
  if (!turnConfigured) {
    return {
      signalingAvailable: true,
      turnConfigured: false,
      stunServers,
      availabilityLabel: 'beta_stun_only' as const,
      notice: 'Beta calling uses STUN-only peer connections. Configure SOCIAL_TURN_URL, SOCIAL_TURN_USERNAME, and SOCIAL_TURN_CREDENTIAL for reliable cross-network relay.'
    };
  }
  return {
    signalingAvailable: true,
    turnConfigured: true,
    stunServers,
    availabilityLabel: 'available' as const,
    notice: 'Authenticated signaling and TURN relay are configured.'
  };
}

/**
 * Pure launch state evaluator.
 * Server clock (`nowMs`) is authoritative; `launchApproved` strictly overrides the timer.
 * Reaching `scheduledLaunchAt` with `launchApproved === false` NEVER launches the platform.
 */
export function evaluateEffectiveLaunchState(config: SocialReleaseConfig, nowMs: number): SocialReleaseState {
  if (!config.socialEnabled || config.maintenanceMode) {
    return 'paused';
  }
  if (config.releaseState === 'cancelled') return 'cancelled';
  if (config.releaseState === 'paused') return 'paused';
  if (config.releaseState === 'delayed') return 'delayed';

  const launchMs = Date.parse(config.scheduledLaunchAt || SOCIAL_DEFAULT_LAUNCH_UTC);
  const timerReached = Number.isFinite(launchMs) && nowMs >= launchMs;

  if (config.releaseState === 'live') {
    return config.launchApproved ? 'live' : (config.betaEnabled ? 'beta' : 'planned');
  }
  if (config.launchApproved && (config.releaseState === 'approved' || config.releaseState === 'scheduled')) {
    return timerReached ? 'live' : 'scheduled';
  }
  if (config.betaEnabled || config.releaseState === 'beta') {
    return 'beta';
  }
  return 'planned';
}

export class SocialService {
  private repo: SocialRepository;
  private nowFn: () => number;

  constructor(repo: SocialRepository, nowFn: () => number = () => Date.now()) {
    this.repo = repo;
    this.nowFn = nowFn;
  }

  private nowMs(): number {
    return this.nowFn();
  }

  private nowIso(): string {
    return new Date(this.nowFn()).toISOString();
  }

  async getHealth(): Promise<SocialDbHealth> {
    return this.repo.getHealth();
  }

  async resolveRole(actor: SocialActor | null): Promise<{ role: SocialRole; isBetaTester: boolean }> {
    if (!actor) return { role: 'user', isBetaTester: false };
    if (actor.isPlatformAdmin) return { role: 'admin', isBetaTester: true };
    const tester = await this.repo.getBetaTester(actor.uid);
    if (!tester || tester.status !== 'active') return { role: 'user', isBetaTester: false };
    return { role: tester.role, isBetaTester: true };
  }

  private isModeratorRole(role: SocialRole): boolean {
    return role === 'moderator' || role === 'admin';
  }

  private async getEffectiveStatusForActor(actor: SocialActor | null): Promise<SocialEffectiveStatus> {
    const health = await this.repo.getHealth();
    if (!health.serviceRoleConfigured || !health.schemaReady) {
      throw new SocialError(
        503,
        health.serviceRoleConfigured ? 'SOCIAL_SCHEMA_NOT_APPLIED' : 'SOCIAL_DB_NOT_CONFIGURED',
        health.detail
      );
    }

    const config = await this.repo.getReleaseConfig();
    const { role, isBetaTester } = await this.resolveRole(actor);
    const now = this.nowMs();
    const effectiveState = evaluateEffectiveLaunchState(config, now);
    const isModOrAdmin = this.isModeratorRole(role);

    const canAccessFullSocial =
      isModOrAdmin ||
      (effectiveState === 'live' && config.socialEnabled && !config.maintenanceMode) ||
      (effectiveState === 'beta' && config.betaEnabled && isBetaTester);

    const isLiveAnnouncementActive =
      effectiveState === 'live' &&
      config.launchApproved &&
      config.liveAnnouncementEnabled &&
      config.socialEnabled &&
      !config.maintenanceMode;

    return {
      serverNow: new Date(now).toISOString(),
      effectiveState,
      configuredState: config.releaseState,
      scheduledLaunchAt: config.scheduledLaunchAt,
      launchTimezone: config.launchTimezone,
      launchApproved: config.launchApproved,
      betaActive: effectiveState === 'beta',
      socialAccessible: canAccessFullSocial,
      isLiveAnnouncementActive,
      announcementText: config.liveAnnouncementText,
      maintenanceMode: config.maintenanceMode,
      canAccessFullSocial,
      userRole: role,
      isBetaTester,
      featureFlags: config.featureFlags,
      feedbackOpen: config.feedbackOpen,
      feedbackPublicResults: config.feedbackPublicResults,
      delayReason: config.delayReason,
      decisionNote: config.decisionNote,
      callingInfra: getCallingInfraStatus(true)
    };
  }

  async getStatus(actor: SocialActor | null): Promise<SocialEffectiveStatus> {
    return this.getEffectiveStatusForActor(actor);
  }

  private async requireFullAccess(actor: SocialActor, featureFlag?: keyof SocialEffectiveStatus['featureFlags']): Promise<SocialEffectiveStatus> {
    const status = await this.getEffectiveStatusForActor(actor);
    if (!status.canAccessFullSocial) {
      throw new SocialError(
        403,
        'SOCIAL_ACCESS_RESTRICTED',
        status.effectiveState === 'beta'
          ? 'ULTRA+ Social is currently in controlled beta for approved testers.'
          : status.effectiveState === 'cancelled'
          ? 'The ULTRA+ Social release has been cancelled.'
          : status.effectiveState === 'paused'
          ? 'ULTRA+ Social is temporarily paused for maintenance.'
          : 'ULTRA+ Social is not yet live.'
      );
    }
    if (featureFlag && !status.featureFlags[featureFlag] && !this.isModeratorRole(status.userRole)) {
      throw new SocialError(403, 'FEATURE_DISABLED', `The ${featureFlag} feature is currently disabled.`);
    }
    return status;
  }

  private async requireActiveSocialProfile(actor: SocialActor, allowRestricted = false): Promise<SocialProfile> {
    const profile = await this.repo.getProfile(actor.uid);
    if (!profile) {
      throw new SocialError(403, 'SOCIAL_PROFILE_REQUIRED', 'Create your ULTRA+ Social identity first.');
    }
    if (profile.status === 'suspended') {
      const until = profile.suspendedUntil ? Date.parse(profile.suspendedUntil) : null;
      if (!until || until > this.nowMs()) {
        throw new SocialError(403, 'ACCOUNT_SUSPENDED', 'Your ULTRA+ Social account is currently suspended.');
      }
      // Suspension window elapsed
      const reinstated = await this.repo.updateProfileStatus(profile.userId, 'active', null, null);
      if (reinstated) return reinstated;
    }
    if (!allowRestricted && profile.status === 'restricted') {
      throw new SocialError(403, 'ACCOUNT_RESTRICTED', 'Your account is temporarily restricted from this action.');
    }
    return profile;
  }

  private async requireModerator(actor: SocialActor): Promise<SocialRole> {
    const { role } = await this.resolveRole(actor);
    if (!this.isModeratorRole(role)) {
      await this.repo.addSecurityEvent({ eventType: 'unauthorized_mod_access', severity: 'high', userId: actor.uid, detail: 'Non-moderator attempted moderation action.' });
      throw new SocialError(403, 'FORBIDDEN', 'Moderator or administrator access is required.');
    }
    return role;
  }

  private async requireAdmin(actor: SocialActor): Promise<void> {
    const { role } = await this.resolveRole(actor);
    if (role !== 'admin') {
      await this.repo.addSecurityEvent({ eventType: 'unauthorized_admin_access', severity: 'high', userId: actor.uid, detail: 'Non-admin attempted admin action.' });
      throw new SocialError(403, 'FORBIDDEN', 'Administrator access is required.');
    }
  }

  // ---------------------------------------------------------------------------
  // SOCIAL IDENTITY & PROFILES (Separated from ULTRA+ viewing profiles)
  // ---------------------------------------------------------------------------

  async getMyProfile(actor: SocialActor): Promise<SocialProfile | null> {
    const profile = await this.repo.getProfile(actor.uid);
    if (!profile) return null;
    const [followers, following, posts] = await Promise.all([
      this.repo.getFollowerIds(actor.uid),
      this.repo.getFollowingIds(actor.uid),
      this.repo.listPosts({ authorId: actor.uid, limit: 100 })
    ]);
    return {
      ...profile,
      followerCount: followers.length,
      followingCount: following.length,
      postCount: posts.length
    };
  }

  async upsertMyProfile(actor: SocialActor, input: Record<string, unknown>): Promise<SocialProfile> {
    await this.requireFullAccess(actor);
    const existing = await this.repo.getProfile(actor.uid);

    const rawHandle = typeof input.handle === 'string' ? input.handle : existing?.handle || '';
    const handleCheck = validateHandle(rawHandle);
    if (handleCheck.ok === false) {
      throw new SocialError(400, 'INVALID_HANDLE', handleCheck.error);
    }

    const existingWithHandle = await this.repo.getProfileByHandle(handleCheck.handle);
    if (existingWithHandle && existingWithHandle.userId !== actor.uid) {
      throw new SocialError(409, 'HANDLE_TAKEN', 'That username is already taken.');
    }

    const displayName = sanitizePlainText(input.displayName ?? existing?.displayName ?? actor.displayName ?? '', SOCIAL_LIMITS.displayNameMax, false);
    if (!displayName) {
      throw new SocialError(400, 'INVALID_DISPLAY_NAME', 'Display name is required.');
    }

    const bio = sanitizePlainText(input.bio ?? existing?.bio ?? '', SOCIAL_LIMITS.bioMax, true);
    const avatarUrl = input.avatarUrl === null ? null : (input.avatarUrl !== undefined ? sanitizeSafeHttpUrl(input.avatarUrl) : existing?.avatarUrl ?? null);
    const coverUrl = input.coverUrl === null ? null : (input.coverUrl !== undefined ? sanitizeSafeHttpUrl(input.coverUrl) : existing?.coverUrl ?? null);

    const isPrivate = typeof input.isPrivate === 'boolean' ? input.isPrivate : (existing?.isPrivate ?? false);
    const whoCanFollow = input.whoCanFollow === 'everyone' || input.whoCanFollow === 'approval_required' || input.whoCanFollow === 'nobody'
      ? input.whoCanFollow : (existing?.whoCanFollow ?? (isPrivate ? 'approval_required' : 'everyone'));
    const whoCanMessage = VALID_AUDIENCES.includes(input.whoCanMessage as SocialAudienceOption)
      ? (input.whoCanMessage as SocialAudienceOption) : (existing?.whoCanMessage ?? 'followers');
    const whoCanCall = VALID_AUDIENCES.includes(input.whoCanCall as SocialAudienceOption)
      ? (input.whoCanCall as SocialAudienceOption) : (existing?.whoCanCall ?? 'followers');
    const whoCanSeePosts = VALID_VISIBILITIES.includes(input.whoCanSeePosts as SocialVisibility)
      ? (input.whoCanSeePosts as SocialVisibility) : (existing?.whoCanSeePosts ?? (isPrivate ? 'followers' : 'public'));
    const whoCanSeeStories = VALID_VISIBILITIES.includes(input.whoCanSeeStories as SocialVisibility)
      ? (input.whoCanSeeStories as SocialVisibility) : (existing?.whoCanSeeStories ?? 'followers');
    const whoCanMention = VALID_AUDIENCES.includes(input.whoCanMention as SocialAudienceOption)
      ? (input.whoCanMention as SocialAudienceOption) : (existing?.whoCanMention ?? 'followers');
    const whoCanFind = VALID_AUDIENCES.includes(input.whoCanFind as SocialAudienceOption)
      ? (input.whoCanFind as SocialAudienceOption) : (existing?.whoCanFind ?? 'everyone');
    const discoverable = typeof input.discoverable === 'boolean' ? input.discoverable : (existing?.discoverable ?? true);
    const hideActivityStatus = typeof input.hideActivityStatus === 'boolean' ? input.hideActivityStatus : (existing?.hideActivityStatus ?? false);

    const notificationPrefs = {
      ...SOCIAL_DEFAULT_NOTIFICATION_PREFS,
      ...(existing?.notificationPrefs || {}),
      ...(input.notificationPrefs && typeof input.notificationPrefs === 'object'
        ? Object.fromEntries(
            Object.entries(input.notificationPrefs as Record<string, unknown>)
              .filter(([k, v]) => k in SOCIAL_DEFAULT_NOTIFICATION_PREFS && typeof v === 'boolean')
          )
        : {})
    };

    const now = this.nowIso();
    return this.repo.upsertProfile({
      userId: actor.uid,
      handle: handleCheck.handle,
      displayName,
      bio,
      avatarUrl,
      coverUrl,
      isPrivate,
      whoCanFollow,
      whoCanMessage,
      whoCanCall,
      whoCanSeePosts,
      whoCanSeeStories,
      whoCanMention,
      whoCanFind,
      discoverable,
      hideActivityStatus,
      notificationPrefs,
      status: existing?.status ?? 'active',
      suspendedUntil: existing?.suspendedUntil ?? null,
      restrictionReason: existing?.restrictionReason ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    });
  }

  async getPublicProfileByHandle(actor: SocialActor | null, rawHandle: string): Promise<SocialProfile> {
    const status = await this.getEffectiveStatusForActor(actor);
    if (!status.canAccessFullSocial && !status.featureFlags.public_profiles) {
      throw new SocialError(403, 'SOCIAL_ACCESS_RESTRICTED', 'Social profiles are not yet publicly available.');
    }

    const handle = normalizeHandle(rawHandle);
    const target = await this.repo.getProfileByHandle(handle);
    if (!target) {
      throw new SocialError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
    }

    const isSelf = Boolean(actor && actor.uid === target.userId);
    const isMod = this.isModeratorRole(status.userRole);

    if (!isSelf && !isMod) {
      if (target.status === 'suspended') {
        throw new SocialError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
      }
      if (actor && await this.repo.isBlockedEitherWay(actor.uid, target.userId)) {
        throw new SocialError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
      }
    }

    const [followers, following, posts, viewerIsFollowing, pendingReq, mutedIds, blockedIds] = await Promise.all([
      this.repo.getFollowerIds(target.userId),
      this.repo.getFollowingIds(target.userId),
      this.repo.listPosts({ authorId: target.userId, limit: 100 }),
      actor && !isSelf ? this.repo.isFollowing(actor.uid, target.userId) : Promise.resolve(false),
      actor && !isSelf ? this.repo.getFollowRequest(actor.uid, target.userId) : Promise.resolve(null),
      actor && !isSelf ? this.repo.listMutedIds(actor.uid) : Promise.resolve([]),
      actor && !isSelf ? this.repo.listBlockedIds(actor.uid) : Promise.resolve([])
    ]);

    const visiblePosts = posts.filter((p) =>
      this.canViewerSeePostRecord(p, target, actor?.uid ?? null, viewerIsFollowing, isMod)
    );

    return {
      userId: target.userId,
      handle: target.handle,
      displayName: target.displayName,
      bio: target.bio,
      avatarUrl: target.avatarUrl,
      coverUrl: target.coverUrl,
      isPrivate: target.isPrivate,
      whoCanFollow: target.whoCanFollow,
      whoCanMessage: target.whoCanMessage,
      whoCanCall: target.whoCanCall,
      whoCanSeePosts: target.whoCanSeePosts,
      whoCanSeeStories: target.whoCanSeeStories,
      whoCanMention: target.whoCanMention,
      whoCanFind: target.whoCanFind,
      discoverable: target.discoverable,
      hideActivityStatus: target.hideActivityStatus,
      notificationPrefs: isSelf ? target.notificationPrefs : SOCIAL_DEFAULT_NOTIFICATION_PREFS,
      status: target.status,
      suspendedUntil: isSelf || isMod ? target.suspendedUntil : null,
      restrictionReason: isSelf || isMod ? target.restrictionReason : null,
      createdAt: target.createdAt,
      updatedAt: target.updatedAt,
      followerCount: followers.length,
      followingCount: following.length,
      postCount: visiblePosts.length,
      viewerIsFollowing,
      viewerHasPendingRequest: pendingReq?.status === 'pending',
      viewerIsMuted: mutedIds.includes(target.userId),
      viewerHasBlocked: blockedIds.includes(target.userId)
    };
  }

  // ---------------------------------------------------------------------------
  // MEDIA UPLOAD (Magic-byte validated, private buckets only)
  // ---------------------------------------------------------------------------

  async uploadMediaBase64(
    actor: SocialActor,
    bucket: 'social-avatars' | 'social-post-media' | 'social-story-media',
    dataBase64: string,
    fileNameHint = 'upload'
  ): Promise<{ storagePath: string; mimeType: string; byteSize: number; signedUrl: string }> {
    await this.requireFullAccess(actor, 'media_uploads');
    await this.requireActiveSocialProfile(actor);

    const cleaned = String(dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleaned) throw new SocialError(400, 'EMPTY_FILE', 'No file content provided.');

    const buffer = Buffer.from(cleaned, 'base64');
    const maxBytes =
      bucket === 'social-avatars' ? SOCIAL_LIMITS.avatarMaxBytes :
      bucket === 'social-story-media' ? SOCIAL_LIMITS.storyMediaMaxBytes :
      SOCIAL_LIMITS.postImageMaxBytes;

    if (buffer.byteLength === 0 || buffer.byteLength > maxBytes) {
      throw new SocialError(400, 'FILE_TOO_LARGE', `File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`);
    }

    const detectedMime = detectSafeMediaMime(new Uint8Array(buffer));
    if (!detectedMime) {
      throw new SocialError(400, 'UNSUPPORTED_FILE_TYPE', 'File signature is invalid or unsupported.');
    }

    const allowedByBucket: Record<string, string[]> = {
      'social-avatars': ['image/jpeg', 'image/png', 'image/webp'],
      'social-post-media': ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
      'social-story-media': ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']
    };
    if (!allowedByBucket[bucket].includes(detectedMime)) {
      throw new SocialError(400, 'UNSUPPORTED_FILE_TYPE', `File type ${detectedMime} is not allowed for ${bucket}.`);
    }

    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
      'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm'
    };
    const safeName = sanitizeStorageFileName(`${crypto.randomUUID().slice(0, 12)}_${fileNameHint}`, extMap[detectedMime]);
    const storagePath = `${actor.uid}/${safeName}`;

    await this.repo.uploadPrivateMedia(bucket, storagePath, buffer, detectedMime);
    const signedUrl = await this.repo.getSignedMediaUrl(bucket, storagePath, bucket === 'social-story-media' ? 900 : 3600);
    return { storagePath, mimeType: detectedMime, byteSize: buffer.byteLength, signedUrl };
  }

  // ---------------------------------------------------------------------------
  // RELATIONSHIPS: FOLLOWS, REQUESTS, BLOCKS & MUTES
  // ---------------------------------------------------------------------------

  async followOrRequest(actor: SocialActor, targetUserId: string): Promise<{ state: 'following' | 'requested' }> {
    await this.requireFullAccess(actor);
    const me = await this.requireActiveSocialProfile(actor);
    if (actor.uid === targetUserId) throw new SocialError(400, 'INVALID_ACTION', 'You cannot follow yourself.');

    const target = await this.repo.getProfile(targetUserId);
    if (!target || target.status === 'suspended') throw new SocialError(404, 'PROFILE_NOT_FOUND', 'User not found.');

    if (await this.repo.isBlockedEitherWay(actor.uid, targetUserId)) {
      throw new SocialError(403, 'BLOCKED', 'You cannot interact with this account.');
    }
    if (target.whoCanFollow === 'nobody') {
      throw new SocialError(403, 'FOLLOW_DISABLED', 'This account is not accepting new followers.');
    }

    const already = await this.repo.isFollowing(actor.uid, targetUserId);
    if (already) return { state: 'following' };

    if (target.isPrivate || target.whoCanFollow === 'approval_required') {
      await this.repo.upsertFollowRequest(actor.uid, targetUserId, 'pending');
      await this.notify(target, actor.uid, 'follow_request', 'profile', actor.uid, `@${me.handle} requested to follow you.`, `follow_req:${actor.uid}`);
      return { state: 'requested' };
    }

    await this.repo.follow(actor.uid, targetUserId);
    await this.notify(target, actor.uid, 'follow', 'profile', actor.uid, `@${me.handle} started following you.`, `follow:${actor.uid}`);
    return { state: 'following' };
  }

  async unfollow(actor: SocialActor, targetUserId: string): Promise<void> {
    await this.requireFullAccess(actor);
    await this.repo.unfollow(actor.uid, targetUserId);
    const req = await this.repo.getFollowRequest(actor.uid, targetUserId);
    if (req && req.status === 'pending') {
      await this.repo.updateFollowRequestStatus(req.id, 'cancelled');
    }
  }

  async removeFollower(actor: SocialActor, followerUserId: string): Promise<void> {
    await this.requireFullAccess(actor);
    await this.repo.unfollow(followerUserId, actor.uid);
  }

  async listIncomingFollowRequests(actor: SocialActor) {
    await this.requireFullAccess(actor);
    const reqs = await this.repo.listIncomingFollowRequests(actor.uid);
    const profiles = await this.repo.getProfilesByIds(reqs.map((r) => r.requesterId));
    return reqs
      .map((r) => {
        const requester = profiles.get(r.requesterId);
        return requester ? { id: r.id, requester: toProfileSummary(requester), createdAt: r.createdAt } : null;
      })
      .filter(Boolean);
  }

  async respondToFollowRequest(actor: SocialActor, requestId: string, decision: 'accept' | 'reject'): Promise<void> {
    await this.requireFullAccess(actor);
    const me = await this.requireActiveSocialProfile(actor);
    const req = await this.repo.getFollowRequestById(requestId);
    if (!req || req.targetId !== actor.uid || req.status !== 'pending') {
      throw new SocialError(404, 'REQUEST_NOT_FOUND', 'Follow request not found.');
    }
    if (await this.repo.isBlockedEitherWay(req.requesterId, actor.uid)) {
      await this.repo.updateFollowRequestStatus(requestId, 'rejected');
      throw new SocialError(403, 'BLOCKED', 'This account is blocked.');
    }
    if (decision === 'accept') {
      await this.repo.updateFollowRequestStatus(requestId, 'accepted');
      await this.repo.follow(req.requesterId, actor.uid);
      const requester = await this.repo.getProfile(req.requesterId);
      if (requester) {
        await this.notify(requester, actor.uid, 'follow_request_accepted', 'profile', actor.uid, `@${me.handle} accepted your follow request.`, `follow_acc:${actor.uid}`);
      }
    } else {
      await this.repo.updateFollowRequestStatus(requestId, 'rejected');
    }
  }

  async blockUser(actor: SocialActor, targetUserId: string): Promise<void> {
    await this.requireFullAccess(actor);
    if (actor.uid === targetUserId) throw new SocialError(400, 'INVALID_ACTION', 'You cannot block yourself.');
    await this.repo.block(actor.uid, targetUserId);
    // Cleanly sever follows & pending requests in both directions
    await Promise.all([
      this.repo.unfollow(actor.uid, targetUserId),
      this.repo.unfollow(targetUserId, actor.uid)
    ]);
    const r1 = await this.repo.getFollowRequest(actor.uid, targetUserId);
    if (r1?.status === 'pending') await this.repo.updateFollowRequestStatus(r1.id, 'cancelled');
    const r2 = await this.repo.getFollowRequest(targetUserId, actor.uid);
    if (r2?.status === 'pending') await this.repo.updateFollowRequestStatus(r2.id, 'rejected');
  }

  async unblockUser(actor: SocialActor, targetUserId: string): Promise<void> {
    await this.requireFullAccess(actor);
    await this.repo.unblock(actor.uid, targetUserId);
  }

  async listBlockedUsers(actor: SocialActor) {
    await this.requireFullAccess(actor);
    const ids = await this.repo.listBlockedIds(actor.uid);
    const profiles = await this.repo.getProfilesByIds(ids);
    return ids.map((id) => profiles.get(id)).filter((p): p is SocialProfile => Boolean(p)).map(toProfileSummary);
  }

  async muteUser(actor: SocialActor, targetUserId: string): Promise<void> {
    await this.requireFullAccess(actor);
    if (actor.uid === targetUserId) throw new SocialError(400, 'INVALID_ACTION', 'You cannot mute yourself.');
    await this.repo.mute(actor.uid, targetUserId);
  }

  async unmuteUser(actor: SocialActor, targetUserId: string): Promise<void> {
    await this.requireFullAccess(actor);
    await this.repo.unmute(actor.uid, targetUserId);
  }

  async listMutedUsers(actor: SocialActor) {
    await this.requireFullAccess(actor);
    const ids = await this.repo.listMutedIds(actor.uid);
    const profiles = await this.repo.getProfilesByIds(ids);
    return ids.map((id) => profiles.get(id)).filter((p): p is SocialProfile => Boolean(p)).map(toProfileSummary);
  }

  // ---------------------------------------------------------------------------
  // POSTS, POLLS, LIKES, SAVES, HIDES & COMMENTS
  // (Strictly separate from ULTRA+ content_comments / TMDB reviews)
  // ---------------------------------------------------------------------------

  private canViewerSeePostRecord(
    post: RawSocialPostRecord,
    author: SocialProfile | undefined,
    viewerId: string | null,
    viewerFollowsAuthor: boolean,
    viewerIsMod: boolean
  ): boolean {
    if (viewerId && post.authorId === viewerId) return true;
    if (viewerIsMod) return true;
    if (!author || author.status === 'suspended') return false;
    if (post.moderationStatus !== 'active') return false;
    if (post.visibility === 'private') return false;
    if (post.visibility === 'followers') return Boolean(viewerId && viewerFollowsAuthor);
    return true;
  }

  private async hydratePost(post: RawSocialPostRecord, viewerId: string | null): Promise<SocialPost> {
    const [authorMap, mediaMap, likeCount, commentCount, liked, saved, pollVotes] = await Promise.all([
      this.repo.getProfilesByIds([post.authorId]),
      this.repo.getPostMedia([post.id]),
      this.repo.getPostLikeCount(post.id),
      this.repo.getCommentCount(post.id),
      viewerId ? this.repo.hasLikedPost(post.id, viewerId) : Promise.resolve(false),
      viewerId ? this.repo.hasSavedPost(post.id, viewerId) : Promise.resolve(false),
      post.postType === 'poll' ? this.repo.getPollVotes(post.id) : Promise.resolve([])
    ]);

    const author = authorMap.get(post.authorId);
    const authorSummary = author
      ? toProfileSummary(author)
      : { userId: post.authorId, handle: 'member', displayName: 'ULTRA+ Member', avatarUrl: null, isPrivate: false, status: 'active' as SocialAccountStatus };

    let viewerPollOptionId: string | null = null;
    const pollOptions = post.pollOptions
      ? post.pollOptions.map((opt) => {
          const votes = pollVotes.filter((v) => v.optionId === opt.id);
          if (viewerId && votes.some((v) => v.userId === viewerId)) {
            viewerPollOptionId = opt.id;
          }
          return { id: opt.id, label: opt.label, voteCount: votes.length };
        })
      : null;

    return {
      id: post.id,
      authorId: post.authorId,
      author: authorSummary,
      postType: post.postType,
      body: post.body,
      contentRef: post.contentRef,
      pollQuestion: post.pollQuestion,
      pollOptions,
      pollEndsAt: post.pollEndsAt,
      viewerPollOptionId,
      visibility: post.visibility,
      moderationStatus: post.moderationStatus,
      isEdited: post.isEdited,
      editedAt: post.editedAt,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      media: mediaMap.get(post.id) || [],
      likeCount,
      commentCount,
      viewerHasLiked: liked,
      viewerHasSaved: saved
    };
  }

  async createPost(actor: SocialActor, input: Record<string, unknown>): Promise<SocialPost> {
    await this.requireFullAccess(actor, 'posts');
    const me = await this.requireActiveSocialProfile(actor);

    const postType = SOCIAL_POST_TYPES.includes(input.postType as SocialPostType)
      ? (input.postType as SocialPostType) : 'text';
    if (postType === 'poll') {
      await this.requireFullAccess(actor, 'polls');
    }

    const body = sanitizePlainText(input.body, SOCIAL_LIMITS.postBodyMax, true);
    const visibility = VALID_VISIBILITIES.includes(input.visibility as SocialVisibility)
      ? (input.visibility as SocialVisibility) : me.whoCanSeePosts;
    const contentRef = validateContentRef(input.contentRef);

    let pollQuestion: string | null = null;
    let pollOptions: { id: string; label: string }[] | null = null;
    let pollEndsAt: string | null = null;

    if (postType === 'poll') {
      pollQuestion = sanitizePlainText(input.pollQuestion || body, SOCIAL_LIMITS.pollQuestionMax, false);
      const rawOpts = Array.isArray(input.pollOptions) ? input.pollOptions : [];
      const cleanedOpts = rawOpts
        .map((o) => sanitizePlainText(typeof o === 'string' ? o : (o as any)?.label, SOCIAL_LIMITS.pollOptionLabelMax, false))
        .filter(Boolean)
        .slice(0, SOCIAL_LIMITS.pollOptionMax);
      if (!pollQuestion || cleanedOpts.length < SOCIAL_LIMITS.pollOptionMin) {
        throw new SocialError(400, 'INVALID_POLL', 'Polls require a question and at least 2 options.');
      }
      pollOptions = cleanedOpts.map((label, idx) => ({ id: `opt_${idx + 1}`, label }));
      pollEndsAt = new Date(this.nowMs() + 7 * 24 * 60 * 60 * 1000).toISOString();
    }

    const mediaItems = Array.isArray(input.media) ? input.media : [];
    if (!body && !contentRef && mediaItems.length === 0 && postType !== 'poll') {
      throw new SocialError(400, 'EMPTY_POST', 'Write something, attach media, or reference a title before posting.');
    }

    const post = await this.repo.createPost({
      authorId: actor.uid,
      postType,
      body,
      contentRef,
      pollQuestion,
      pollOptions,
      pollEndsAt,
      visibility,
      moderationStatus: 'active'
    });

    for (const m of mediaItems.slice(0, 4)) {
      if (m && typeof m === 'object' && typeof (m as any).storagePath === 'string') {
        const sp = String((m as any).storagePath);
        if (!sp.startsWith(`${actor.uid}/`)) {
          throw new SocialError(403, 'INVALID_MEDIA_OWNER', 'Media path does not belong to this account.');
        }
        await this.repo.addPostMedia({
          postId: post.id,
          ownerId: actor.uid,
          storagePath: sp,
          mimeType: String((m as any).mimeType || 'image/jpeg'),
          byteSize: Math.max(1, Math.min(SOCIAL_LIMITS.postImageMaxBytes, Number((m as any).byteSize || 1))),
          altText: sanitizePlainText((m as any).altText, 300, false)
        });
      }
    }

    // Mention notifications respecting privacy & blocks
    const mentions = extractMentions(body);
    for (const handle of mentions) {
      const target = await this.repo.getProfileByHandle(handle);
      if (!target || target.userId === actor.uid) continue;
      if (await this.repo.isBlockedEitherWay(actor.uid, target.userId)) continue;
      if (target.whoCanMention === 'nobody') continue;
      if (target.whoCanMention === 'followers' && !(await this.repo.isFollowing(actor.uid, target.userId))) continue;
      if (post.visibility === 'private') continue;
      if (post.visibility === 'followers' && !(await this.repo.isFollowing(target.userId, actor.uid))) continue;
      await this.notify(target, actor.uid, 'mention', 'post', post.id, `@${me.handle} mentioned you in a post.`, `mention:${post.id}:${actor.uid}`);
    }

    return this.hydratePost(post, actor.uid);
  }

  async getPostById(actor: SocialActor | null, postId: string): Promise<SocialPost> {
    const status = await this.getEffectiveStatusForActor(actor);
    const post = await this.repo.getPost(postId);
    if (!post) throw new SocialError(404, 'POST_NOT_FOUND', 'Post not found.');

    const author = await this.repo.getProfile(post.authorId);
    const isMod = this.isModeratorRole(status.userRole);
    const viewerFollows = actor && actor.uid !== post.authorId ? await this.repo.isFollowing(actor.uid, post.authorId) : false;

    if (actor && actor.uid !== post.authorId && !isMod) {
      if (await this.repo.isBlockedEitherWay(actor.uid, post.authorId)) {
        throw new SocialError(404, 'POST_NOT_FOUND', 'Post not found.');
      }
    }

    if (!this.canViewerSeePostRecord(post, author || undefined, actor?.uid ?? null, viewerFollows, isMod)) {
      throw new SocialError(403, 'POST_PRIVATE', 'You do not have permission to view this post.');
    }

    return this.hydratePost(post, actor?.uid ?? null);
  }

  async listFeed(
    actor: SocialActor | null,
    options: { tab?: string; handle?: string; limit?: number; before?: string }
  ): Promise<{ items: SocialPost[]; nextCursor: string | null }> {
    const status = await this.getEffectiveStatusForActor(actor);
    const isMod = this.isModeratorRole(status.userRole);
    const tab = options.tab || 'home';
    const limit = Math.max(1, Math.min(SOCIAL_LIMITS.maxFeedPageSize, options.limit || SOCIAL_LIMITS.defaultFeedPageSize));
    const beforeIso = options.before && isValidIsoUtcTimestamp(options.before) ? options.before : undefined;

    if (tab === 'saved') {
      if (!actor) throw new SocialError(401, 'AUTH_REQUIRED', 'Sign in to view saved posts.');
      const savedIds = await this.repo.getSavedPostIds(actor.uid);
      const result: SocialPost[] = [];
      for (const id of savedIds.slice(0, limit)) {
        try {
          result.push(await this.getPostById(actor, id));
        } catch {
          // Skip deleted/private/blocked posts silently
        }
      }
      return { items: result, nextCursor: null };
    }

    if (options.handle) {
      const target = await this.repo.getProfileByHandle(normalizeHandle(options.handle));
      if (!target) throw new SocialError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
      if (actor && actor.uid !== target.userId && !isMod && await this.repo.isBlockedEitherWay(actor.uid, target.userId)) {
        throw new SocialError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
      }
      const viewerFollows = actor && actor.uid !== target.userId ? await this.repo.isFollowing(actor.uid, target.userId) : false;
      const raw = await this.repo.listPosts({ authorId: target.userId, limit: limit * 2, beforeIso });
      const visible = raw.filter((p) => this.canViewerSeePostRecord(p, target, actor?.uid ?? null, viewerFollows, isMod)).slice(0, limit);
      const items = await Promise.all(visible.map((p) => this.hydratePost(p, actor?.uid ?? null)));
      return { items, nextCursor: visible.length === limit ? visible[visible.length - 1].createdAt : null };
    }

    if (!status.canAccessFullSocial) {
      throw new SocialError(403, 'SOCIAL_ACCESS_RESTRICTED', 'ULTRA+ Social feed is currently restricted.');
    }

    const [rawPosts, followingIds, blockedIds, mutedIds, hiddenIds] = await Promise.all([
      this.repo.listPosts({ limit: Math.min(100, limit * 3), beforeIso }),
      actor ? this.repo.getFollowingIds(actor.uid) : Promise.resolve([]),
      actor ? this.repo.listAllBlockPairsInvolving(actor.uid) : Promise.resolve(new Set<string>()),
      actor ? this.repo.listMutedIds(actor.uid) : Promise.resolve([]),
      actor ? this.repo.getHiddenPostIds(actor.uid) : Promise.resolve(new Set<string>())
    ]);

    const followingSet = new Set(followingIds);
    const mutedSet = new Set(mutedIds);
    const authors = await this.repo.getProfilesByIds(rawPosts.map((p) => p.authorId));

    const filtered = rawPosts.filter((p) => {
      if (actor && hiddenIds.has(p.id)) return false;
      if (blockedIds.has(p.authorId)) return false;
      if (mutedSet.has(p.authorId) && p.authorId !== actor?.uid) return false;
      const author = authors.get(p.authorId);
      if (!this.canViewerSeePostRecord(p, author, actor?.uid ?? null, followingSet.has(p.authorId), isMod)) return false;
      if (tab === 'following') {
        if (!actor) return false;
        return p.authorId === actor.uid || followingSet.has(p.authorId);
      }
      if (tab === 'discover' || tab === 'trending') {
        return p.visibility === 'public';
      }
      return true;
    });

    const sliced = filtered.slice(0, limit);
    const items = await Promise.all(sliced.map((p) => this.hydratePost(p, actor?.uid ?? null)));
    if (tab === 'trending') {
      items.sort((a, b) => (b.likeCount * 2 + b.commentCount * 3) - (a.likeCount * 2 + a.commentCount * 3));
    }
    return { items, nextCursor: sliced.length === limit ? sliced[sliced.length - 1].createdAt : null };
  }

  async editPost(actor: SocialActor, postId: string, input: Record<string, unknown>): Promise<SocialPost> {
    await this.requireFullAccess(actor, 'posts');
    await this.requireActiveSocialProfile(actor);
    const existing = await this.repo.getPost(postId);
    if (!existing) throw new SocialError(404, 'POST_NOT_FOUND', 'Post not found.');
    if (existing.authorId !== actor.uid) throw new SocialError(403, 'FORBIDDEN', 'You can only edit your own posts.');

    const patch: Partial<Pick<RawSocialPostRecord, 'body' | 'visibility' | 'contentRef' | 'isEdited' | 'editedAt'>> = {
      isEdited: true,
      editedAt: this.nowIso()
    };
    if (input.body !== undefined) {
      patch.body = sanitizePlainText(input.body, SOCIAL_LIMITS.postBodyMax, true);
    }
    if (VALID_VISIBILITIES.includes(input.visibility as SocialVisibility)) {
      patch.visibility = input.visibility as SocialVisibility;
    }
    if (input.contentRef !== undefined) {
      patch.contentRef = input.contentRef === null ? null : validateContentRef(input.contentRef);
    }

    const updated = await this.repo.updatePost(postId, patch);
    if (!updated) throw new SocialError(404, 'POST_NOT_FOUND', 'Post not found.');
    return this.hydratePost(updated, actor.uid);
  }

  async deletePost(actor: SocialActor, postId: string): Promise<void> {
    await this.requireFullAccess(actor);
    const existing = await this.repo.getPost(postId);
    if (!existing) throw new SocialError(404, 'POST_NOT_FOUND', 'Post not found.');
    const { role } = await this.resolveRole(actor);
    if (existing.authorId !== actor.uid && !this.isModeratorRole(role)) {
      throw new SocialError(403, 'FORBIDDEN', 'You can only delete your own posts.');
    }
    await this.repo.deletePost(postId);
  }

  async togglePostLike(actor: SocialActor, postId: string, liked: boolean): Promise<{ likeCount: number; viewerHasLiked: boolean }> {
    await this.requireFullAccess(actor, 'likes');
    const me = await this.requireActiveSocialProfile(actor);
    const post = await this.getPostById(actor, postId);
    await this.repo.setPostLike(postId, actor.uid, liked);
    if (liked && post.authorId !== actor.uid) {
      const author = await this.repo.getProfile(post.authorId);
      if (author) {
        await this.notify(author, actor.uid, 'post_like', 'post', postId, `@${me.handle} liked your post.`, `like:${postId}:${actor.uid}`);
      }
    }
    return { likeCount: await this.repo.getPostLikeCount(postId), viewerHasLiked: liked };
  }

  async togglePostSave(actor: SocialActor, postId: string, saved: boolean): Promise<{ viewerHasSaved: boolean }> {
    await this.requireFullAccess(actor, 'saves');
    await this.requireActiveSocialProfile(actor, true);
    await this.getPostById(actor, postId);
    await this.repo.setPostSave(postId, actor.uid, saved);
    return { viewerHasSaved: saved };
  }

  async hidePost(actor: SocialActor, postId: string): Promise<void> {
    await this.requireFullAccess(actor);
    await this.repo.hidePost(postId, actor.uid);
  }

  async votePoll(actor: SocialActor, postId: string, optionId: string): Promise<SocialPost> {
    await this.requireFullAccess(actor, 'polls');
    await this.requireActiveSocialProfile(actor);
    const post = await this.getPostById(actor, postId);
    if (post.postType !== 'poll' || !post.pollOptions) {
      throw new SocialError(400, 'NOT_A_POLL', 'This post is not a poll.');
    }
    if (post.pollEndsAt && Date.parse(post.pollEndsAt) <= this.nowMs()) {
      throw new SocialError(400, 'POLL_ENDED', 'This poll has ended.');
    }
    if (!post.pollOptions.some((o) => o.id === optionId)) {
      throw new SocialError(400, 'INVALID_OPTION', 'Invalid poll option.');
    }
    await this.repo.castPollVote(postId, actor.uid, optionId);
    return this.getPostById(actor, postId);
  }

  // Comments (strictly separate from content_comments)
  async listComments(actor: SocialActor | null, postId: string): Promise<SocialComment[]> {
    const status = await this.getEffectiveStatusForActor(actor);
    const isMod = this.isModeratorRole(status.userRole);
    // Validate viewer can see parent post
    await this.getPostById(actor, postId);

    const [raw, blockedIds, hiddenIds] = await Promise.all([
      this.repo.listCommentsByPost(postId),
      actor ? this.repo.listAllBlockPairsInvolving(actor.uid) : Promise.resolve(new Set<string>()),
      actor ? this.repo.getHiddenCommentIds(actor.uid) : Promise.resolve(new Set<string>())
    ]);
    const visible = raw.filter((c) => {
      if (actor && hiddenIds.has(c.id)) return false;
      if (!isMod && blockedIds.has(c.authorId)) return false;
      if (!isMod && c.moderationStatus !== 'active' && c.authorId !== actor?.uid) return false;
      return true;
    });
    const authors = await this.repo.getProfilesByIds(visible.map((c) => c.authorId));

    return Promise.all(visible.map(async (c) => {
      const [likeCount, liked] = await Promise.all([
        this.repo.getCommentLikeCount(c.id),
        actor ? this.repo.hasLikedComment(c.id, actor.uid) : Promise.resolve(false)
      ]);
      const author = authors.get(c.authorId);
      return {
        id: c.id,
        postId: c.postId,
        authorId: c.authorId,
        author: author ? toProfileSummary(author) : { userId: c.authorId, handle: 'member', displayName: 'ULTRA+ Member', avatarUrl: null, isPrivate: false, status: 'active' },
        parentCommentId: c.parentCommentId,
        body: c.body,
        moderationStatus: c.moderationStatus,
        isEdited: c.isEdited,
        editedAt: c.editedAt,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        likeCount,
        viewerHasLiked: liked
      };
    }));
  }

  async addComment(actor: SocialActor, postId: string, bodyRaw: unknown, parentCommentId?: string | null): Promise<SocialComment> {
    await this.requireFullAccess(actor, 'comments');
    const me = await this.requireActiveSocialProfile(actor);
    const post = await this.getPostById(actor, postId);
    const body = sanitizePlainText(bodyRaw, SOCIAL_LIMITS.commentBodyMax, true);
    if (!body) throw new SocialError(400, 'EMPTY_COMMENT', 'Comment cannot be empty.');

    let resolvedParent: string | null = null;
    let parentAuthorId: string | null = null;
    if (parentCommentId) {
      const parent = await this.repo.getComment(parentCommentId);
      if (!parent || parent.postId !== postId) throw new SocialError(404, 'PARENT_NOT_FOUND', 'Parent comment not found.');
      // Flatten depth at 2 levels max
      resolvedParent = parent.parentCommentId ? parent.parentCommentId : parent.id;
      parentAuthorId = parent.authorId;
    }

    const created = await this.repo.createComment({
      postId,
      authorId: actor.uid,
      parentCommentId: resolvedParent,
      body,
      moderationStatus: 'active'
    });

    if (parentAuthorId && parentAuthorId !== actor.uid && !(await this.repo.isBlockedEitherWay(actor.uid, parentAuthorId))) {
      const parentAuthor = await this.repo.getProfile(parentAuthorId);
      if (parentAuthor) {
        await this.notify(parentAuthor, actor.uid, 'comment_reply', 'comment', created.id, `@${me.handle} replied to your comment.`, `reply:${created.id}`);
      }
    } else if (post.authorId !== actor.uid && !(await this.repo.isBlockedEitherWay(actor.uid, post.authorId))) {
      const postAuthor = await this.repo.getProfile(post.authorId);
      if (postAuthor) {
        await this.notify(postAuthor, actor.uid, 'comment', 'post', postId, `@${me.handle} commented on your post.`, `comment:${created.id}`);
      }
    }

    return {
      id: created.id,
      postId: created.postId,
      authorId: created.authorId,
      author: toProfileSummary(me),
      parentCommentId: created.parentCommentId,
      body: created.body,
      moderationStatus: created.moderationStatus,
      isEdited: created.isEdited,
      editedAt: created.editedAt,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
      likeCount: 0,
      viewerHasLiked: false
    };
  }

  async editComment(actor: SocialActor, commentId: string, bodyRaw: unknown): Promise<RawSocialCommentRecord> {
    await this.requireFullAccess(actor, 'comments');
    await this.requireActiveSocialProfile(actor);
    const existing = await this.repo.getComment(commentId);
    if (!existing) throw new SocialError(404, 'COMMENT_NOT_FOUND', 'Comment not found.');
    if (existing.authorId !== actor.uid) throw new SocialError(403, 'FORBIDDEN', 'You can only edit your own comments.');
    const body = sanitizePlainText(bodyRaw, SOCIAL_LIMITS.commentBodyMax, true);
    if (!body) throw new SocialError(400, 'EMPTY_COMMENT', 'Comment cannot be empty.');
    const updated = await this.repo.updateComment(commentId, { body, isEdited: true, editedAt: this.nowIso() });
    if (!updated) throw new SocialError(404, 'COMMENT_NOT_FOUND', 'Comment not found.');
    return updated;
  }

  async deleteComment(actor: SocialActor, commentId: string): Promise<void> {
    await this.requireFullAccess(actor);
    const existing = await this.repo.getComment(commentId);
    if (!existing) throw new SocialError(404, 'COMMENT_NOT_FOUND', 'Comment not found.');
    const { role } = await this.resolveRole(actor);
    if (existing.authorId !== actor.uid && !this.isModeratorRole(role)) {
      throw new SocialError(403, 'FORBIDDEN', 'You can only delete your own comments.');
    }
    await this.repo.deleteComment(commentId);
  }

  async toggleCommentLike(actor: SocialActor, commentId: string, liked: boolean) {
    await this.requireFullAccess(actor, 'likes');
    const c = await this.repo.getComment(commentId);
    if (!c) throw new SocialError(404, 'COMMENT_NOT_FOUND', 'Comment not found.');
    await this.getPostById(actor, c.postId);
    await this.repo.setCommentLike(commentId, actor.uid, liked);
    return { likeCount: await this.repo.getCommentLikeCount(commentId), viewerHasLiked: liked };
  }

  async hideComment(actor: SocialActor, commentId: string): Promise<void> {
    await this.requireFullAccess(actor);
    await this.repo.hideComment(commentId, actor.uid);
  }

  // ---------------------------------------------------------------------------
  // STORIES (Exact 24-hour server-side expiration)
  // ---------------------------------------------------------------------------

  private canViewerSeeStory(
    story: RawSocialStoryRecord,
    author: SocialProfile | undefined,
    viewerId: string | null,
    viewerFollowsAuthor: boolean,
    viewerIsMod: boolean
  ): boolean {
    if (viewerIsMod) return true;
    // Strict server-side 24h expiration check
    if (Date.parse(story.expiresAt) <= this.nowMs()) return false;
    if (story.moderationStatus !== 'active') return false;
    if (viewerId && story.authorId === viewerId) return true;
    if (!author || author.status === 'suspended') return false;
    if (story.visibility === 'private') return false;
    if (story.visibility === 'followers') return Boolean(viewerId && viewerFollowsAuthor);
    return true;
  }

  private async hydrateStory(story: RawSocialStoryRecord, viewerId: string | null): Promise<SocialStory> {
    const [authorMap, media, viewCount, viewed, reaction, replies] = await Promise.all([
      this.repo.getProfilesByIds([story.authorId]),
      this.repo.getStoryMedia(story.id),
      this.repo.getStoryViewCount(story.id),
      viewerId ? this.repo.hasViewedStory(story.id, viewerId) : Promise.resolve(false),
      viewerId ? this.repo.getStoryReaction(story.id, viewerId) : Promise.resolve(null),
      this.repo.getStoryReplies(story.id)
    ]);

    let mediaUrl: string | null = null;
    if (media) {
      mediaUrl = await this.repo.getSignedMediaUrl('social-story-media', media.storagePath, 900);
    }

    const author = authorMap.get(story.authorId);
    return {
      id: story.id,
      authorId: story.authorId,
      author: author ? toProfileSummary(author) : { userId: story.authorId, handle: 'member', displayName: 'ULTRA+ Member', avatarUrl: null, isPrivate: false, status: 'active' },
      storyType: story.storyType,
      caption: story.caption,
      backgroundStyle: story.backgroundStyle,
      visibility: story.visibility,
      moderationStatus: story.moderationStatus,
      mediaUrl,
      mediaMimeType: media?.mimeType ?? null,
      createdAt: story.createdAt,
      expiresAt: story.expiresAt,
      viewCount,
      viewerHasViewed: viewed,
      viewerReaction: reaction,
      replyCount: replies.length
    };
  }

  async createStory(actor: SocialActor, input: Record<string, unknown>): Promise<SocialStory> {
    await this.requireFullAccess(actor, 'stories');
    const me = await this.requireActiveSocialProfile(actor);

    const storyType: SocialStoryType = input.storyType === 'image' || input.storyType === 'video' ? input.storyType : 'text';
    const caption = sanitizePlainText(input.caption, SOCIAL_LIMITS.storyCaptionMax, true);
    const backgroundStyle = sanitizePlainText(input.backgroundStyle || 'obsidian', 64, false) || 'obsidian';
    const visibility = VALID_VISIBILITIES.includes(input.visibility as SocialVisibility)
      ? (input.visibility as SocialVisibility) : me.whoCanSeeStories;

    if (storyType === 'text' && !caption) {
      throw new SocialError(400, 'EMPTY_STORY', 'Text stories require a caption.');
    }
    if ((storyType === 'image' || storyType === 'video') && (!input.storagePath || typeof input.storagePath !== 'string')) {
      throw new SocialError(400, 'MISSING_STORY_MEDIA', 'Image and video stories require uploaded media.');
    }

    // Server clock strictly dictates created_at and expires_at = +24h
    const story = await this.repo.createStory(
      {
        authorId: actor.uid,
        storyType,
        caption,
        backgroundStyle,
        visibility,
        moderationStatus: 'active'
      },
      this.nowIso()
    );

    if (typeof input.storagePath === 'string' && input.storagePath.trim()) {
      const sp = input.storagePath.trim();
      if (!sp.startsWith(`${actor.uid}/`)) {
        await this.repo.deleteStory(story.id);
        throw new SocialError(403, 'INVALID_MEDIA_OWNER', 'Story media does not belong to this account.');
      }
      await this.repo.addStoryMedia({
        storyId: story.id,
        ownerId: actor.uid,
        storagePath: sp,
        mimeType: String(input.mimeType || (storyType === 'video' ? 'video/mp4' : 'image/jpeg')),
        byteSize: Math.max(1, Math.min(SOCIAL_LIMITS.storyMediaMaxBytes, Number(input.byteSize || 1))),
        durationSeconds: typeof input.durationSeconds === 'number' ? Math.min(60, Math.max(1, input.durationSeconds)) : null
      });
    }

    return this.hydrateStory(story, actor.uid);
  }

  async listActiveStories(actor: SocialActor, authorHandle?: string): Promise<SocialStory[]> {
    const status = await this.requireFullAccess(actor, 'stories');
    const isMod = this.isModeratorRole(status.userRole);
    const nowIso = this.nowIso();

    let authorFilter: string | undefined;
    if (authorHandle) {
      const target = await this.repo.getProfileByHandle(normalizeHandle(authorHandle));
      if (!target) return [];
      if (target.userId !== actor.uid && !isMod && await this.repo.isBlockedEitherWay(actor.uid, target.userId)) {
        return [];
      }
      authorFilter = target.userId;
    }

    const [raw, followingIds, blockedIds, storyMutedIds] = await Promise.all([
      this.repo.listActiveStories(nowIso, authorFilter),
      this.repo.getFollowingIds(actor.uid),
      this.repo.listAllBlockPairsInvolving(actor.uid),
      this.repo.listStoryMutedIds(actor.uid)
    ]);

    const followingSet = new Set(followingIds);
    const mutedSet = new Set(storyMutedIds);
    const authors = await this.repo.getProfilesByIds(raw.map((s) => s.authorId));

    const visible = raw.filter((s) => {
      if (blockedIds.has(s.authorId)) return false;
      if (!authorFilter && mutedSet.has(s.authorId) && s.authorId !== actor.uid) return false;
      return this.canViewerSeeStory(s, authors.get(s.authorId), actor.uid, followingSet.has(s.authorId), isMod);
    });

    return Promise.all(visible.map((s) => this.hydrateStory(s, actor.uid)));
  }

  async viewStory(actor: SocialActor, storyId: string): Promise<SocialStory> {
    const status = await this.requireFullAccess(actor, 'stories');
    const isMod = this.isModeratorRole(status.userRole);
    const story = await this.repo.getStory(storyId);
    if (!story) throw new SocialError(404, 'STORY_NOT_FOUND', 'Story not found or expired.');
    if (Date.parse(story.expiresAt) <= this.nowMs() && !isMod) {
      throw new SocialError(410, 'STORY_EXPIRED', 'This Story has expired after 24 hours.');
    }
    if (story.authorId !== actor.uid && !isMod && await this.repo.isBlockedEitherWay(actor.uid, story.authorId)) {
      throw new SocialError(404, 'STORY_NOT_FOUND', 'Story not found.');
    }
    const author = await this.repo.getProfile(story.authorId);
    const follows = story.authorId !== actor.uid ? await this.repo.isFollowing(actor.uid, story.authorId) : false;
    if (!this.canViewerSeeStory(story, author || undefined, actor.uid, follows, isMod)) {
      throw new SocialError(403, 'STORY_PRIVATE', 'You do not have permission to view this Story.');
    }
    if (story.authorId !== actor.uid && Date.parse(story.expiresAt) > this.nowMs()) {
      await this.repo.recordStoryView(story.id, actor.uid);
    }
    return this.hydrateStory(story, actor.uid);
  }

  async reactToStory(actor: SocialActor, storyId: string, reaction: SocialStoryReaction | null): Promise<{ viewerReaction: SocialStoryReaction | null }> {
    const me = await this.requireActiveSocialProfile(actor);
    if (reaction !== null && !VALID_STORY_REACTIONS.includes(reaction)) {
      throw new SocialError(400, 'INVALID_REACTION', 'Unsupported reaction.');
    }
    const story = await this.viewStory(actor, storyId);
    await this.repo.setStoryReaction(storyId, actor.uid, reaction);
    if (reaction && story.authorId !== actor.uid) {
      const author = await this.repo.getProfile(story.authorId);
      if (author) {
        await this.notify(author, actor.uid, 'story_reaction', 'story', storyId, `@${me.handle} reacted to your Story.`, `story_react:${storyId}:${actor.uid}`);
      }
    }
    return { viewerReaction: reaction };
  }

  async replyToStory(actor: SocialActor, storyId: string, bodyRaw: unknown) {
    const me = await this.requireActiveSocialProfile(actor);
    const body = sanitizePlainText(bodyRaw, SOCIAL_LIMITS.storyCaptionMax, true);
    if (!body) throw new SocialError(400, 'EMPTY_REPLY', 'Reply cannot be empty.');
    const story = await this.viewStory(actor, storyId);
    const reply = await this.repo.addStoryReply(storyId, actor.uid, body);
    if (story.authorId !== actor.uid) {
      const author = await this.repo.getProfile(story.authorId);
      if (author) {
        await this.notify(author, actor.uid, 'story_reply', 'story', storyId, `@${me.handle} replied to your Story.`, `story_reply:${reply.id}`);
      }
    }
    return reply;
  }

  async deleteStory(actor: SocialActor, storyId: string): Promise<void> {
    await this.requireFullAccess(actor);
    const story = await this.repo.getStory(storyId);
    if (!story) throw new SocialError(404, 'STORY_NOT_FOUND', 'Story not found.');
    const { role } = await this.resolveRole(actor);
    if (story.authorId !== actor.uid && !this.isModeratorRole(role)) {
      throw new SocialError(403, 'FORBIDDEN', 'You can only delete your own Stories.');
    }
    await this.repo.deleteStory(storyId);
  }

  async setStoryMute(actor: SocialActor, targetUserId: string, muted: boolean): Promise<void> {
    await this.requireFullAccess(actor);
    await this.repo.setStoryMute(actor.uid, targetUserId, muted);
  }

  // ---------------------------------------------------------------------------
  // DISCOVERY & SEARCH (Respects privacy & blocks)
  // ---------------------------------------------------------------------------

  async discover(actor: SocialActor | null, queryRaw?: string) {
    const status = await this.getEffectiveStatusForActor(actor);
    if (!status.canAccessFullSocial) {
      throw new SocialError(403, 'SOCIAL_ACCESS_RESTRICTED', 'Discovery is currently restricted.');
    }
    if (!status.featureFlags.discovery && !this.isModeratorRole(status.userRole)) {
      throw new SocialError(403, 'FEATURE_DISABLED', 'Discovery is currently disabled.');
    }

    const q = sanitizePlainText(queryRaw || '', 80, false).toLowerCase();
    const [allProfiles, blockedIds, followingIds, postFeed] = await Promise.all([
      this.repo.listProfiles(q || undefined, 40),
      actor ? this.repo.listAllBlockPairsInvolving(actor.uid) : Promise.resolve(new Set<string>()),
      actor ? this.repo.getFollowingIds(actor.uid) : Promise.resolve([]),
      this.listFeed(actor, { tab: 'trending', limit: 20 })
    ]);

    const followingSet = new Set(followingIds);
    const people = allProfiles
      .filter((p) => {
        if (actor && p.userId === actor.uid) return false;
        if (blockedIds.has(p.userId)) return false;
        if (p.status !== 'active') return false;
        if (!q && !p.discoverable) return false;
        if (p.whoCanFind === 'nobody') return false;
        if (p.whoCanFind === 'followers' && !followingSet.has(p.userId)) return false;
        return true;
      })
      .map((p) => ({
        ...toProfileSummary(p),
        bio: p.bio,
        viewerIsFollowing: followingSet.has(p.userId)
      }));

    const posts = q
      ? postFeed.items.filter((p) =>
          p.body.toLowerCase().includes(q) ||
          p.author.handle.toLowerCase().includes(q) ||
          (p.contentRef?.title || '').toLowerCase().includes(q)
        )
      : postFeed.items;

    return { people, posts };
  }

  // ---------------------------------------------------------------------------
  // PRIVATE 1:1 DIRECT MESSAGING (Strict membership & block enforcement)
  // ---------------------------------------------------------------------------

  async startOrGetConversation(actor: SocialActor, targetUserId: string): Promise<SocialConversation> {
    await this.requireFullAccess(actor, 'messaging');
    await this.requireActiveSocialProfile(actor);
    if (actor.uid === targetUserId) throw new SocialError(400, 'INVALID_ACTION', 'Cannot message yourself.');

    const target = await this.repo.getProfile(targetUserId);
    if (!target || target.status === 'suspended') throw new SocialError(404, 'PROFILE_NOT_FOUND', 'Recipient not found.');
    if (await this.repo.isBlockedEitherWay(actor.uid, targetUserId)) {
      throw new SocialError(403, 'BLOCKED', 'You cannot message this account.');
    }

    const follows = await this.repo.isFollowing(targetUserId, actor.uid); // target follows actor -> active inbox
    if (target.whoCanMessage === 'nobody') {
      throw new SocialError(403, 'MESSAGING_DISABLED', 'This user is not accepting messages.');
    }
    const recipientStatus: 'active' | 'request' =
      target.whoCanMessage === 'everyone' || follows ? 'active' : 'request';

    const conv = await this.repo.getOrCreateDirectConversation(actor.uid, targetUserId, recipientStatus);
    const unread = await this.repo.getUnreadMessageCount(conv.id, actor.uid);
    const meMem = await this.repo.getConversationMember(conv.id, actor.uid);
    return {
      id: conv.id,
      peer: toProfileSummary(target),
      membershipStatus: meMem?.membershipStatus || 'active',
      muted: meMem?.muted || false,
      lastMessageAt: conv.lastMessageAt,
      lastMessagePreview: conv.lastMessagePreview,
      unreadCount: unread
    };
  }

  async listConversations(actor: SocialActor): Promise<SocialConversation[]> {
    await this.requireFullAccess(actor, 'messaging');
    const memberships = await this.repo.listConversationsForUser(actor.uid);
    const blockedIds = await this.repo.listAllBlockPairsInvolving(actor.uid);
    const result: SocialConversation[] = [];

    for (const m of memberships) {
      const members = await this.repo.getConversationMembers(m.conversationId);
      const peerMem = members.find((x) => x.userId !== actor.uid);
      if (!peerMem || blockedIds.has(peerMem.userId)) continue;
      const [conv, peerProfile, unread] = await Promise.all([
        this.repo.getConversation(m.conversationId),
        this.repo.getProfile(peerMem.userId),
        this.repo.getUnreadMessageCount(m.conversationId, actor.uid)
      ]);
      if (!conv || !peerProfile) continue;
      result.push({
        id: conv.id,
        peer: toProfileSummary(peerProfile),
        membershipStatus: m.membershipStatus,
        muted: m.muted,
        lastMessageAt: conv.lastMessageAt,
        lastMessagePreview: conv.lastMessagePreview,
        unreadCount: unread
      });
    }

    return result.sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
  }

  private async requireConversationParticipant(actor: SocialActor, conversationId: string) {
    const member = await this.repo.getConversationMember(conversationId, actor.uid);
    if (!member || member.membershipStatus === 'left' || member.membershipStatus === 'declined') {
      throw new SocialError(403, 'FORBIDDEN', 'You do not have access to this conversation.');
    }
    const members = await this.repo.getConversationMembers(conversationId);
    const peer = members.find((x) => x.userId !== actor.uid);
    if (peer && await this.repo.isBlockedEitherWay(actor.uid, peer.userId)) {
      throw new SocialError(403, 'BLOCKED', 'This conversation is unavailable due to a block.');
    }
    return { member, peer };
  }

  async listMessages(actor: SocialActor, conversationId: string): Promise<SocialMessage[]> {
    await this.requireFullAccess(actor, 'messaging');
    await this.requireConversationParticipant(actor, conversationId);
    await this.repo.markConversationRead(conversationId, actor.uid, this.nowIso());
    return this.repo.listMessages(conversationId, 100);
  }

  async sendMessage(actor: SocialActor, conversationId: string, bodyRaw: unknown): Promise<SocialMessage> {
    await this.requireFullAccess(actor, 'messaging');
    const me = await this.requireActiveSocialProfile(actor);
    const { peer } = await this.requireConversationParticipant(actor, conversationId);
    const body = sanitizePlainText(bodyRaw, SOCIAL_LIMITS.messageBodyMax, true);
    if (!body) throw new SocialError(400, 'EMPTY_MESSAGE', 'Message cannot be empty.');

    const msg = await this.repo.createMessage(conversationId, actor.uid, body);
    if (peer) {
      const peerProfile = await this.repo.getProfile(peer.userId);
      if (peerProfile && !peer.muted) {
        await this.notify(peerProfile, actor.uid, 'message', 'conversation', conversationId, `New message from @${me.handle}`, `msg:${conversationId}:${msg.id}`);
      }
    }
    return msg;
  }

  async respondToMessageRequest(actor: SocialActor, conversationId: string, decision: 'accept' | 'decline'): Promise<void> {
    await this.requireFullAccess(actor, 'messaging');
    const { member } = await this.requireConversationParticipant(actor, conversationId);
    if (member.membershipStatus !== 'request') {
      throw new SocialError(400, 'NOT_A_REQUEST', 'This conversation is not a pending message request.');
    }
    await this.repo.updateConversationMember(conversationId, actor.uid, {
      membershipStatus: decision === 'accept' ? 'active' : 'declined'
    });
  }

  // ---------------------------------------------------------------------------
  // VOICE & VIDEO CALLING (Authenticated WebRTC signaling + participant guard)
  // ---------------------------------------------------------------------------

  async startCall(actor: SocialActor, calleeId: string, callType: SocialCallType): Promise<SocialCallSession> {
    await this.requireFullAccess(actor, callType === 'video' ? 'video_calls' : 'voice_calls');
    const me = await this.requireActiveSocialProfile(actor);
    if (actor.uid === calleeId) throw new SocialError(400, 'INVALID_ACTION', 'Cannot call yourself.');

    const callee = await this.repo.getProfile(calleeId);
    if (!callee || callee.status === 'suspended') throw new SocialError(404, 'PROFILE_NOT_FOUND', 'User not found.');
    if (await this.repo.isBlockedEitherWay(actor.uid, calleeId)) {
      throw new SocialError(403, 'BLOCKED', 'You cannot call this account.');
    }
    if (callee.whoCanCall === 'nobody') {
      throw new SocialError(403, 'CALLS_DISABLED', 'This user is not accepting calls.');
    }
    if (callee.whoCanCall === 'followers' && !(await this.repo.isFollowing(calleeId, actor.uid))) {
      throw new SocialError(403, 'CALLS_FOLLOWERS_ONLY', 'Only people this user follows can call them.');
    }

    const raw = await this.repo.createCall(actor.uid, calleeId, callType);
    await this.notify(callee, actor.uid, 'incoming_call', 'call', raw.id, `Incoming ${callType} call from @${me.handle}`, `call_in:${raw.id}`);
    return this.hydrateCall(raw);
  }

  private async hydrateCall(raw: { id: string; callerId: string; calleeId: string; callType: SocialCallType; status: SocialCallSession['status']; startedAt: string; connectedAt: string | null; endedAt: string | null; durationSeconds: number; endReason: string | null }): Promise<SocialCallSession> {
    const map = await this.repo.getProfilesByIds([raw.callerId, raw.calleeId]);
    const fallback = (id: string) => ({ userId: id, handle: 'member', displayName: 'ULTRA+ Member', avatarUrl: null, isPrivate: false, status: 'active' as SocialAccountStatus });
    return {
      ...raw,
      caller: map.get(raw.callerId) ? toProfileSummary(map.get(raw.callerId)!) : fallback(raw.callerId),
      callee: map.get(raw.calleeId) ? toProfileSummary(map.get(raw.calleeId)!) : fallback(raw.calleeId)
    };
  }

  private async requireCallParticipant(actor: SocialActor, callId: string) {
    const call = await this.repo.getCall(callId);
    if (!call) throw new SocialError(404, 'CALL_NOT_FOUND', 'Call session not found.');
    if (call.callerId !== actor.uid && call.calleeId !== actor.uid) {
      await this.repo.addSecurityEvent({ eventType: 'unauthorized_call_access', severity: 'high', userId: actor.uid, detail: `Attempted access to call ${callId}` });
      throw new SocialError(403, 'FORBIDDEN', 'You are not a participant in this call.');
    }
    if (await this.repo.isBlockedEitherWay(call.callerId, call.calleeId)) {
      throw new SocialError(403, 'BLOCKED', 'This call is unavailable due to a block.');
    }
    return call;
  }

  async listCalls(actor: SocialActor): Promise<SocialCallSession[]> {
    await this.requireFullAccess(actor);
    const list = await this.repo.listCallsForUser(actor.uid, 30);
    return Promise.all(list.map((c) => this.hydrateCall(c)));
  }

  async updateCallState(actor: SocialActor, callId: string, action: 'accept' | 'decline' | 'end' | 'miss'): Promise<SocialCallSession> {
    await this.requireFullAccess(actor);
    const call = await this.requireCallParticipant(actor, callId);
    const nowIso = this.nowIso();

    if (action === 'accept') {
      if (call.calleeId !== actor.uid) throw new SocialError(403, 'FORBIDDEN', 'Only the recipient can accept a call.');
      if (call.status !== 'ringing' && call.status !== 'connecting') throw new SocialError(400, 'INVALID_STATE', 'Call is no longer ringing.');
      const updated = await this.repo.updateCall(callId, { status: 'connected', connectedAt: nowIso });
      return this.hydrateCall(updated!);
    }
    if (action === 'decline') {
      if (call.calleeId !== actor.uid) throw new SocialError(403, 'FORBIDDEN', 'Only the recipient can decline a call.');
      const updated = await this.repo.updateCall(callId, { status: 'declined', endedAt: nowIso, endReason: 'declined' });
      return this.hydrateCall(updated!);
    }
    if (action === 'miss') {
      const updated = await this.repo.updateCall(callId, { status: 'missed', endedAt: nowIso, endReason: 'unanswered' });
      const callee = await this.repo.getProfile(call.calleeId);
      const caller = await this.repo.getProfile(call.callerId);
      if (callee && caller) {
        await this.notify(callee, caller.userId, 'missed_call', 'call', call.id, `Missed ${call.callType} call from @${caller.handle}`, `call_miss:${call.id}`);
      }
      return this.hydrateCall(updated!);
    }
    // end
    const durationSeconds = call.connectedAt ? Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(call.connectedAt)) / 1000)) : 0;
    const updated = await this.repo.updateCall(callId, { status: 'ended', endedAt: nowIso, durationSeconds, endReason: 'ended_by_participant' });
    return this.hydrateCall(updated!);
  }

  async sendCallSignal(actor: SocialActor, callId: string, signalType: SocialCallSignal['signalType'], payload: Record<string, unknown>): Promise<SocialCallSignal> {
    await this.requireFullAccess(actor);
    const call = await this.requireCallParticipant(actor, callId);
    if (!['offer', 'answer', 'ice', 'state'].includes(signalType)) {
      throw new SocialError(400, 'INVALID_SIGNAL', 'Unsupported WebRTC signal type.');
    }
    const serialized = JSON.stringify(payload || {});
    if (serialized.length > 32_000) {
      throw new SocialError(400, 'SIGNAL_TOO_LARGE', 'WebRTC signaling payload exceeds limit.');
    }
    const recipientId = call.callerId === actor.uid ? call.calleeId : call.callerId;
    return this.repo.addCallSignal({ callId, senderId: actor.uid, recipientId, signalType, payload: payload || {} });
  }

  async listCallSignals(actor: SocialActor, callId: string, sinceIso?: string): Promise<SocialCallSignal[]> {
    await this.requireFullAccess(actor);
    await this.requireCallParticipant(actor, callId);
    return this.repo.listCallSignals(callId, sinceIso && isValidIsoUtcTimestamp(sinceIso) ? sinceIso : undefined);
  }

  // ---------------------------------------------------------------------------
  // NOTIFICATIONS (Deduplicated, preference-aware, recipient-private)
  // ---------------------------------------------------------------------------

  private async notify(
    recipient: SocialProfile,
    actorId: string | null,
    type: SocialNotificationType,
    targetType: string | null,
    targetId: string | null,
    summary: string,
    dedupKey: string | null
  ) {
    if (actorId && actorId === recipient.userId) return;
    if (actorId && await this.repo.isBlockedEitherWay(actorId, recipient.userId)) return;

    const prefKeyMap: Partial<Record<SocialNotificationType, keyof SocialProfile['notificationPrefs']>> = {
      post_like: 'likes',
      comment: 'comments',
      comment_reply: 'replies',
      mention: 'mentions',
      follow: 'follows',
      follow_request: 'follow_requests',
      follow_request_accepted: 'follows',
      story_reaction: 'story_reactions',
      story_reply: 'story_replies',
      message: 'messages',
      incoming_call: 'calls',
      missed_call: 'calls',
      moderation_update: 'moderation',
      release_update: 'release_updates'
    };
    const prefKey = prefKeyMap[type];
    if (prefKey && recipient.notificationPrefs && recipient.notificationPrefs[prefKey] === false) return;

    await this.repo.createNotification({
      recipientId: recipient.userId,
      actorId,
      type,
      targetType,
      targetId,
      summary: summary.slice(0, 280),
      dedupKey
    });
  }

  async listNotifications(actor: SocialActor): Promise<SocialNotification[]> {
    await this.requireFullAccess(actor, 'notifications');
    const raw = await this.repo.listNotifications(actor.uid, 50);
    const actorIds = raw.map((n) => n.actorId).filter((id): id is string => Boolean(id));
    const profiles = await this.repo.getProfilesByIds(actorIds);
    return raw.map((n) => ({
      id: n.id,
      recipientId: n.recipientId,
      actor: n.actorId && profiles.get(n.actorId) ? toProfileSummary(profiles.get(n.actorId)!) : null,
      type: n.type,
      targetType: n.targetType,
      targetId: n.targetId,
      summary: n.summary,
      readAt: n.readAt,
      createdAt: n.createdAt
    }));
  }

  async markNotificationRead(actor: SocialActor, notificationId: string): Promise<void> {
    await this.repo.markNotificationRead(notificationId, actor.uid);
  }

  async markAllNotificationsRead(actor: SocialActor): Promise<void> {
    await this.repo.markAllNotificationsRead(actor.uid);
  }

  // ---------------------------------------------------------------------------
  // SAFETY, REPORTING & HUMAN MODERATION (ZERO AI MODERATOR)
  // ---------------------------------------------------------------------------

  async submitReport(actor: SocialActor, input: Record<string, unknown>): Promise<SocialReport> {
    await this.requireActiveSocialProfile(actor, true);
    const targetType = input.targetType as SocialReportTargetType;
    const category = input.category as SocialReportCategory;
    const targetId = sanitizePlainText(input.targetId, 128, false);
    const details = sanitizePlainText(input.details, SOCIAL_LIMITS.reportDetailsMax, true);

    if (!VALID_REPORT_TARGETS.includes(targetType)) throw new SocialError(400, 'INVALID_TARGET', 'Invalid report target type.');
    if (!VALID_REPORT_CATEGORY_IDS.has(category)) throw new SocialError(400, 'INVALID_CATEGORY', 'Invalid report category.');
    if (!targetId) throw new SocialError(400, 'INVALID_TARGET', 'Report target ID is required.');

    const created = await this.repo.createReport({
      reporterId: actor.uid,
      targetType,
      targetId,
      category,
      details
    });
    return {
      id: created.id,
      targetType: created.targetType,
      targetId: created.targetId,
      category: created.category,
      details: created.details,
      status: created.status,
      resolutionNote: created.resolutionNote,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt
    };
  }

  async listModerationQueue(actor: SocialActor, status?: SocialReportStatus): Promise<SocialReport[]> {
    await this.requireModerator(actor);
    return this.repo.listReports(status);
  }

  async takeModerationAction(actor: SocialActor, input: Record<string, unknown>) {
    await this.requireModerator(actor);
    const actionType = input.actionType as SocialModerationActionType;
    const targetType = sanitizePlainText(input.targetType, 32, false);
    const targetId = sanitizePlainText(input.targetId, 128, false);
    const reason = sanitizePlainText(input.reason, 500, true);
    const reportId = typeof input.reportId === 'string' && input.reportId.trim() ? input.reportId.trim() : null;
    const expiresAt = typeof input.expiresAt === 'string' && isValidIsoUtcTimestamp(input.expiresAt) ? input.expiresAt : null;

    if (!VALID_MOD_ACTIONS.includes(actionType)) throw new SocialError(400, 'INVALID_ACTION', 'Unsupported moderation action.');
    if (!targetId || reason.length < 3) throw new SocialError(400, 'INVALID_REASON', 'A target and human review reason (min 3 chars) are required.');

    // Apply effect
    if (actionType === 'remove_content' || actionType === 'hide_content') {
      const nextStatus = actionType === 'remove_content' ? 'removed' : 'hidden';
      if (targetType === 'post') await this.repo.updatePost(targetId, { moderationStatus: nextStatus });
      if (targetType === 'comment') await this.repo.updateComment(targetId, { moderationStatus: nextStatus });
      if (targetType === 'story' && actionType === 'remove_content') await this.repo.deleteStory(targetId);
    } else if (actionType === 'restore_content') {
      if (targetType === 'post') await this.repo.updatePost(targetId, { moderationStatus: 'active' });
      if (targetType === 'comment') await this.repo.updateComment(targetId, { moderationStatus: 'active' });
    } else if (actionType === 'restrict_account') {
      await this.repo.updateProfileStatus(targetId, 'restricted', expiresAt, reason);
    } else if (actionType === 'suspend_account') {
      await this.repo.updateProfileStatus(targetId, 'suspended', expiresAt, reason);
    } else if (actionType === 'reinstate_account') {
      await this.repo.updateProfileStatus(targetId, 'active', null, null);
    }

    if (reportId) {
      const nextReportStatus: SocialReportStatus =
        actionType === 'dismiss_report' ? 'dismissed' :
        actionType === 'escalate' ? 'escalated' : 'actioned';
      await this.repo.updateReport(reportId, { status: nextReportStatus, resolutionNote: reason });
    }

    const action = await this.repo.addModerationAction({
      moderatorId: actor.uid,
      reportId,
      targetType,
      targetId,
      actionType,
      reason,
      expiresAt
    });

    await this.repo.addAuditLog({
      actorId: actor.uid,
      actorEmail: actor.email,
      action: `MOD_${actionType.toUpperCase()}`,
      targetType,
      targetId,
      reason,
      beforeState: null,
      afterState: { actionType, reportId, expiresAt }
    });

    return action;
  }

  async listModerationActions(actor: SocialActor) {
    await this.requireModerator(actor);
    return this.repo.listModerationActions(50);
  }

  // ---------------------------------------------------------------------------
  // COMMUNITY LIKE / NOT LIKE FEEDBACK (Privacy-preserving, never auto-cancels)
  // ---------------------------------------------------------------------------

  async getFeedbackSummary(actor: SocialActor | null): Promise<SocialFeedbackSummary> {
    const config = await this.repo.getReleaseConfig();
    const { role } = await this.resolveRole(actor);
    const isAdmin = role === 'admin';
    const viewerVoteRow = actor ? await this.repo.getFeedbackVote(actor.uid) : null;
    const totalsVisible = config.feedbackPublicResults || isAdmin;

    let likeCount: number | null = null;
    let notLikeCount: number | null = null;
    let totalCount: number | null = null;
    let likePercent: number | null = null;
    let notLikePercent: number | null = null;
    let recommendation: SocialFeedbackSummary['recommendation'] = null;

    if (totalsVisible) {
      const totals = await this.repo.getFeedbackTotals();
      likeCount = totals.likeCount;
      notLikeCount = totals.notLikeCount;
      totalCount = totals.totalCount;
      likePercent = totals.likePercent;
      notLikePercent = totals.notLikePercent;

      if (totals.totalCount < config.feedbackMinVotes) {
        recommendation = 'insufficient_votes';
      } else if (totals.likePercent >= config.feedbackPositiveThreshold) {
        recommendation = 'positive_signal';
      } else if (totals.notLikePercent >= config.feedbackNegativeThreshold) {
        recommendation = 'concern_signal';
      } else {
        recommendation = 'mixed_signal';
      }
    }

    // Individual voter identities are NEVER returned!
    return {
      feedbackOpen: config.feedbackOpen && config.featureFlags.feedback,
      feedbackPublicResults: config.feedbackPublicResults,
      viewerVote: viewerVoteRow?.vote ?? null,
      viewerComment: viewerVoteRow?.comment ?? null,
      totalsVisible,
      likeCount,
      notLikeCount,
      totalCount,
      likePercent,
      notLikePercent,
      minVotes: config.feedbackMinVotes,
      positiveThreshold: config.feedbackPositiveThreshold,
      negativeThreshold: config.feedbackNegativeThreshold,
      recommendation,
      decisionNote: config.decisionNote
    };
  }

  async submitFeedbackVote(actor: SocialActor, vote: SocialFeedbackVote, commentRaw?: unknown): Promise<SocialFeedbackSummary> {
    const config = await this.repo.getReleaseConfig();
    if (!config.feedbackOpen || !config.featureFlags.feedback) {
      throw new SocialError(403, 'FEEDBACK_CLOSED', 'Community release feedback voting is currently closed.');
    }
    if (vote !== 'like' && vote !== 'not_like') {
      throw new SocialError(400, 'INVALID_VOTE', 'Vote must be either "like" or "not_like".');
    }
    const comment = commentRaw ? sanitizePlainText(commentRaw, SOCIAL_LIMITS.feedbackCommentMax, true) || null : null;
    await this.repo.upsertFeedbackVote(actor.uid, vote, comment);
    return this.getFeedbackSummary(actor);
  }

  // ---------------------------------------------------------------------------
  // ADMIN CONTROL CENTER & RELEASE GOVERNANCE
  // ---------------------------------------------------------------------------

  async getAdminOverview(actor: SocialActor) {
    await this.requireAdmin(actor);
    const [health, config, testers, auditLogs, reports, feedback] = await Promise.all([
      this.repo.getHealth(),
      this.repo.getReleaseConfig(),
      this.repo.listBetaTesters(),
      this.repo.listAuditLogs(50),
      this.repo.listReports('open'),
      this.getFeedbackSummary(actor)
    ]);
    return {
      health,
      config,
      effectiveState: evaluateEffectiveLaunchState(config, this.nowMs()),
      serverNow: this.nowIso(),
      openReportCount: reports.length,
      testers,
      feedback,
      auditLogs,
      callingInfra: getCallingInfraStatus(health.serviceRoleConfigured && health.schemaReady)
    };
  }

  async updateReleaseConfigAdmin(actor: SocialActor, input: Record<string, unknown>, reasonRaw?: unknown) {
    await this.requireAdmin(actor);
    const before = await this.repo.getReleaseConfig();
    const patch: Partial<SocialReleaseConfig> = {};

    if (input.releaseState !== undefined) {
      if (!VALID_RELEASE_STATES.includes(input.releaseState as SocialReleaseState)) {
        throw new SocialError(400, 'INVALID_STATE', 'Invalid release state.');
      }
      patch.releaseState = input.releaseState as SocialReleaseState;
    }
    if (typeof input.socialEnabled === 'boolean') patch.socialEnabled = input.socialEnabled;
    if (typeof input.betaEnabled === 'boolean') patch.betaEnabled = input.betaEnabled;
    if (typeof input.maintenanceMode === 'boolean') patch.maintenanceMode = input.maintenanceMode;
    if (typeof input.launchApproved === 'boolean') patch.launchApproved = input.launchApproved;
    if (typeof input.scheduledLaunchAt === 'string') {
      if (!isValidIsoUtcTimestamp(input.scheduledLaunchAt)) {
        throw new SocialError(400, 'INVALID_DATE', 'Launch timestamp must be a valid ISO-8601 UTC date.');
      }
      patch.scheduledLaunchAt = new Date(Date.parse(input.scheduledLaunchAt)).toISOString();
    }
    if (typeof input.launchTimezone === 'string') {
      patch.launchTimezone = sanitizePlainText(input.launchTimezone, 64, false) || 'UTC';
    }
    if (typeof input.rolloutPercent === 'number' && Number.isFinite(input.rolloutPercent)) {
      patch.rolloutPercent = Math.max(0, Math.min(100, Math.round(input.rolloutPercent)));
    }
    if (typeof input.liveAnnouncementEnabled === 'boolean') patch.liveAnnouncementEnabled = input.liveAnnouncementEnabled;
    if (typeof input.liveAnnouncementText === 'string') {
      patch.liveAnnouncementText = sanitizePlainText(input.liveAnnouncementText, 240, false);
    }
    if (input.featureFlags && typeof input.featureFlags === 'object') {
      const merged = { ...before.featureFlags };
      for (const [k, v] of Object.entries(input.featureFlags as Record<string, unknown>)) {
        if (k in merged && typeof v === 'boolean') {
          (merged as Record<string, boolean>)[k] = v;
        }
      }
      patch.featureFlags = merged;
    }
    if (typeof input.feedbackOpen === 'boolean') patch.feedbackOpen = input.feedbackOpen;
    if (typeof input.feedbackPublicResults === 'boolean') patch.feedbackPublicResults = input.feedbackPublicResults;
    if (typeof input.feedbackMinVotes === 'number' && Number.isInteger(input.feedbackMinVotes) && input.feedbackMinVotes >= 1) {
      patch.feedbackMinVotes = input.feedbackMinVotes;
    }
    if (typeof input.feedbackPositiveThreshold === 'number' && input.feedbackPositiveThreshold >= 0 && input.feedbackPositiveThreshold <= 100) {
      patch.feedbackPositiveThreshold = input.feedbackPositiveThreshold;
    }
    if (typeof input.feedbackNegativeThreshold === 'number' && input.feedbackNegativeThreshold >= 0 && input.feedbackNegativeThreshold <= 100) {
      patch.feedbackNegativeThreshold = input.feedbackNegativeThreshold;
    }
    if (input.decisionNote !== undefined) {
      patch.decisionNote = input.decisionNote === null ? null : sanitizePlainText(input.decisionNote, 500, true);
    }
    if (input.delayReason !== undefined) {
      patch.delayReason = input.delayReason === null ? null : sanitizePlainText(input.delayReason, 500, true);
    }

    const after = await this.repo.updateReleaseConfig(patch, actor.uid);
    const reason = sanitizePlainText(reasonRaw || 'Admin release configuration update', 500, true);

    await this.repo.addAuditLog({
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'UPDATE_RELEASE_CONFIG',
      targetType: 'release_config',
      targetId: '1',
      reason,
      beforeState: { releaseState: before.releaseState, launchApproved: before.launchApproved, scheduledLaunchAt: before.scheduledLaunchAt, socialEnabled: before.socialEnabled, maintenanceMode: before.maintenanceMode },
      afterState: { releaseState: after.releaseState, launchApproved: after.launchApproved, scheduledLaunchAt: after.scheduledLaunchAt, socialEnabled: after.socialEnabled, maintenanceMode: after.maintenanceMode }
    });

    return { config: after, effectiveState: evaluateEffectiveLaunchState(after, this.nowMs()) };
  }

  async upsertBetaTesterAdmin(actor: SocialActor, input: Record<string, unknown>) {
    await this.requireAdmin(actor);
    const userId = sanitizePlainText(input.userId, 128, false);
    const role = input.role === 'moderator' || input.role === 'admin' ? input.role : 'tester';
    const status = input.status === 'invited' || input.status === 'revoked' ? input.status : 'active';
    const notes = input.notes ? sanitizePlainText(input.notes, 300, true) : null;
    if (!userId) throw new SocialError(400, 'INVALID_USER', 'User ID is required.');

    const saved = await this.repo.upsertBetaTester({ userId, role, status, notes, grantedBy: actor.uid });
    await this.repo.addAuditLog({
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'UPSERT_BETA_TESTER',
      targetType: 'beta_tester',
      targetId: userId,
      reason: notes || `Set ${role}/${status}`,
      beforeState: null,
      afterState: { role, status }
    });
    return saved;
  }

  async runStoryCleanupAdmin(actor: SocialActor) {
    await this.requireAdmin(actor);
    const result = await this.repo.cleanupExpiredStoriesAndSignals(this.nowIso());
    await this.repo.addAuditLog({
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'CLEANUP_EXPIRED_ARTIFACTS',
      targetType: 'stories',
      targetId: null,
      reason: 'Scheduled/manual cleanup of expired Stories and old WebRTC signals',
      beforeState: null,
      afterState: result
    });
    return result;
  }

  async listAuditLogsAdmin(actor: SocialActor): Promise<SocialAuditLog[]> {
    await this.requireAdmin(actor);
    return this.repo.listAuditLogs(100);
  }
}
