// ULTRA+ Social — Database Error Class & Production Supabase Adapter
// Strictly refuses publishable/anon key fallback or fake in-memory production data.
// Note: MemorySocialRepository is exported SOLELY for automated unit/integration tests.

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  SOCIAL_DEFAULT_FEATURE_FLAGS,
  SOCIAL_DEFAULT_LAUNCH_UTC,
  SOCIAL_DEFAULT_NOTIFICATION_PREFS,
  SocialAccountStatus,
  SocialAuditLog,
  SocialBetaTester,
  SocialCallSession,
  SocialCallSignal,
  SocialCallStatus,
  SocialCallType,
  SocialComment,
  SocialContentRef,
  SocialFeedbackVote,
  SocialModerationAction,
  SocialModerationActionType,
  SocialModerationStatus,
  SocialNotification,
  SocialNotificationType,
  SocialPost,
  SocialPostMedia,
  SocialPostType,
  SocialProfile,
  SocialProfileSummary,
  SocialReleaseConfig,
  SocialReport,
  SocialReportCategory,
  SocialReportStatus,
  SocialReportTargetType,
  SocialStory,
  SocialStoryReaction,
  SocialStoryType,
  SocialVisibility
} from '../../src/types/social';

export class SocialError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface SocialDbHealth {
  serviceRoleConfigured: boolean;
  schemaReady: boolean;
  supabaseUrl: string | null;
  detail: string;
}

export interface RawSocialPostRecord {
  id: string;
  authorId: string;
  postType: SocialPostType;
  body: string;
  contentRef: SocialContentRef | null;
  pollQuestion: string | null;
  pollOptions: { id: string; label: string }[] | null;
  pollEndsAt: string | null;
  visibility: SocialVisibility;
  moderationStatus: SocialModerationStatus;
  isEdited: boolean;
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RawSocialCommentRecord {
  id: string;
  postId: string;
  authorId: string;
  parentCommentId: string | null;
  body: string;
  moderationStatus: SocialModerationStatus;
  isEdited: boolean;
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RawSocialStoryRecord {
  id: string;
  authorId: string;
  storyType: SocialStoryType;
  caption: string;
  backgroundStyle: string;
  visibility: SocialVisibility;
  moderationStatus: SocialModerationStatus;
  createdAt: string;
  expiresAt: string;
}

export interface RawConversationRecord {
  id: string;
  directPairKey: string;
  createdAt: string;
  lastMessageAt: string;
  lastMessagePreview: string;
}

export interface RawConversationMemberRecord {
  conversationId: string;
  userId: string;
  membershipStatus: 'active' | 'request' | 'declined' | 'left';
  lastReadAt: string | null;
  muted: boolean;
  joinedAt: string;
}

export interface RawMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  deliveredAt: string;
  readAt: string | null;
  moderationStatus: 'active' | 'removed';
  createdAt: string;
}

export interface RawCallRecord {
  id: string;
  callerId: string;
  calleeId: string;
  callType: SocialCallType;
  status: SocialCallStatus;
  startedAt: string;
  connectedAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  endReason: string | null;
}

export interface RawNotificationRecord {
  id: string;
  recipientId: string;
  actorId: string | null;
  type: SocialNotificationType;
  targetType: string | null;
  targetId: string | null;
  summary: string;
  dedupKey: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface RawStoryReplyRecord {
  id: string;
  storyId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface RawFollowRequestRecord {
  id: string;
  requesterId: string;
  targetId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface RawFeedbackVoteRecord {
  userId: string;
  vote: SocialFeedbackVote;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RawReportRecord {
  id: string;
  reporterId: string;
  targetType: SocialReportTargetType;
  targetId: string;
  category: SocialReportCategory;
  details: string;
  status: SocialReportStatus;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SocialRepository {
  getHealth(): Promise<SocialDbHealth>;
  getReleaseConfig(): Promise<SocialReleaseConfig>;
  updateReleaseConfig(patch: Partial<SocialReleaseConfig>, updatedBy: string | null): Promise<SocialReleaseConfig>;

  getBetaTester(userId: string): Promise<SocialBetaTester | null>;
  listBetaTesters(): Promise<SocialBetaTester[]>;
  upsertBetaTester(entry: {
    userId: string;
    role: 'tester' | 'moderator' | 'admin';
    status: 'invited' | 'active' | 'revoked';
    notes: string | null;
    grantedBy: string | null;
  }): Promise<SocialBetaTester>;

  getProfile(userId: string): Promise<SocialProfile | null>;
  getProfileByHandle(handle: string): Promise<SocialProfile | null>;
  getProfilesByIds(userIds: string[]): Promise<Map<string, SocialProfile>>;
  listProfiles(search?: string, limit?: number): Promise<SocialProfile[]>;
  upsertProfile(profile: Omit<SocialProfile, 'followerCount' | 'followingCount' | 'postCount' | 'viewerIsFollowing' | 'viewerHasPendingRequest' | 'viewerIsMuted' | 'viewerHasBlocked'>): Promise<SocialProfile>;
  updateProfileStatus(userId: string, status: SocialAccountStatus, suspendedUntil: string | null, reason: string | null): Promise<SocialProfile | null>;

  // Relationships
  isFollowing(followerId: string, followingId: string): Promise<boolean>;
  follow(followerId: string, followingId: string): Promise<void>;
  unfollow(followerId: string, followingId: string): Promise<void>;
  getFollowingIds(userId: string): Promise<string[]>;
  getFollowerIds(userId: string): Promise<string[]>;
  getFollowRequest(requesterId: string, targetId: string): Promise<RawFollowRequestRecord | null>;
  getFollowRequestById(id: string): Promise<RawFollowRequestRecord | null>;
  listIncomingFollowRequests(targetId: string): Promise<RawFollowRequestRecord[]>;
  upsertFollowRequest(requesterId: string, targetId: string, status: RawFollowRequestRecord['status']): Promise<RawFollowRequestRecord>;
  updateFollowRequestStatus(id: string, status: RawFollowRequestRecord['status']): Promise<RawFollowRequestRecord | null>;

  isBlockedEitherWay(uidA: string, uidB: string): Promise<boolean>;
  listBlockedIds(blockerId: string): Promise<string[]>;
  listAllBlockPairsInvolving(userId: string): Promise<Set<string>>;
  block(blockerId: string, blockedId: string): Promise<void>;
  unblock(blockerId: string, blockedId: string): Promise<void>;
  listMutedIds(muterId: string): Promise<string[]>;
  mute(muterId: string, mutedId: string): Promise<void>;
  unmute(muterId: string, mutedId: string): Promise<void>;

  // Posts & Interactions
  createPost(post: Omit<RawSocialPostRecord, 'id' | 'isEdited' | 'editedAt' | 'createdAt' | 'updatedAt'>): Promise<RawSocialPostRecord>;
  getPost(postId: string): Promise<RawSocialPostRecord | null>;
  listPosts(options: { authorId?: string; limit?: number; beforeIso?: string; includeModerated?: boolean }): Promise<RawSocialPostRecord[]>;
  updatePost(postId: string, patch: Partial<Pick<RawSocialPostRecord, 'body' | 'visibility' | 'contentRef' | 'moderationStatus' | 'isEdited' | 'editedAt'>>): Promise<RawSocialPostRecord | null>;
  deletePost(postId: string): Promise<void>;

  addPostMedia(media: { postId: string; ownerId: string; storagePath: string; mimeType: string; byteSize: number; altText: string }): Promise<SocialPostMedia>;
  getPostMedia(postIds: string[]): Promise<Map<string, SocialPostMedia[]>>;
  uploadPrivateMedia(bucket: 'social-avatars' | 'social-post-media' | 'social-story-media', path: string, bytes: Buffer, mimeType: string): Promise<string>;
  getSignedMediaUrl(bucket: 'social-avatars' | 'social-post-media' | 'social-story-media', path: string, expiresInSec?: number): Promise<string>;
  deletePrivateMedia(bucket: 'social-avatars' | 'social-post-media' | 'social-story-media', path: string): Promise<void>;

  getPollVotes(postId: string): Promise<{ userId: string; optionId: string }[]>;
  castPollVote(postId: string, userId: string, optionId: string): Promise<void>;

  getPostLikeCount(postId: string): Promise<number>;
  hasLikedPost(postId: string, userId: string): Promise<boolean>;
  setPostLike(postId: string, userId: string, liked: boolean): Promise<void>;
  hasSavedPost(postId: string, userId: string): Promise<boolean>;
  setPostSave(postId: string, userId: string, saved: boolean): Promise<void>;
  getSavedPostIds(userId: string): Promise<string[]>;
  getHiddenPostIds(userId: string): Promise<Set<string>>;
  hidePost(postId: string, userId: string): Promise<void>;

  // Comments (strictly separate from content_comments)
  createComment(comment: Omit<RawSocialCommentRecord, 'id' | 'isEdited' | 'editedAt' | 'createdAt' | 'updatedAt'>): Promise<RawSocialCommentRecord>;
  getComment(commentId: string): Promise<RawSocialCommentRecord | null>;
  listCommentsByPost(postId: string): Promise<RawSocialCommentRecord[]>;
  getCommentCount(postId: string): Promise<number>;
  updateComment(commentId: string, patch: Partial<Pick<RawSocialCommentRecord, 'body' | 'moderationStatus' | 'isEdited' | 'editedAt'>>): Promise<RawSocialCommentRecord | null>;
  deleteComment(commentId: string): Promise<void>;
  getCommentLikeCount(commentId: string): Promise<number>;
  hasLikedComment(commentId: string, userId: string): Promise<boolean>;
  setCommentLike(commentId: string, userId: string, liked: boolean): Promise<void>;
  hideComment(commentId: string, userId: string): Promise<void>;
  getHiddenCommentIds(userId: string): Promise<Set<string>>;

  // Stories (strict 24-hour expiration)
  createStory(story: Omit<RawSocialStoryRecord, 'id' | 'createdAt' | 'expiresAt'>, nowIso: string): Promise<RawSocialStoryRecord>;
  getStory(storyId: string): Promise<RawSocialStoryRecord | null>;
  listActiveStories(nowIso: string, authorId?: string): Promise<RawSocialStoryRecord[]>;
  deleteStory(storyId: string): Promise<void>;
  addStoryMedia(media: { storyId: string; ownerId: string; storagePath: string; mimeType: string; byteSize: number; durationSeconds?: number | null }): Promise<void>;
  getStoryMedia(storyId: string): Promise<{ storagePath: string; mimeType: string } | null>;
  recordStoryView(storyId: string, viewerId: string): Promise<void>;
  getStoryViewCount(storyId: string): Promise<number>;
  hasViewedStory(storyId: string, viewerId: string): Promise<boolean>;
  setStoryReaction(storyId: string, userId: string, reaction: SocialStoryReaction | null): Promise<void>;
  getStoryReaction(storyId: string, userId: string): Promise<SocialStoryReaction | null>;
  addStoryReply(storyId: string, authorId: string, body: string): Promise<RawStoryReplyRecord>;
  getStoryReplies(storyId: string): Promise<RawStoryReplyRecord[]>;
  listStoryMutedIds(muterId: string): Promise<string[]>;
  setStoryMute(muterId: string, mutedId: string, muted: boolean): Promise<void>;
  cleanupExpiredStoriesAndSignals(nowIso: string): Promise<{ deletedStories: number; deletedSignals: number }>;

  // Messaging
  getOrCreateDirectConversation(uidA: string, uidB: string, recipientStatus: 'active' | 'request'): Promise<RawConversationRecord>;
  getConversation(conversationId: string): Promise<RawConversationRecord | null>;
  getConversationMember(conversationId: string, userId: string): Promise<RawConversationMemberRecord | null>;
  getConversationMembers(conversationId: string): Promise<RawConversationMemberRecord[]>;
  listConversationsForUser(userId: string): Promise<RawConversationMemberRecord[]>;
  updateConversationMember(conversationId: string, userId: string, patch: Partial<Pick<RawConversationMemberRecord, 'membershipStatus' | 'lastReadAt' | 'muted'>>): Promise<void>;
  createMessage(conversationId: string, senderId: string, body: string): Promise<RawMessageRecord>;
  listMessages(conversationId: string, limit?: number): Promise<RawMessageRecord[]>;
  markConversationRead(conversationId: string, readerId: string, readAtIso: string): Promise<void>;
  getUnreadMessageCount(conversationId: string, userId: string): Promise<number>;

  // Notifications
  createNotification(entry: Omit<RawNotificationRecord, 'id' | 'readAt' | 'createdAt'>): Promise<RawNotificationRecord | null>;
  listNotifications(recipientId: string, limit?: number): Promise<RawNotificationRecord[]>;
  markNotificationRead(notificationId: string, recipientId: string): Promise<void>;
  markAllNotificationsRead(recipientId: string): Promise<void>;

  // Calls & Signaling
  createCall(callerId: string, calleeId: string, callType: SocialCallType): Promise<RawCallRecord>;
  getCall(callId: string): Promise<RawCallRecord | null>;
  listCallsForUser(userId: string, limit?: number): Promise<RawCallRecord[]>;
  updateCall(callId: string, patch: Partial<Pick<RawCallRecord, 'status' | 'connectedAt' | 'endedAt' | 'durationSeconds' | 'endReason'>>): Promise<RawCallRecord | null>;
  addCallSignal(signal: Omit<SocialCallSignal, 'id' | 'createdAt'>): Promise<SocialCallSignal>;
  listCallSignals(callId: string, sinceIso?: string): Promise<SocialCallSignal[]>;

  // Reports, Moderation, Feedback, Audit & Security
  createReport(report: Omit<RawReportRecord, 'id' | 'status' | 'resolutionNote' | 'createdAt' | 'updatedAt'>): Promise<RawReportRecord>;
  getReport(reportId: string): Promise<RawReportRecord | null>;
  listReports(status?: SocialReportStatus): Promise<RawReportRecord[]>;
  updateReport(reportId: string, patch: Partial<Pick<RawReportRecord, 'status' | 'resolutionNote'>>): Promise<RawReportRecord | null>;
  addModerationAction(action: Omit<SocialModerationAction, 'id' | 'createdAt'>): Promise<SocialModerationAction>;
  listModerationActions(limit?: number): Promise<SocialModerationAction[]>;

  getFeedbackVote(userId: string): Promise<RawFeedbackVoteRecord | null>;
  upsertFeedbackVote(userId: string, vote: SocialFeedbackVote, comment: string | null): Promise<RawFeedbackVoteRecord>;
  getFeedbackTotals(): Promise<{ likeCount: number; notLikeCount: number; totalCount: number; likePercent: number; notLikePercent: number }>;

  addAuditLog(entry: Omit<SocialAuditLog, 'id' | 'createdAt'>): Promise<SocialAuditLog>;
  listAuditLogs(limit?: number): Promise<SocialAuditLog[]>;
  addSecurityEvent(entry: { eventType: string; severity: 'info' | 'warning' | 'high'; userId?: string | null; ipHash?: string | null; route?: string | null; detail?: string | null }): Promise<void>;
}

// =============================================================================
// SUPABASE PRODUCTION REPOSITORY (Requires real SUPABASE_SERVICE_ROLE_KEY)
// =============================================================================

function mapReleaseConfig(row: any): SocialReleaseConfig {
  return {
    releaseState: row.release_state,
    socialEnabled: Boolean(row.social_enabled),
    betaEnabled: Boolean(row.beta_enabled),
    maintenanceMode: Boolean(row.maintenance_mode),
    launchApproved: Boolean(row.launch_approved),
    scheduledLaunchAt: row.scheduled_launch_at || SOCIAL_DEFAULT_LAUNCH_UTC,
    launchTimezone: row.launch_timezone || 'UTC',
    rolloutPercent: Number(row.rollout_percent ?? 100),
    liveAnnouncementEnabled: Boolean(row.live_announcement_enabled),
    liveAnnouncementText: row.live_announcement_text || 'ULTRA+ Social is now live! Discover, connect and share with the ULTRA+ community.',
    featureFlags: { ...SOCIAL_DEFAULT_FEATURE_FLAGS, ...(row.feature_flags || {}) },
    feedbackOpen: Boolean(row.feedback_open),
    feedbackPublicResults: Boolean(row.feedback_public_results),
    feedbackMinVotes: Number(row.feedback_min_votes ?? 25),
    feedbackPositiveThreshold: Number(row.feedback_positive_threshold ?? 60),
    feedbackNegativeThreshold: Number(row.feedback_negative_threshold ?? 50),
    decisionNote: row.decision_note ?? null,
    delayReason: row.delay_reason ?? null,
    updatedAt: row.updated_at || new Date().toISOString()
  };
}

function mapProfile(row: any): SocialProfile {
  return {
    userId: row.user_id,
    handle: row.handle,
    displayName: row.display_name,
    bio: row.bio || '',
    avatarUrl: row.avatar_url ?? null,
    coverUrl: row.cover_url ?? null,
    isPrivate: Boolean(row.is_private),
    whoCanFollow: row.who_can_follow || 'everyone',
    whoCanMessage: row.who_can_message || 'followers',
    whoCanCall: row.who_can_call || 'followers',
    whoCanSeePosts: row.who_can_see_posts || 'public',
    whoCanSeeStories: row.who_can_see_stories || 'followers',
    whoCanMention: row.who_can_mention || 'followers',
    whoCanFind: row.who_can_find || 'everyone',
    discoverable: Boolean(row.discoverable),
    hideActivityStatus: Boolean(row.hide_activity_status),
    notificationPrefs: { ...SOCIAL_DEFAULT_NOTIFICATION_PREFS, ...(row.notification_prefs || {}) },
    status: row.status || 'active',
    suspendedUntil: row.suspended_until ?? null,
    restrictionReason: row.restriction_reason ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapPost(row: any): RawSocialPostRecord {
  return {
    id: row.id,
    authorId: row.author_id,
    postType: row.post_type,
    body: row.body || '',
    contentRef: row.content_ref ?? null,
    pollQuestion: row.poll_question ?? null,
    pollOptions: row.poll_options ?? null,
    pollEndsAt: row.poll_ends_at ?? null,
    visibility: row.visibility,
    moderationStatus: row.moderation_status,
    isEdited: Boolean(row.is_edited),
    editedAt: row.edited_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapComment(row: any): RawSocialCommentRecord {
  return {
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    parentCommentId: row.parent_comment_id ?? null,
    body: row.body,
    moderationStatus: row.moderation_status,
    isEdited: Boolean(row.is_edited),
    editedAt: row.edited_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapStory(row: any): RawSocialStoryRecord {
  return {
    id: row.id,
    authorId: row.author_id,
    storyType: row.story_type,
    caption: row.caption || '',
    backgroundStyle: row.background_style || 'obsidian',
    visibility: row.visibility,
    moderationStatus: row.moderation_status,
    createdAt: row.created_at,
    expiresAt: row.expires_at
  };
}

export class SupabaseSocialRepository implements SocialRepository {
  private url: string | null;
  private serviceKey: string | null;
  private client: SupabaseClient | null = null;

  constructor() {
    const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const rawKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const looksLikePublishable = rawKey.startsWith('sb_publishable_') || rawKey.includes('mock') || rawKey.length < 20;
    this.url = rawUrl ? rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '') : null;
    this.serviceKey = rawKey && !looksLikePublishable ? rawKey : null;
    if (this.url && this.serviceKey) {
      this.client = createClient(this.url, this.serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false }
      });
    }
  }

  private db(): SupabaseClient {
    if (!this.client) {
      throw new SocialError(
        503,
        'SOCIAL_DB_NOT_CONFIGURED',
        'ULTRA+ Social requires a server-side SUPABASE_SERVICE_ROLE_KEY before live data can be stored or loaded.'
      );
    }
    return this.client;
  }

  private handleError(err: any, context: string): never {
    const code = String(err?.code || '');
    const msg = String(err?.message || 'Database request failed');
    if (code === '42P01' || code === 'PGRST205' || msg.includes('Could not find the table')) {
      throw new SocialError(
        503,
        'SOCIAL_SCHEMA_NOT_APPLIED',
        'ULTRA+ Social database tables are not applied yet. Run migration 2026_ultra_social_platform.sql in Supabase first.'
      );
    }
    if (code === '23505') {
      throw new SocialError(409, 'SOCIAL_CONFLICT', 'A record with that unique value already exists.');
    }
    throw new SocialError(500, 'SOCIAL_DB_ERROR', `${context}: ${msg}`);
  }

  async getHealth(): Promise<SocialDbHealth> {
    if (!this.client) {
      return {
        serviceRoleConfigured: false,
        schemaReady: false,
        supabaseUrl: this.url,
        detail: 'Missing server-side SUPABASE_SERVICE_ROLE_KEY environment variable.'
      };
    }
    const { error } = await this.client.from('social_release_config').select('id').eq('id', 1).maybeSingle();
    if (error) {
      return {
        serviceRoleConfigured: true,
        schemaReady: false,
        supabaseUrl: this.url,
        detail: error.message || 'Social tables not found in Supabase.'
      };
    }
    return {
      serviceRoleConfigured: true,
      schemaReady: true,
      supabaseUrl: this.url,
      detail: 'Supabase Social schema connected.'
    };
  }

  async getReleaseConfig(): Promise<SocialReleaseConfig> {
    const { data, error } = await this.db().from('social_release_config').select('*').eq('id', 1).single();
    if (error) this.handleError(error, 'Failed loading release config');
    return mapReleaseConfig(data);
  }

  async updateReleaseConfig(patch: Partial<SocialReleaseConfig>, updatedBy: string | null): Promise<SocialReleaseConfig> {
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: updatedBy };
    if (patch.releaseState !== undefined) dbPatch.release_state = patch.releaseState;
    if (patch.socialEnabled !== undefined) dbPatch.social_enabled = patch.socialEnabled;
    if (patch.betaEnabled !== undefined) dbPatch.beta_enabled = patch.betaEnabled;
    if (patch.maintenanceMode !== undefined) dbPatch.maintenance_mode = patch.maintenanceMode;
    if (patch.launchApproved !== undefined) dbPatch.launch_approved = patch.launchApproved;
    if (patch.scheduledLaunchAt !== undefined) dbPatch.scheduled_launch_at = patch.scheduledLaunchAt;
    if (patch.launchTimezone !== undefined) dbPatch.launch_timezone = patch.launchTimezone;
    if (patch.rolloutPercent !== undefined) dbPatch.rollout_percent = patch.rolloutPercent;
    if (patch.liveAnnouncementEnabled !== undefined) dbPatch.live_announcement_enabled = patch.liveAnnouncementEnabled;
    if (patch.liveAnnouncementText !== undefined) dbPatch.live_announcement_text = patch.liveAnnouncementText;
    if (patch.featureFlags !== undefined) dbPatch.feature_flags = patch.featureFlags;
    if (patch.feedbackOpen !== undefined) dbPatch.feedback_open = patch.feedbackOpen;
    if (patch.feedbackPublicResults !== undefined) dbPatch.feedback_public_results = patch.feedbackPublicResults;
    if (patch.feedbackMinVotes !== undefined) dbPatch.feedback_min_votes = patch.feedbackMinVotes;
    if (patch.feedbackPositiveThreshold !== undefined) dbPatch.feedback_positive_threshold = patch.feedbackPositiveThreshold;
    if (patch.feedbackNegativeThreshold !== undefined) dbPatch.feedback_negative_threshold = patch.feedbackNegativeThreshold;
    if (patch.decisionNote !== undefined) dbPatch.decision_note = patch.decisionNote;
    if (patch.delayReason !== undefined) dbPatch.delay_reason = patch.delayReason;

    const { data, error } = await this.db().from('social_release_config').update(dbPatch).eq('id', 1).select('*').single();
    if (error) this.handleError(error, 'Failed updating release config');
    return mapReleaseConfig(data);
  }

  async getBetaTester(userId: string): Promise<SocialBetaTester | null> {
    const { data, error } = await this.db().from('social_beta_testers').select('*').eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading beta tester');
    if (!data) return null;
    return { userId: data.user_id, role: data.role, status: data.status, notes: data.notes ?? null, createdAt: data.created_at, updatedAt: data.updated_at };
  }

  async listBetaTesters(): Promise<SocialBetaTester[]> {
    const { data, error } = await this.db().from('social_beta_testers').select('*').order('created_at', { ascending: false });
    if (error) this.handleError(error, 'Failed listing beta testers');
    return (data || []).map((r: any) => ({ userId: r.user_id, role: r.role, status: r.status, notes: r.notes ?? null, createdAt: r.created_at, updatedAt: r.updated_at }));
  }

  async upsertBetaTester(entry: { userId: string; role: 'tester' | 'moderator' | 'admin'; status: 'invited' | 'active' | 'revoked'; notes: string | null; grantedBy: string | null }): Promise<SocialBetaTester> {
    const { data, error } = await this.db().from('social_beta_testers').upsert({
      user_id: entry.userId, role: entry.role, status: entry.status, notes: entry.notes, granted_by: entry.grantedBy, updated_at: new Date().toISOString()
    }).select('*').single();
    if (error) this.handleError(error, 'Failed saving beta tester');
    return { userId: data.user_id, role: data.role, status: data.status, notes: data.notes ?? null, createdAt: data.created_at, updatedAt: data.updated_at };
  }

  async getProfile(userId: string): Promise<SocialProfile | null> {
    const { data, error } = await this.db().from('social_profiles').select('*').eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading profile');
    return data ? mapProfile(data) : null;
  }

  async getProfileByHandle(handle: string): Promise<SocialProfile | null> {
    const { data, error } = await this.db().from('social_profiles').select('*').ilike('handle', handle).maybeSingle();
    if (error) this.handleError(error, 'Failed loading profile by handle');
    return data ? mapProfile(data) : null;
  }

  async getProfilesByIds(userIds: string[]): Promise<Map<string, SocialProfile>> {
    const map = new Map<string, SocialProfile>();
    if (userIds.length === 0) return map;
    const unique = Array.from(new Set(userIds));
    const { data, error } = await this.db().from('social_profiles').select('*').in('user_id', unique);
    if (error) this.handleError(error, 'Failed loading profiles');
    for (const row of data || []) map.set(row.user_id, mapProfile(row));
    return map;
  }

  async listProfiles(search?: string, limit = 25): Promise<SocialProfile[]> {
    let q = this.db().from('social_profiles').select('*').eq('status', 'active').limit(limit);
    if (search && search.trim()) {
      const safe = search.trim().replace(/[%,()]/g, '');
      q = q.or(`handle.ilike.%${safe}%,display_name.ilike.%${safe}%`);
    }
    const { data, error } = await q;
    if (error) this.handleError(error, 'Failed searching profiles');
    return (data || []).map(mapProfile);
  }

  async upsertProfile(profile: Omit<SocialProfile, 'followerCount' | 'followingCount' | 'postCount' | 'viewerIsFollowing' | 'viewerHasPendingRequest' | 'viewerIsMuted' | 'viewerHasBlocked'>): Promise<SocialProfile> {
    const { data, error } = await this.db().from('social_profiles').upsert({
      user_id: profile.userId,
      handle: profile.handle,
      display_name: profile.displayName,
      bio: profile.bio,
      avatar_url: profile.avatarUrl,
      cover_url: profile.coverUrl,
      is_private: profile.isPrivate,
      who_can_follow: profile.whoCanFollow,
      who_can_message: profile.whoCanMessage,
      who_can_call: profile.whoCanCall,
      who_can_see_posts: profile.whoCanSeePosts,
      who_can_see_stories: profile.whoCanSeeStories,
      who_can_mention: profile.whoCanMention,
      who_can_find: profile.whoCanFind,
      discoverable: profile.discoverable,
      hide_activity_status: profile.hideActivityStatus,
      notification_prefs: profile.notificationPrefs,
      status: profile.status,
      suspended_until: profile.suspendedUntil,
      restriction_reason: profile.restrictionReason,
      updated_at: new Date().toISOString()
    }).select('*').single();
    if (error) this.handleError(error, 'Failed saving profile');
    return mapProfile(data);
  }

  async updateProfileStatus(userId: string, status: SocialAccountStatus, suspendedUntil: string | null, reason: string | null): Promise<SocialProfile | null> {
    const { data, error } = await this.db().from('social_profiles').update({
      status, suspended_until: suspendedUntil, restriction_reason: reason, updated_at: new Date().toISOString()
    }).eq('user_id', userId).select('*').maybeSingle();
    if (error) this.handleError(error, 'Failed updating profile status');
    return data ? mapProfile(data) : null;
  }

  async isFollowing(followerId: string, followingId: string): Promise<boolean> {
    const { data, error } = await this.db().from('social_follows').select('follower_id').eq('follower_id', followerId).eq('following_id', followingId).maybeSingle();
    if (error) this.handleError(error, 'Failed checking follow');
    return Boolean(data);
  }

  async follow(followerId: string, followingId: string): Promise<void> {
    const { error } = await this.db().from('social_follows').upsert({ follower_id: followerId, following_id: followingId });
    if (error) this.handleError(error, 'Failed creating follow');
  }

  async unfollow(followerId: string, followingId: string): Promise<void> {
    const { error } = await this.db().from('social_follows').delete().eq('follower_id', followerId).eq('following_id', followingId);
    if (error) this.handleError(error, 'Failed removing follow');
  }

  async getFollowingIds(userId: string): Promise<string[]> {
    const { data, error } = await this.db().from('social_follows').select('following_id').eq('follower_id', userId);
    if (error) this.handleError(error, 'Failed loading following');
    return (data || []).map((r: any) => r.following_id);
  }

  async getFollowerIds(userId: string): Promise<string[]> {
    const { data, error } = await this.db().from('social_follows').select('follower_id').eq('following_id', userId);
    if (error) this.handleError(error, 'Failed loading followers');
    return (data || []).map((r: any) => r.follower_id);
  }

  async getFollowRequest(requesterId: string, targetId: string): Promise<RawFollowRequestRecord | null> {
    const { data, error } = await this.db().from('social_follow_requests').select('*').eq('requester_id', requesterId).eq('target_id', targetId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading follow request');
    return data ? { id: data.id, requesterId: data.requester_id, targetId: data.target_id, status: data.status, createdAt: data.created_at, updatedAt: data.updated_at } : null;
  }

  async getFollowRequestById(id: string): Promise<RawFollowRequestRecord | null> {
    const { data, error } = await this.db().from('social_follow_requests').select('*').eq('id', id).maybeSingle();
    if (error) this.handleError(error, 'Failed loading follow request');
    return data ? { id: data.id, requesterId: data.requester_id, targetId: data.target_id, status: data.status, createdAt: data.created_at, updatedAt: data.updated_at } : null;
  }

  async listIncomingFollowRequests(targetId: string): Promise<RawFollowRequestRecord[]> {
    const { data, error } = await this.db().from('social_follow_requests').select('*').eq('target_id', targetId).eq('status', 'pending').order('created_at', { ascending: false });
    if (error) this.handleError(error, 'Failed loading follow requests');
    return (data || []).map((d: any) => ({ id: d.id, requesterId: d.requester_id, targetId: d.target_id, status: d.status, createdAt: d.created_at, updatedAt: d.updated_at }));
  }

  async upsertFollowRequest(requesterId: string, targetId: string, status: RawFollowRequestRecord['status']): Promise<RawFollowRequestRecord> {
    const { data, error } = await this.db().from('social_follow_requests').upsert({
      requester_id: requesterId, target_id: targetId, status, updated_at: new Date().toISOString()
    }, { onConflict: 'requester_id,target_id' }).select('*').single();
    if (error) this.handleError(error, 'Failed saving follow request');
    return { id: data.id, requesterId: data.requester_id, targetId: data.target_id, status: data.status, createdAt: data.created_at, updatedAt: data.updated_at };
  }

  async updateFollowRequestStatus(id: string, status: RawFollowRequestRecord['status']): Promise<RawFollowRequestRecord | null> {
    const { data, error } = await this.db().from('social_follow_requests').update({ status, updated_at: new Date().toISOString() }).eq('id', id).select('*').maybeSingle();
    if (error) this.handleError(error, 'Failed updating follow request');
    return data ? { id: data.id, requesterId: data.requester_id, targetId: data.target_id, status: data.status, createdAt: data.created_at, updatedAt: data.updated_at } : null;
  }

  async isBlockedEitherWay(uidA: string, uidB: string): Promise<boolean> {
    const { data, error } = await this.db().from('social_blocks').select('blocker_id').or(`and(blocker_id.eq.${uidA},blocked_id.eq.${uidB}),and(blocker_id.eq.${uidB},blocked_id.eq.${uidA})`).limit(1);
    if (error) this.handleError(error, 'Failed checking block');
    return Boolean(data && data.length > 0);
  }

  async listBlockedIds(blockerId: string): Promise<string[]> {
    const { data, error } = await this.db().from('social_blocks').select('blocked_id').eq('blocker_id', blockerId);
    if (error) this.handleError(error, 'Failed loading blocked users');
    return (data || []).map((r: any) => r.blocked_id);
  }

  async listAllBlockPairsInvolving(userId: string): Promise<Set<string>> {
    const { data, error } = await this.db().from('social_blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
    if (error) this.handleError(error, 'Failed loading blocks');
    const set = new Set<string>();
    for (const r of data || []) {
      set.add(r.blocker_id === userId ? r.blocked_id : r.blocker_id);
    }
    return set;
  }

  async block(blockerId: string, blockedId: string): Promise<void> {
    const { error } = await this.db().from('social_blocks').upsert({ blocker_id: blockerId, blocked_id: blockedId });
    if (error) this.handleError(error, 'Failed blocking user');
  }

  async unblock(blockerId: string, blockedId: string): Promise<void> {
    const { error } = await this.db().from('social_blocks').delete().eq('blocker_id', blockerId).eq('blocked_id', blockedId);
    if (error) this.handleError(error, 'Failed unblocking user');
  }

  async listMutedIds(muterId: string): Promise<string[]> {
    const { data, error } = await this.db().from('social_mutes').select('muted_id').eq('muter_id', muterId);
    if (error) this.handleError(error, 'Failed loading muted users');
    return (data || []).map((r: any) => r.muted_id);
  }

  async mute(muterId: string, mutedId: string): Promise<void> {
    const { error } = await this.db().from('social_mutes').upsert({ muter_id: muterId, muted_id: mutedId });
    if (error) this.handleError(error, 'Failed muting user');
  }

  async unmute(muterId: string, mutedId: string): Promise<void> {
    const { error } = await this.db().from('social_mutes').delete().eq('muter_id', muterId).eq('muted_id', mutedId);
    if (error) this.handleError(error, 'Failed unmuting user');
  }

  async createPost(post: Omit<RawSocialPostRecord, 'id' | 'isEdited' | 'editedAt' | 'createdAt' | 'updatedAt'>): Promise<RawSocialPostRecord> {
    const { data, error } = await this.db().from('social_posts').insert({
      author_id: post.authorId, post_type: post.postType, body: post.body, content_ref: post.contentRef,
      poll_question: post.pollQuestion, poll_options: post.pollOptions, poll_ends_at: post.pollEndsAt,
      visibility: post.visibility, moderation_status: post.moderationStatus
    }).select('*').single();
    if (error) this.handleError(error, 'Failed creating post');
    return mapPost(data);
  }

  async getPost(postId: string): Promise<RawSocialPostRecord | null> {
    const { data, error } = await this.db().from('social_posts').select('*').eq('id', postId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading post');
    return data ? mapPost(data) : null;
  }

  async listPosts(options: { authorId?: string; limit?: number; beforeIso?: string; includeModerated?: boolean }): Promise<RawSocialPostRecord[]> {
    let q = this.db().from('social_posts').select('*').order('created_at', { ascending: false }).limit(options.limit || 25);
    if (options.authorId) q = q.eq('author_id', options.authorId);
    if (!options.includeModerated) q = q.eq('moderation_status', 'active');
    if (options.beforeIso) q = q.lt('created_at', options.beforeIso);
    const { data, error } = await q;
    if (error) this.handleError(error, 'Failed listing posts');
    return (data || []).map(mapPost);
  }

  async updatePost(postId: string, patch: Partial<Pick<RawSocialPostRecord, 'body' | 'visibility' | 'contentRef' | 'moderationStatus' | 'isEdited' | 'editedAt'>>): Promise<RawSocialPostRecord | null> {
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.body !== undefined) dbPatch.body = patch.body;
    if (patch.visibility !== undefined) dbPatch.visibility = patch.visibility;
    if (patch.contentRef !== undefined) dbPatch.content_ref = patch.contentRef;
    if (patch.moderationStatus !== undefined) dbPatch.moderation_status = patch.moderationStatus;
    if (patch.isEdited !== undefined) dbPatch.is_edited = patch.isEdited;
    if (patch.editedAt !== undefined) dbPatch.edited_at = patch.editedAt;
    const { data, error } = await this.db().from('social_posts').update(dbPatch).eq('id', postId).select('*').maybeSingle();
    if (error) this.handleError(error, 'Failed updating post');
    return data ? mapPost(data) : null;
  }

  async deletePost(postId: string): Promise<void> {
    const { error } = await this.db().from('social_posts').delete().eq('id', postId);
    if (error) this.handleError(error, 'Failed deleting post');
  }

  async addPostMedia(media: { postId: string; ownerId: string; storagePath: string; mimeType: string; byteSize: number; altText: string }): Promise<SocialPostMedia> {
    const { data, error } = await this.db().from('social_post_media').insert({
      post_id: media.postId, owner_id: media.ownerId, storage_path: media.storagePath, mime_type: media.mimeType, byte_size: media.byteSize, alt_text: media.altText
    }).select('*').single();
    if (error) this.handleError(error, 'Failed attaching post media');
    const url = await this.getSignedMediaUrl('social-post-media', data.storage_path);
    return { id: data.id, url, mimeType: data.mime_type, byteSize: data.byte_size, altText: data.alt_text || '' };
  }

  async getPostMedia(postIds: string[]): Promise<Map<string, SocialPostMedia[]>> {
    const map = new Map<string, SocialPostMedia[]>();
    if (postIds.length === 0) return map;
    const { data, error } = await this.db().from('social_post_media').select('*').in('post_id', postIds);
    if (error) this.handleError(error, 'Failed loading post media');
    for (const row of data || []) {
      const url = await this.getSignedMediaUrl('social-post-media', row.storage_path);
      const list = map.get(row.post_id) || [];
      list.push({ id: row.id, url, mimeType: row.mime_type, byteSize: row.byte_size, altText: row.alt_text || '' });
      map.set(row.post_id, list);
    }
    return map;
  }

  async uploadPrivateMedia(bucket: 'social-avatars' | 'social-post-media' | 'social-story-media', path: string, bytes: Buffer, mimeType: string): Promise<string> {
    const { error } = await this.db().storage.from(bucket).upload(path, bytes, { contentType: mimeType, upsert: false });
    if (error) this.handleError(error, 'Failed uploading media');
    return path;
  }

  async getSignedMediaUrl(bucket: 'social-avatars' | 'social-post-media' | 'social-story-media', path: string, expiresInSec = 3600): Promise<string> {
    const { data, error } = await this.db().storage.from(bucket).createSignedUrl(path, expiresInSec);
    if (error || !data?.signedUrl) this.handleError(error || new Error('Missing signed URL'), 'Failed signing media URL');
    return data.signedUrl;
  }

  async deletePrivateMedia(bucket: 'social-avatars' | 'social-post-media' | 'social-story-media', path: string): Promise<void> {
    await this.db().storage.from(bucket).remove([path]);
  }

  async getPollVotes(postId: string): Promise<{ userId: string; optionId: string }[]> {
    const { data, error } = await this.db().from('social_poll_votes').select('user_id,option_id').eq('post_id', postId);
    if (error) this.handleError(error, 'Failed loading poll votes');
    return (data || []).map((r: any) => ({ userId: r.user_id, optionId: r.option_id }));
  }

  async castPollVote(postId: string, userId: string, optionId: string): Promise<void> {
    const { error } = await this.db().from('social_poll_votes').upsert({ post_id: postId, user_id: userId, option_id: optionId });
    if (error) this.handleError(error, 'Failed recording poll vote');
  }

  async getPostLikeCount(postId: string): Promise<number> {
    const { count, error } = await this.db().from('social_post_likes').select('*', { count: 'exact', head: true }).eq('post_id', postId);
    if (error) this.handleError(error, 'Failed counting likes');
    return count || 0;
  }

  async hasLikedPost(postId: string, userId: string): Promise<boolean> {
    const { data, error } = await this.db().from('social_post_likes').select('post_id').eq('post_id', postId).eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed checking like');
    return Boolean(data);
  }

  async setPostLike(postId: string, userId: string, liked: boolean): Promise<void> {
    if (liked) {
      const { error } = await this.db().from('social_post_likes').upsert({ post_id: postId, user_id: userId });
      if (error) this.handleError(error, 'Failed liking post');
    } else {
      const { error } = await this.db().from('social_post_likes').delete().eq('post_id', postId).eq('user_id', userId);
      if (error) this.handleError(error, 'Failed unliking post');
    }
  }

  async hasSavedPost(postId: string, userId: string): Promise<boolean> {
    const { data, error } = await this.db().from('social_post_saves').select('post_id').eq('post_id', postId).eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed checking save');
    return Boolean(data);
  }

  async setPostSave(postId: string, userId: string, saved: boolean): Promise<void> {
    if (saved) {
      const { error } = await this.db().from('social_post_saves').upsert({ post_id: postId, user_id: userId });
      if (error) this.handleError(error, 'Failed saving post');
    } else {
      const { error } = await this.db().from('social_post_saves').delete().eq('post_id', postId).eq('user_id', userId);
      if (error) this.handleError(error, 'Failed unsaving post');
    }
  }

  async getSavedPostIds(userId: string): Promise<string[]> {
    const { data, error } = await this.db().from('social_post_saves').select('post_id').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) this.handleError(error, 'Failed loading saved posts');
    return (data || []).map((r: any) => r.post_id);
  }

  async getHiddenPostIds(userId: string): Promise<Set<string>> {
    const { data, error } = await this.db().from('social_hidden_posts').select('post_id').eq('user_id', userId);
    if (error) this.handleError(error, 'Failed loading hidden posts');
    return new Set((data || []).map((r: any) => r.post_id));
  }

  async hidePost(postId: string, userId: string): Promise<void> {
    const { error } = await this.db().from('social_hidden_posts').upsert({ post_id: postId, user_id: userId });
    if (error) this.handleError(error, 'Failed hiding post');
  }

  async createComment(comment: Omit<RawSocialCommentRecord, 'id' | 'isEdited' | 'editedAt' | 'createdAt' | 'updatedAt'>): Promise<RawSocialCommentRecord> {
    const { data, error } = await this.db().from('social_comments').insert({
      post_id: comment.postId, author_id: comment.authorId, parent_comment_id: comment.parentCommentId, body: comment.body, moderation_status: comment.moderationStatus
    }).select('*').single();
    if (error) this.handleError(error, 'Failed creating comment');
    return mapComment(data);
  }

  async getComment(commentId: string): Promise<RawSocialCommentRecord | null> {
    const { data, error } = await this.db().from('social_comments').select('*').eq('id', commentId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading comment');
    return data ? mapComment(data) : null;
  }

  async listCommentsByPost(postId: string): Promise<RawSocialCommentRecord[]> {
    const { data, error } = await this.db().from('social_comments').select('*').eq('post_id', postId).order('created_at', { ascending: true });
    if (error) this.handleError(error, 'Failed listing comments');
    return (data || []).map(mapComment);
  }

  async getCommentCount(postId: string): Promise<number> {
    const { count, error } = await this.db().from('social_comments').select('*', { count: 'exact', head: true }).eq('post_id', postId).eq('moderation_status', 'active');
    if (error) this.handleError(error, 'Failed counting comments');
    return count || 0;
  }

  async updateComment(commentId: string, patch: Partial<Pick<RawSocialCommentRecord, 'body' | 'moderationStatus' | 'isEdited' | 'editedAt'>>): Promise<RawSocialCommentRecord | null> {
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.body !== undefined) dbPatch.body = patch.body;
    if (patch.moderationStatus !== undefined) dbPatch.moderation_status = patch.moderationStatus;
    if (patch.isEdited !== undefined) dbPatch.is_edited = patch.isEdited;
    if (patch.editedAt !== undefined) dbPatch.edited_at = patch.editedAt;
    const { data, error } = await this.db().from('social_comments').update(dbPatch).eq('id', commentId).select('*').maybeSingle();
    if (error) this.handleError(error, 'Failed updating comment');
    return data ? mapComment(data) : null;
  }

  async deleteComment(commentId: string): Promise<void> {
    const { error } = await this.db().from('social_comments').delete().eq('id', commentId);
    if (error) this.handleError(error, 'Failed deleting comment');
  }

  async getCommentLikeCount(commentId: string): Promise<number> {
    const { count, error } = await this.db().from('social_comment_likes').select('*', { count: 'exact', head: true }).eq('comment_id', commentId);
    if (error) this.handleError(error, 'Failed counting comment likes');
    return count || 0;
  }

  async hasLikedComment(commentId: string, userId: string): Promise<boolean> {
    const { data, error } = await this.db().from('social_comment_likes').select('comment_id').eq('comment_id', commentId).eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed checking comment like');
    return Boolean(data);
  }

  async setCommentLike(commentId: string, userId: string, liked: boolean): Promise<void> {
    if (liked) {
      const { error } = await this.db().from('social_comment_likes').upsert({ comment_id: commentId, user_id: userId });
      if (error) this.handleError(error, 'Failed liking comment');
    } else {
      const { error } = await this.db().from('social_comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId);
      if (error) this.handleError(error, 'Failed unliking comment');
    }
  }

  async hideComment(commentId: string, userId: string): Promise<void> {
    const { error } = await this.db().from('social_hidden_comments').upsert({ comment_id: commentId, user_id: userId });
    if (error) this.handleError(error, 'Failed hiding comment');
  }

  async getHiddenCommentIds(userId: string): Promise<Set<string>> {
    const { data, error } = await this.db().from('social_hidden_comments').select('comment_id').eq('user_id', userId);
    if (error) this.handleError(error, 'Failed loading hidden comments');
    return new Set((data || []).map((r: any) => r.comment_id));
  }

  async createStory(story: Omit<RawSocialStoryRecord, 'id' | 'createdAt' | 'expiresAt'>, nowIso: string): Promise<RawSocialStoryRecord> {
    const expiresAt = new Date(Date.parse(nowIso) + 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await this.db().from('social_stories').insert({
      author_id: story.authorId, story_type: story.storyType, caption: story.caption,
      background_style: story.backgroundStyle, visibility: story.visibility,
      moderation_status: story.moderationStatus, created_at: nowIso, expires_at: expiresAt
    }).select('*').single();
    if (error) this.handleError(error, 'Failed creating story');
    return mapStory(data);
  }

  async getStory(storyId: string): Promise<RawSocialStoryRecord | null> {
    const { data, error } = await this.db().from('social_stories').select('*').eq('id', storyId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading story');
    return data ? mapStory(data) : null;
  }

  async listActiveStories(nowIso: string, authorId?: string): Promise<RawSocialStoryRecord[]> {
    let q = this.db().from('social_stories').select('*').eq('moderation_status', 'active').gt('expires_at', nowIso).order('created_at', { ascending: false });
    if (authorId) q = q.eq('author_id', authorId);
    const { data, error } = await q;
    if (error) this.handleError(error, 'Failed listing active stories');
    return (data || []).map(mapStory);
  }

  async deleteStory(storyId: string): Promise<void> {
    const { error } = await this.db().from('social_stories').delete().eq('id', storyId);
    if (error) this.handleError(error, 'Failed deleting story');
  }

  async addStoryMedia(media: { storyId: string; ownerId: string; storagePath: string; mimeType: string; byteSize: number; durationSeconds?: number | null }): Promise<void> {
    const { error } = await this.db().from('social_story_media').insert({
      story_id: media.storyId, owner_id: media.ownerId, storage_path: media.storagePath,
      mime_type: media.mimeType, byte_size: media.byteSize, duration_seconds: media.durationSeconds ?? null
    });
    if (error) this.handleError(error, 'Failed saving story media');
  }

  async getStoryMedia(storyId: string): Promise<{ storagePath: string; mimeType: string } | null> {
    const { data, error } = await this.db().from('social_story_media').select('storage_path,mime_type').eq('story_id', storyId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading story media');
    return data ? { storagePath: data.storage_path, mimeType: data.mime_type } : null;
  }

  async recordStoryView(storyId: string, viewerId: string): Promise<void> {
    const { error } = await this.db().from('social_story_views').upsert({ story_id: storyId, viewer_id: viewerId });
    if (error) this.handleError(error, 'Failed recording story view');
  }

  async getStoryViewCount(storyId: string): Promise<number> {
    const { count, error } = await this.db().from('social_story_views').select('*', { count: 'exact', head: true }).eq('story_id', storyId);
    if (error) this.handleError(error, 'Failed counting story views');
    return count || 0;
  }

  async hasViewedStory(storyId: string, viewerId: string): Promise<boolean> {
    const { data, error } = await this.db().from('social_story_views').select('story_id').eq('story_id', storyId).eq('viewer_id', viewerId).maybeSingle();
    if (error) this.handleError(error, 'Failed checking story view');
    return Boolean(data);
  }

  async setStoryReaction(storyId: string, userId: string, reaction: SocialStoryReaction | null): Promise<void> {
    if (!reaction) {
      const { error } = await this.db().from('social_story_reactions').delete().eq('story_id', storyId).eq('user_id', userId);
      if (error) this.handleError(error, 'Failed removing story reaction');
    } else {
      const { error } = await this.db().from('social_story_reactions').upsert({ story_id: storyId, user_id: userId, reaction });
      if (error) this.handleError(error, 'Failed reacting to story');
    }
  }

  async getStoryReaction(storyId: string, userId: string): Promise<SocialStoryReaction | null> {
    const { data, error } = await this.db().from('social_story_reactions').select('reaction').eq('story_id', storyId).eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading story reaction');
    return data?.reaction ?? null;
  }

  async addStoryReply(storyId: string, authorId: string, body: string): Promise<RawStoryReplyRecord> {
    const { data, error } = await this.db().from('social_story_replies').insert({ story_id: storyId, author_id: authorId, body }).select('*').single();
    if (error) this.handleError(error, 'Failed replying to story');
    return { id: data.id, storyId: data.story_id, authorId: data.author_id, body: data.body, createdAt: data.created_at };
  }

  async getStoryReplies(storyId: string): Promise<RawStoryReplyRecord[]> {
    const { data, error } = await this.db().from('social_story_replies').select('*').eq('story_id', storyId).order('created_at', { ascending: true });
    if (error) this.handleError(error, 'Failed loading story replies');
    return (data || []).map((d: any) => ({ id: d.id, storyId: d.story_id, authorId: d.author_id, body: d.body, createdAt: d.created_at }));
  }

  async listStoryMutedIds(muterId: string): Promise<string[]> {
    const { data, error } = await this.db().from('social_story_mutes').select('muted_id').eq('muter_id', muterId);
    if (error) this.handleError(error, 'Failed loading story mutes');
    return (data || []).map((r: any) => r.muted_id);
  }

  async setStoryMute(muterId: string, mutedId: string, muted: boolean): Promise<void> {
    if (muted) {
      const { error } = await this.db().from('social_story_mutes').upsert({ muter_id: muterId, muted_id: mutedId });
      if (error) this.handleError(error, 'Failed muting stories');
    } else {
      const { error } = await this.db().from('social_story_mutes').delete().eq('muter_id', muterId).eq('muted_id', mutedId);
      if (error) this.handleError(error, 'Failed unmuting stories');
    }
  }

  async cleanupExpiredStoriesAndSignals(): Promise<{ deletedStories: number; deletedSignals: number }> {
    const { data, error } = await this.db().rpc('social_cleanup_expired_artifacts');
    if (error) this.handleError(error, 'Failed cleaning expired stories');
    const row = Array.isArray(data) ? data[0] : data;
    return { deletedStories: Number(row?.deleted_stories || 0), deletedSignals: Number(row?.deleted_signals || 0) };
  }

  async getOrCreateDirectConversation(uidA: string, uidB: string, recipientStatus: 'active' | 'request'): Promise<RawConversationRecord> {
    const pairKey = [uidA, uidB].sort().join(':');
    const { data: existing, error: findErr } = await this.db().from('social_conversations').select('*').eq('direct_pair_key', pairKey).maybeSingle();
    if (findErr) this.handleError(findErr, 'Failed checking conversation');
    if (existing) {
      return { id: existing.id, directPairKey: existing.direct_pair_key, createdAt: existing.created_at, lastMessageAt: existing.last_message_at, lastMessagePreview: existing.last_message_preview || '' };
    }
    const { data: created, error: createErr } = await this.db().from('social_conversations').insert({ direct_pair_key: pairKey }).select('*').single();
    if (createErr) this.handleError(createErr, 'Failed creating conversation');
    const { error: memErr } = await this.db().from('social_conversation_members').insert([
      { conversation_id: created.id, user_id: uidA, membership_status: 'active' },
      { conversation_id: created.id, user_id: uidB, membership_status: recipientStatus }
    ]);
    if (memErr) this.handleError(memErr, 'Failed adding conversation members');
    return { id: created.id, directPairKey: created.direct_pair_key, createdAt: created.created_at, lastMessageAt: created.last_message_at, lastMessagePreview: created.last_message_preview || '' };
  }

  async getConversation(conversationId: string): Promise<RawConversationRecord | null> {
    const { data, error } = await this.db().from('social_conversations').select('*').eq('id', conversationId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading conversation');
    return data ? { id: data.id, directPairKey: data.direct_pair_key, createdAt: data.created_at, lastMessageAt: data.last_message_at, lastMessagePreview: data.last_message_preview || '' } : null;
  }

  async getConversationMember(conversationId: string, userId: string): Promise<RawConversationMemberRecord | null> {
    const { data, error } = await this.db().from('social_conversation_members').select('*').eq('conversation_id', conversationId).eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading conversation member');
    return data ? { conversationId: data.conversation_id, userId: data.user_id, membershipStatus: data.membership_status, lastReadAt: data.last_read_at ?? null, muted: Boolean(data.muted), joinedAt: data.joined_at } : null;
  }

  async getConversationMembers(conversationId: string): Promise<RawConversationMemberRecord[]> {
    const { data, error } = await this.db().from('social_conversation_members').select('*').eq('conversation_id', conversationId);
    if (error) this.handleError(error, 'Failed loading conversation members');
    return (data || []).map((d: any) => ({ conversationId: d.conversation_id, userId: d.user_id, membershipStatus: d.membership_status, lastReadAt: d.last_read_at ?? null, muted: Boolean(d.muted), joinedAt: d.joined_at }));
  }

  async listConversationsForUser(userId: string): Promise<RawConversationMemberRecord[]> {
    const { data, error } = await this.db().from('social_conversation_members').select('*').eq('user_id', userId).in('membership_status', ['active', 'request']);
    if (error) this.handleError(error, 'Failed listing conversations');
    return (data || []).map((d: any) => ({ conversationId: d.conversation_id, userId: d.user_id, membershipStatus: d.membership_status, lastReadAt: d.last_read_at ?? null, muted: Boolean(d.muted), joinedAt: d.joined_at }));
  }

  async updateConversationMember(conversationId: string, userId: string, patch: Partial<Pick<RawConversationMemberRecord, 'membershipStatus' | 'lastReadAt' | 'muted'>>): Promise<void> {
    const dbPatch: Record<string, unknown> = {};
    if (patch.membershipStatus !== undefined) dbPatch.membership_status = patch.membershipStatus;
    if (patch.lastReadAt !== undefined) dbPatch.last_read_at = patch.lastReadAt;
    if (patch.muted !== undefined) dbPatch.muted = patch.muted;
    const { error } = await this.db().from('social_conversation_members').update(dbPatch).eq('conversation_id', conversationId).eq('user_id', userId);
    if (error) this.handleError(error, 'Failed updating conversation member');
  }

  async createMessage(conversationId: string, senderId: string, body: string): Promise<RawMessageRecord> {
    const { data, error } = await this.db().from('social_messages').insert({ conversation_id: conversationId, sender_id: senderId, body }).select('*').single();
    if (error) this.handleError(error, 'Failed sending message');
    await this.db().from('social_conversations').update({ last_message_at: data.created_at, last_message_preview: body.slice(0, 120) }).eq('id', conversationId);
    return { id: data.id, conversationId: data.conversation_id, senderId: data.sender_id, body: data.body, deliveredAt: data.delivered_at, readAt: data.read_at ?? null, moderationStatus: data.moderation_status, createdAt: data.created_at };
  }

  async listMessages(conversationId: string, limit = 50): Promise<RawMessageRecord[]> {
    const { data, error } = await this.db().from('social_messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(limit);
    if (error) this.handleError(error, 'Failed loading messages');
    return (data || []).reverse().map((d: any) => ({ id: d.id, conversationId: d.conversation_id, senderId: d.sender_id, body: d.body, deliveredAt: d.delivered_at, readAt: d.read_at ?? null, moderationStatus: d.moderation_status, createdAt: d.created_at }));
  }

  async markConversationRead(conversationId: string, readerId: string, readAtIso: string): Promise<void> {
    await this.db().from('social_messages').update({ read_at: readAtIso }).eq('conversation_id', conversationId).neq('sender_id', readerId).is('read_at', null);
    await this.db().from('social_conversation_members').update({ last_read_at: readAtIso }).eq('conversation_id', conversationId).eq('user_id', readerId);
  }

  async getUnreadMessageCount(conversationId: string, userId: string): Promise<number> {
    const { count, error } = await this.db().from('social_messages').select('*', { count: 'exact', head: true }).eq('conversation_id', conversationId).neq('sender_id', userId).is('read_at', null);
    if (error) this.handleError(error, 'Failed counting unread messages');
    return count || 0;
  }

  async createNotification(entry: Omit<RawNotificationRecord, 'id' | 'readAt' | 'createdAt'>): Promise<RawNotificationRecord | null> {
    const { data, error } = await this.db().from('social_notifications').insert({
      recipient_id: entry.recipientId, actor_id: entry.actorId, type: entry.type,
      target_type: entry.targetType, target_id: entry.targetId, summary: entry.summary, dedup_key: entry.dedupKey
    }).select('*').maybeSingle();
    if (error) {
      if (String(error.code) === '23505') return null; // deduplicated
      this.handleError(error, 'Failed creating notification');
    }
    return data ? { id: data.id, recipientId: data.recipient_id, actorId: data.actor_id, type: data.type, targetType: data.target_type, targetId: data.target_id, summary: data.summary, dedupKey: data.dedup_key, readAt: data.read_at, createdAt: data.created_at } : null;
  }

  async listNotifications(recipientId: string, limit = 50): Promise<RawNotificationRecord[]> {
    const { data, error } = await this.db().from('social_notifications').select('*').eq('recipient_id', recipientId).order('created_at', { ascending: false }).limit(limit);
    if (error) this.handleError(error, 'Failed loading notifications');
    return (data || []).map((d: any) => ({ id: d.id, recipientId: d.recipient_id, actorId: d.actor_id, type: d.type, targetType: d.target_type, targetId: d.target_id, summary: d.summary, dedupKey: d.dedup_key, readAt: d.read_at, createdAt: d.created_at }));
  }

  async markNotificationRead(notificationId: string, recipientId: string): Promise<void> {
    const { error } = await this.db().from('social_notifications').update({ read_at: new Date().toISOString() }).eq('id', notificationId).eq('recipient_id', recipientId);
    if (error) this.handleError(error, 'Failed marking notification read');
  }

  async markAllNotificationsRead(recipientId: string): Promise<void> {
    const { error } = await this.db().from('social_notifications').update({ read_at: new Date().toISOString() }).eq('recipient_id', recipientId).is('read_at', null);
    if (error) this.handleError(error, 'Failed marking notifications read');
  }

  async createCall(callerId: string, calleeId: string, callType: SocialCallType): Promise<RawCallRecord> {
    const { data, error } = await this.db().from('social_call_sessions').insert({ caller_id: callerId, callee_id: calleeId, call_type: callType, status: 'ringing' }).select('*').single();
    if (error) this.handleError(error, 'Failed creating call');
    await this.db().from('social_call_participants').insert([
      { call_id: data.id, user_id: callerId, role: 'caller', joined_at: new Date().toISOString() },
      { call_id: data.id, user_id: calleeId, role: 'callee' }
    ]);
    return { id: data.id, callerId: data.caller_id, calleeId: data.callee_id, callType: data.call_type, status: data.status, startedAt: data.started_at, connectedAt: data.connected_at, endedAt: data.ended_at, durationSeconds: data.duration_seconds || 0, endReason: data.end_reason };
  }

  async getCall(callId: string): Promise<RawCallRecord | null> {
    const { data, error } = await this.db().from('social_call_sessions').select('*').eq('id', callId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading call');
    return data ? { id: data.id, callerId: data.caller_id, calleeId: data.callee_id, callType: data.call_type, status: data.status, startedAt: data.started_at, connectedAt: data.connected_at, endedAt: data.ended_at, durationSeconds: data.duration_seconds || 0, endReason: data.end_reason } : null;
  }

  async listCallsForUser(userId: string, limit = 30): Promise<RawCallRecord[]> {
    const { data, error } = await this.db().from('social_call_sessions').select('*').or(`caller_id.eq.${userId},callee_id.eq.${userId}`).order('started_at', { ascending: false }).limit(limit);
    if (error) this.handleError(error, 'Failed loading calls');
    return (data || []).map((d: any) => ({ id: d.id, callerId: d.caller_id, calleeId: d.callee_id, callType: d.call_type, status: d.status, startedAt: d.started_at, connectedAt: d.connected_at, endedAt: d.ended_at, durationSeconds: d.duration_seconds || 0, endReason: d.end_reason }));
  }

  async updateCall(callId: string, patch: Partial<Pick<RawCallRecord, 'status' | 'connectedAt' | 'endedAt' | 'durationSeconds' | 'endReason'>>): Promise<RawCallRecord | null> {
    const dbPatch: Record<string, unknown> = {};
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.connectedAt !== undefined) dbPatch.connected_at = patch.connectedAt;
    if (patch.endedAt !== undefined) dbPatch.ended_at = patch.endedAt;
    if (patch.durationSeconds !== undefined) dbPatch.duration_seconds = patch.durationSeconds;
    if (patch.endReason !== undefined) dbPatch.end_reason = patch.endReason;
    const { data, error } = await this.db().from('social_call_sessions').update(dbPatch).eq('id', callId).select('*').maybeSingle();
    if (error) this.handleError(error, 'Failed updating call');
    return data ? { id: data.id, callerId: data.caller_id, calleeId: data.callee_id, callType: data.call_type, status: data.status, startedAt: data.started_at, connectedAt: data.connected_at, endedAt: data.ended_at, durationSeconds: data.duration_seconds || 0, endReason: data.end_reason } : null;
  }

  async addCallSignal(signal: Omit<SocialCallSignal, 'id' | 'createdAt'>): Promise<SocialCallSignal> {
    const { data, error } = await this.db().from('social_call_signals').insert({
      call_id: signal.callId, sender_id: signal.senderId, recipient_id: signal.recipientId, signal_type: signal.signalType, payload: signal.payload
    }).select('*').single();
    if (error) this.handleError(error, 'Failed sending call signal');
    return { id: data.id, callId: data.call_id, senderId: data.sender_id, recipientId: data.recipient_id, signalType: data.signal_type, payload: data.payload, createdAt: data.created_at };
  }

  async listCallSignals(callId: string, sinceIso?: string): Promise<SocialCallSignal[]> {
    let q = this.db().from('social_call_signals').select('*').eq('call_id', callId).order('created_at', { ascending: true });
    if (sinceIso) q = q.gt('created_at', sinceIso);
    const { data, error } = await q;
    if (error) this.handleError(error, 'Failed loading call signals');
    return (data || []).map((d: any) => ({ id: d.id, callId: d.call_id, senderId: d.sender_id, recipientId: d.recipient_id, signalType: d.signal_type, payload: d.payload, createdAt: d.created_at }));
  }

  async createReport(report: Omit<RawReportRecord, 'id' | 'status' | 'resolutionNote' | 'createdAt' | 'updatedAt'>): Promise<RawReportRecord> {
    const { data, error } = await this.db().from('social_reports').insert({
      reporter_id: report.reporterId, target_type: report.targetType, target_id: report.targetId, category: report.category, details: report.details
    }).select('*').single();
    if (error) this.handleError(error, 'Failed creating report');
    return { id: data.id, reporterId: data.reporter_id, targetType: data.target_type, targetId: data.target_id, category: data.category, details: data.details, status: data.status, resolutionNote: data.resolution_note, createdAt: data.created_at, updatedAt: data.updated_at };
  }

  async getReport(reportId: string): Promise<RawReportRecord | null> {
    const { data, error } = await this.db().from('social_reports').select('*').eq('id', reportId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading report');
    return data ? { id: data.id, reporterId: data.reporter_id, targetType: data.target_type, targetId: data.target_id, category: data.category, details: data.details, status: data.status, resolutionNote: data.resolution_note, createdAt: data.created_at, updatedAt: data.updated_at } : null;
  }

  async listReports(status?: SocialReportStatus): Promise<RawReportRecord[]> {
    let q = this.db().from('social_reports').select('*').order('created_at', { ascending: false }).limit(100);
    if (status) q = q.eq('status', status);
    const { data, error } = await q;
    if (error) this.handleError(error, 'Failed listing reports');
    return (data || []).map((d: any) => ({ id: d.id, reporterId: d.reporter_id, targetType: d.target_type, targetId: d.target_id, category: d.category, details: d.details, status: d.status, resolutionNote: d.resolution_note, createdAt: d.created_at, updatedAt: d.updated_at }));
  }

  async updateReport(reportId: string, patch: Partial<Pick<RawReportRecord, 'status' | 'resolutionNote'>>): Promise<RawReportRecord | null> {
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.resolutionNote !== undefined) dbPatch.resolution_note = patch.resolutionNote;
    const { data, error } = await this.db().from('social_reports').update(dbPatch).eq('id', reportId).select('*').maybeSingle();
    if (error) this.handleError(error, 'Failed updating report');
    return data ? { id: data.id, reporterId: data.reporter_id, targetType: data.target_type, targetId: data.target_id, category: data.category, details: data.details, status: data.status, resolutionNote: data.resolution_note, createdAt: data.created_at, updatedAt: data.updated_at } : null;
  }

  async addModerationAction(action: Omit<SocialModerationAction, 'id' | 'createdAt'>): Promise<SocialModerationAction> {
    const { data, error } = await this.db().from('social_moderation_actions').insert({
      moderator_id: action.moderatorId, report_id: action.reportId, target_type: action.targetType, target_id: action.targetId, action_type: action.actionType, reason: action.reason, expires_at: action.expiresAt
    }).select('*').single();
    if (error) this.handleError(error, 'Failed logging moderation action');
    return { id: data.id, moderatorId: data.moderator_id, reportId: data.report_id, targetType: data.target_type, targetId: data.target_id, actionType: data.action_type, reason: data.reason, expiresAt: data.expires_at, createdAt: data.created_at };
  }

  async listModerationActions(limit = 50): Promise<SocialModerationAction[]> {
    const { data, error } = await this.db().from('social_moderation_actions').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) this.handleError(error, 'Failed listing moderation actions');
    return (data || []).map((d: any) => ({ id: d.id, moderatorId: d.moderator_id, reportId: d.report_id, targetType: d.target_type, targetId: d.target_id, actionType: d.action_type, reason: d.reason, expiresAt: d.expires_at, createdAt: d.created_at }));
  }

  async getFeedbackVote(userId: string): Promise<RawFeedbackVoteRecord | null> {
    const { data, error } = await this.db().from('social_feedback_votes').select('*').eq('user_id', userId).maybeSingle();
    if (error) this.handleError(error, 'Failed loading feedback vote');
    return data ? { userId: data.user_id, vote: data.vote, comment: data.comment ?? null, createdAt: data.created_at, updatedAt: data.updated_at } : null;
  }

  async upsertFeedbackVote(userId: string, vote: SocialFeedbackVote, comment: string | null): Promise<RawFeedbackVoteRecord> {
    const { data, error } = await this.db().from('social_feedback_votes').upsert({
      user_id: userId, vote, comment, updated_at: new Date().toISOString()
    }).select('*').single();
    if (error) this.handleError(error, 'Failed recording feedback vote');
    return { userId: data.user_id, vote: data.vote, comment: data.comment ?? null, createdAt: data.created_at, updatedAt: data.updated_at };
  }

  async getFeedbackTotals(): Promise<{ likeCount: number; notLikeCount: number; totalCount: number; likePercent: number; notLikePercent: number }> {
    const { data, error } = await this.db().rpc('social_get_feedback_totals');
    if (error) this.handleError(error, 'Failed calculating feedback totals');
    const row = Array.isArray(data) ? data[0] : data;
    return {
      likeCount: Number(row?.like_count || 0),
      notLikeCount: Number(row?.not_like_count || 0),
      totalCount: Number(row?.total_count || 0),
      likePercent: Number(row?.like_percent || 0),
      notLikePercent: Number(row?.not_like_percent || 0)
    };
  }

  async addAuditLog(entry: Omit<SocialAuditLog, 'id' | 'createdAt'>): Promise<SocialAuditLog> {
    const { data, error } = await this.db().from('social_admin_audit_logs').insert({
      actor_id: entry.actorId, actor_email: entry.actorEmail, action: entry.action, target_type: entry.targetType,
      target_id: entry.targetId, reason: entry.reason, before_state: entry.beforeState, after_state: entry.afterState
    }).select('*').single();
    if (error) this.handleError(error, 'Failed writing audit log');
    return { id: data.id, actorId: data.actor_id, actorEmail: data.actor_email, action: data.action, targetType: data.target_type, targetId: data.target_id, reason: data.reason, beforeState: data.before_state, afterState: data.after_state, createdAt: data.created_at };
  }

  async listAuditLogs(limit = 50): Promise<SocialAuditLog[]> {
    const { data, error } = await this.db().from('social_admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) this.handleError(error, 'Failed listing audit logs');
    return (data || []).map((d: any) => ({ id: d.id, actorId: d.actor_id, actorEmail: d.actor_email, action: d.action, targetType: d.target_type, targetId: d.target_id, reason: d.reason, beforeState: d.before_state, afterState: d.after_state, createdAt: d.created_at }));
  }

  async addSecurityEvent(entry: { eventType: string; severity: 'info' | 'warning' | 'high'; userId?: string | null; ipHash?: string | null; route?: string | null; detail?: string | null }): Promise<void> {
    await this.db().from('social_security_events').insert({
      event_type: entry.eventType, severity: entry.severity, user_id: entry.userId ?? null,
      ip_hash: entry.ipHash ?? null, route: entry.route ?? null, detail: entry.detail ?? null
    });
  }
}

export function toProfileSummary(profile: SocialProfile): SocialProfileSummary {
  return {
    userId: profile.userId,
    handle: profile.handle,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    isPrivate: profile.isPrivate,
    status: profile.status
  };
}
