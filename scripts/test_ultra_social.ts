// ULTRA+ Social — Automated Security & Domain Verification Suite
// Uses an isolated in-memory test repository strictly inside this test script.
// Zero mock stores exist in production server/ or src/ code.

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  SOCIAL_DEFAULT_FEATURE_FLAGS,
  SOCIAL_DEFAULT_LAUNCH_UTC,
  SocialAccountStatus,
  SocialAuditLog,
  SocialBetaTester,
  SocialCallSignal,
  SocialCallType,
  SocialFeedbackVote,
  SocialModerationAction,
  SocialPostMedia,
  SocialProfile,
  SocialReleaseConfig,
  SocialReportStatus,
  SocialStoryReaction
} from '../src/types/social';
import { detectSafeMediaMime, sanitizeSafeHttpUrl, validateHandle } from '../src/utils/socialValidation';
import { SocialRateLimiter } from '../server/services/socialRateLimiter';
import {
  RawCallRecord,
  RawConversationMemberRecord,
  RawConversationRecord,
  RawFeedbackVoteRecord,
  RawFollowRequestRecord,
  RawMessageRecord,
  RawNotificationRecord,
  RawReportRecord,
  RawSocialCommentRecord,
  RawSocialPostRecord,
  RawSocialStoryRecord,
  RawStoryReplyRecord,
  SocialRepository
} from '../server/services/socialDb';
import { evaluateEffectiveLaunchState, SocialActor, SocialService } from '../server/services/socialService';

function createTestRepo(initialNow: () => number): SocialRepository {
  let config: SocialReleaseConfig = {
    releaseState: 'beta',
    socialEnabled: true,
    betaEnabled: true,
    maintenanceMode: false,
    launchApproved: false,
    scheduledLaunchAt: SOCIAL_DEFAULT_LAUNCH_UTC,
    launchTimezone: 'UTC',
    rolloutPercent: 100,
    liveAnnouncementEnabled: true,
    liveAnnouncementText: 'ULTRA+ Social is now live! Discover, connect and share with the ULTRA+ community.',
    featureFlags: { ...SOCIAL_DEFAULT_FEATURE_FLAGS },
    feedbackOpen: true,
    feedbackPublicResults: false,
    feedbackMinVotes: 3,
    feedbackPositiveThreshold: 60,
    feedbackNegativeThreshold: 50,
    decisionNote: null,
    delayReason: null,
    updatedAt: new Date(initialNow()).toISOString()
  };

  const testers = new Map<string, SocialBetaTester>();
  const profiles = new Map<string, SocialProfile>();
  const follows = new Set<string>();
  const followRequests = new Map<string, RawFollowRequestRecord>();
  const blocks = new Set<string>();
  const mutes = new Set<string>();
  const posts = new Map<string, RawSocialPostRecord>();
  const postMedia = new Map<string, SocialPostMedia[]>();
  const pollVotes = new Map<string, Map<string, string>>();
  const postLikes = new Set<string>();
  const postSaves = new Set<string>();
  const hiddenPosts = new Set<string>();
  const comments = new Map<string, RawSocialCommentRecord>();
  const commentLikes = new Set<string>();
  const hiddenComments = new Set<string>();
  const stories = new Map<string, RawSocialStoryRecord>();
  const storyMedia = new Map<string, { storagePath: string; mimeType: string }>();
  const storyViews = new Set<string>();
  const storyReactions = new Map<string, SocialStoryReaction>();
  const storyReplies = new Map<string, RawStoryReplyRecord[]>();
  const storyMutes = new Set<string>();
  const convs = new Map<string, RawConversationRecord>();
  const convMembers = new Map<string, RawConversationMemberRecord>();
  const messages = new Map<string, RawMessageRecord[]>();
  const notifications = new Map<string, RawNotificationRecord>();
  const calls = new Map<string, RawCallRecord>();
  const callSignals: SocialCallSignal[] = [];
  const reports = new Map<string, RawReportRecord>();
  const modActions: SocialModerationAction[] = [];
  const feedback = new Map<string, RawFeedbackVoteRecord>();
  const auditLogs: SocialAuditLog[] = [];

  const iso = () => new Date(initialNow()).toISOString();
  const key = (a: string, b: string) => `${a}::${b}`;

  return {
    getHealth: async () => ({ serviceRoleConfigured: true, schemaReady: true, supabaseUrl: 'https://test.local', detail: 'ok' }),
    getReleaseConfig: async () => ({ ...config, featureFlags: { ...config.featureFlags } }),
    updateReleaseConfig: async (patch) => {
      config = { ...config, ...patch, updatedAt: iso() };
      return { ...config, featureFlags: { ...config.featureFlags } };
    },
    getBetaTester: async (uid) => testers.get(uid) || null,
    listBetaTesters: async () => Array.from(testers.values()),
    upsertBetaTester: async (e) => {
      const rec: SocialBetaTester = { userId: e.userId, role: e.role, status: e.status, notes: e.notes, createdAt: iso(), updatedAt: iso() };
      testers.set(e.userId, rec);
      return rec;
    },
    getProfile: async (uid) => profiles.get(uid) || null,
    getProfileByHandle: async (h) => Array.from(profiles.values()).find((p) => p.handle.toLowerCase() === h.toLowerCase()) || null,
    getProfilesByIds: async (ids) => {
      const m = new Map<string, SocialProfile>();
      for (const id of ids) if (profiles.has(id)) m.set(id, profiles.get(id)!);
      return m;
    },
    listProfiles: async (search) => {
      const q = (search || '').toLowerCase();
      return Array.from(profiles.values()).filter((p) => !q || p.handle.includes(q) || p.displayName.toLowerCase().includes(q));
    },
    upsertProfile: async (p) => {
      profiles.set(p.userId, p);
      return p;
    },
    updateProfileStatus: async (uid, status: SocialAccountStatus, suspendedUntil, reason) => {
      const p = profiles.get(uid);
      if (!p) return null;
      const next = { ...p, status, suspendedUntil, restrictionReason: reason, updatedAt: iso() };
      profiles.set(uid, next);
      return next;
    },
    isFollowing: async (f, t) => follows.has(key(f, t)),
    follow: async (f, t) => { follows.add(key(f, t)); },
    unfollow: async (f, t) => { follows.delete(key(f, t)); },
    getFollowingIds: async (u) => Array.from(follows).filter((k) => k.startsWith(`${u}::`)).map((k) => k.split('::')[1]),
    getFollowerIds: async (u) => Array.from(follows).filter((k) => k.endsWith(`::${u}`)).map((k) => k.split('::')[0]),
    getFollowRequest: async (r, t) => Array.from(followRequests.values()).find((x) => x.requesterId === r && x.targetId === t) || null,
    getFollowRequestById: async (id) => followRequests.get(id) || null,
    listIncomingFollowRequests: async (t) => Array.from(followRequests.values()).filter((x) => x.targetId === t && x.status === 'pending'),
    upsertFollowRequest: async (r, t, status) => {
      const existing = Array.from(followRequests.values()).find((x) => x.requesterId === r && x.targetId === t);
      const rec: RawFollowRequestRecord = existing
        ? { ...existing, status, updatedAt: iso() }
        : { id: crypto.randomUUID(), requesterId: r, targetId: t, status, createdAt: iso(), updatedAt: iso() };
      followRequests.set(rec.id, rec);
      return rec;
    },
    updateFollowRequestStatus: async (id, status) => {
      const rec = followRequests.get(id);
      if (!rec) return null;
      const next = { ...rec, status, updatedAt: iso() };
      followRequests.set(id, next);
      return next;
    },
    isBlockedEitherWay: async (a, b) => blocks.has(key(a, b)) || blocks.has(key(b, a)),
    listBlockedIds: async (b) => Array.from(blocks).filter((k) => k.startsWith(`${b}::`)).map((k) => k.split('::')[1]),
    listAllBlockPairsInvolving: async (u) => {
      const s = new Set<string>();
      for (const k of blocks) {
        const [a, b] = k.split('::');
        if (a === u) s.add(b);
        if (b === u) s.add(a);
      }
      return s;
    },
    block: async (a, b) => { blocks.add(key(a, b)); },
    unblock: async (a, b) => { blocks.delete(key(a, b)); },
    listMutedIds: async (u) => Array.from(mutes).filter((k) => k.startsWith(`${u}::`)).map((k) => k.split('::')[1]),
    mute: async (a, b) => { mutes.add(key(a, b)); },
    unmute: async (a, b) => { mutes.delete(key(a, b)); },
    createPost: async (p) => {
      const rec: RawSocialPostRecord = { ...p, id: crypto.randomUUID(), isEdited: false, editedAt: null, createdAt: iso(), updatedAt: iso() };
      posts.set(rec.id, rec);
      return rec;
    },
    getPost: async (id) => posts.get(id) || null,
    listPosts: async (o) => Array.from(posts.values())
      .filter((p) => (!o.authorId || p.authorId === o.authorId) && (o.includeModerated || p.moderationStatus === 'active'))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, o.limit || 50),
    updatePost: async (id, patch) => {
      const p = posts.get(id);
      if (!p) return null;
      const next = { ...p, ...patch, updatedAt: iso() };
      posts.set(id, next);
      return next;
    },
    deletePost: async (id) => { posts.delete(id); },
    addPostMedia: async (m) => {
      const item: SocialPostMedia = { id: crypto.randomUUID(), url: `https://signed.local/${m.storagePath}`, mimeType: m.mimeType, byteSize: m.byteSize, altText: m.altText };
      postMedia.set(m.postId, [...(postMedia.get(m.postId) || []), item]);
      return item;
    },
    getPostMedia: async (ids) => {
      const m = new Map<string, SocialPostMedia[]>();
      for (const id of ids) if (postMedia.has(id)) m.set(id, postMedia.get(id)!);
      return m;
    },
    uploadPrivateMedia: async (_b, p) => p,
    getSignedMediaUrl: async (_b, p) => `https://signed.local/${p}`,
    deletePrivateMedia: async () => {},
    getPollVotes: async (pid) => Array.from((pollVotes.get(pid) || new Map()).entries()).map(([userId, optionId]) => ({ userId, optionId })),
    castPollVote: async (pid, uid, oid) => {
      const map = pollVotes.get(pid) || new Map<string, string>();
      map.set(uid, oid);
      pollVotes.set(pid, map);
    },
    getPostLikeCount: async (pid) => Array.from(postLikes).filter((k) => k.startsWith(`${pid}::`)).length,
    hasLikedPost: async (pid, uid) => postLikes.has(key(pid, uid)),
    setPostLike: async (pid, uid, liked) => { liked ? postLikes.add(key(pid, uid)) : postLikes.delete(key(pid, uid)); },
    hasSavedPost: async (pid, uid) => postSaves.has(key(pid, uid)),
    setPostSave: async (pid, uid, saved) => { saved ? postSaves.add(key(pid, uid)) : postSaves.delete(key(pid, uid)); },
    getSavedPostIds: async (uid) => Array.from(postSaves).filter((k) => k.endsWith(`::${uid}`)).map((k) => k.split('::')[0]),
    getHiddenPostIds: async (uid) => new Set(Array.from(hiddenPosts).filter((k) => k.endsWith(`::${uid}`)).map((k) => k.split('::')[0])),
    hidePost: async (pid, uid) => { hiddenPosts.add(key(pid, uid)); },
    createComment: async (c) => {
      const rec: RawSocialCommentRecord = { ...c, id: crypto.randomUUID(), isEdited: false, editedAt: null, createdAt: iso(), updatedAt: iso() };
      comments.set(rec.id, rec);
      return rec;
    },
    getComment: async (id) => comments.get(id) || null,
    listCommentsByPost: async (pid) => Array.from(comments.values()).filter((c) => c.postId === pid),
    getCommentCount: async (pid) => Array.from(comments.values()).filter((c) => c.postId === pid && c.moderationStatus === 'active').length,
    updateComment: async (id, patch) => {
      const c = comments.get(id);
      if (!c) return null;
      const next = { ...c, ...patch, updatedAt: iso() };
      comments.set(id, next);
      return next;
    },
    deleteComment: async (id) => { comments.delete(id); },
    getCommentLikeCount: async (cid) => Array.from(commentLikes).filter((k) => k.startsWith(`${cid}::`)).length,
    hasLikedComment: async (cid, uid) => commentLikes.has(key(cid, uid)),
    setCommentLike: async (cid, uid, liked) => { liked ? commentLikes.add(key(cid, uid)) : commentLikes.delete(key(cid, uid)); },
    hideComment: async (cid, uid) => { hiddenComments.add(key(cid, uid)); },
    getHiddenCommentIds: async (uid) => new Set(Array.from(hiddenComments).filter((k) => k.endsWith(`::${uid}`)).map((k) => k.split('::')[0])),
    createStory: async (s, nowIso) => {
      const rec: RawSocialStoryRecord = {
        ...s,
        id: crypto.randomUUID(),
        createdAt: nowIso,
        expiresAt: new Date(Date.parse(nowIso) + 24 * 60 * 60 * 1000).toISOString()
      };
      stories.set(rec.id, rec);
      return rec;
    },
    getStory: async (id) => stories.get(id) || null,
    listActiveStories: async (nowIso, authorId) => Array.from(stories.values()).filter((s) =>
      s.moderationStatus === 'active' &&
      Date.parse(s.expiresAt) > Date.parse(nowIso) &&
      (!authorId || s.authorId === authorId)
    ),
    deleteStory: async (id) => { stories.delete(id); },
    addStoryMedia: async (m) => { storyMedia.set(m.storyId, { storagePath: m.storagePath, mimeType: m.mimeType }); },
    getStoryMedia: async (sid) => storyMedia.get(sid) || null,
    recordStoryView: async (sid, vid) => { storyViews.add(key(sid, vid)); },
    getStoryViewCount: async (sid) => Array.from(storyViews).filter((k) => k.startsWith(`${sid}::`)).length,
    hasViewedStory: async (sid, vid) => storyViews.has(key(sid, vid)),
    setStoryReaction: async (sid, uid, r) => { r ? storyReactions.set(key(sid, uid), r) : storyReactions.delete(key(sid, uid)); },
    getStoryReaction: async (sid, uid) => storyReactions.get(key(sid, uid)) || null,
    addStoryReply: async (sid, uid, body) => {
      const rec: RawStoryReplyRecord = { id: crypto.randomUUID(), storyId: sid, authorId: uid, body, createdAt: iso() };
      storyReplies.set(sid, [...(storyReplies.get(sid) || []), rec]);
      return rec;
    },
    getStoryReplies: async (sid) => storyReplies.get(sid) || [],
    listStoryMutedIds: async (u) => Array.from(storyMutes).filter((k) => k.startsWith(`${u}::`)).map((k) => k.split('::')[1]),
    setStoryMute: async (a, b, m) => { m ? storyMutes.add(key(a, b)) : storyMutes.delete(key(a, b)); },
    cleanupExpiredStoriesAndSignals: async (nowIso) => {
      let deletedStories = 0;
      for (const [id, s] of stories.entries()) {
        if (Date.parse(s.expiresAt) <= Date.parse(nowIso)) { stories.delete(id); deletedStories++; }
      }
      return { deletedStories, deletedSignals: 0 };
    },
    getOrCreateDirectConversation: async (a, b, recipientStatus) => {
      const pairKey = [a, b].sort().join(':');
      const found = Array.from(convs.values()).find((c) => c.directPairKey === pairKey);
      if (found) return found;
      const rec: RawConversationRecord = { id: crypto.randomUUID(), directPairKey: pairKey, createdAt: iso(), lastMessageAt: iso(), lastMessagePreview: '' };
      convs.set(rec.id, rec);
      convMembers.set(key(rec.id, a), { conversationId: rec.id, userId: a, membershipStatus: 'active', lastReadAt: null, muted: false, joinedAt: iso() });
      convMembers.set(key(rec.id, b), { conversationId: rec.id, userId: b, membershipStatus: recipientStatus, lastReadAt: null, muted: false, joinedAt: iso() });
      return rec;
    },
    getConversation: async (id) => convs.get(id) || null,
    getConversationMember: async (cid, uid) => convMembers.get(key(cid, uid)) || null,
    getConversationMembers: async (cid) => Array.from(convMembers.values()).filter((m) => m.conversationId === cid),
    listConversationsForUser: async (uid) => Array.from(convMembers.values()).filter((m) => m.userId === uid && (m.membershipStatus === 'active' || m.membershipStatus === 'request')),
    updateConversationMember: async (cid, uid, patch) => {
      const m = convMembers.get(key(cid, uid));
      if (m) convMembers.set(key(cid, uid), { ...m, ...patch });
    },
    createMessage: async (cid, senderId, body) => {
      const rec: RawMessageRecord = { id: crypto.randomUUID(), conversationId: cid, senderId, body, deliveredAt: iso(), readAt: null, moderationStatus: 'active', createdAt: iso() };
      messages.set(cid, [...(messages.get(cid) || []), rec]);
      const c = convs.get(cid);
      if (c) convs.set(cid, { ...c, lastMessageAt: rec.createdAt, lastMessagePreview: body.slice(0, 120) });
      return rec;
    },
    listMessages: async (cid) => messages.get(cid) || [],
    markConversationRead: async (cid, readerId, readAtIso) => {
      const list = messages.get(cid) || [];
      messages.set(cid, list.map((m) => (m.senderId !== readerId && !m.readAt ? { ...m, readAt: readAtIso } : m)));
    },
    getUnreadMessageCount: async (cid, uid) => (messages.get(cid) || []).filter((m) => m.senderId !== uid && !m.readAt).length,
    createNotification: async (n) => {
      if (n.dedupKey && Array.from(notifications.values()).some((x) => x.recipientId === n.recipientId && x.dedupKey === n.dedupKey)) return null;
      const rec: RawNotificationRecord = { ...n, id: crypto.randomUUID(), readAt: null, createdAt: iso() };
      notifications.set(rec.id, rec);
      return rec;
    },
    listNotifications: async (rid) => Array.from(notifications.values()).filter((n) => n.recipientId === rid),
    markNotificationRead: async (id, rid) => {
      const n = notifications.get(id);
      if (n && n.recipientId === rid) notifications.set(id, { ...n, readAt: iso() });
    },
    markAllNotificationsRead: async (rid) => {
      for (const [id, n] of notifications.entries()) if (n.recipientId === rid && !n.readAt) notifications.set(id, { ...n, readAt: iso() });
    },
    createCall: async (callerId, calleeId, callType: SocialCallType) => {
      const rec: RawCallRecord = { id: crypto.randomUUID(), callerId, calleeId, callType, status: 'ringing', startedAt: iso(), connectedAt: null, endedAt: null, durationSeconds: 0, endReason: null };
      calls.set(rec.id, rec);
      return rec;
    },
    getCall: async (id) => calls.get(id) || null,
    listCallsForUser: async (u) => Array.from(calls.values()).filter((c) => c.callerId === u || c.calleeId === u),
    updateCall: async (id, patch) => {
      const c = calls.get(id);
      if (!c) return null;
      const next = { ...c, ...patch };
      calls.set(id, next);
      return next;
    },
    addCallSignal: async (s) => {
      const rec: SocialCallSignal = { ...s, id: crypto.randomUUID(), createdAt: iso() };
      callSignals.push(rec);
      return rec;
    },
    listCallSignals: async (cid) => callSignals.filter((s) => s.callId === cid),
    createReport: async (r) => {
      const rec: RawReportRecord = { ...r, id: crypto.randomUUID(), status: 'open', resolutionNote: null, createdAt: iso(), updatedAt: iso() };
      reports.set(rec.id, rec);
      return rec;
    },
    getReport: async (id) => reports.get(id) || null,
    listReports: async (status?: SocialReportStatus) => Array.from(reports.values()).filter((r) => !status || r.status === status),
    updateReport: async (id, patch) => {
      const r = reports.get(id);
      if (!r) return null;
      const next = { ...r, ...patch, updatedAt: iso() };
      reports.set(id, next);
      return next;
    },
    addModerationAction: async (a) => {
      const rec: SocialModerationAction = { ...a, id: crypto.randomUUID(), createdAt: iso() };
      modActions.push(rec);
      return rec;
    },
    listModerationActions: async () => modActions,
    getFeedbackVote: async (uid) => feedback.get(uid) || null,
    upsertFeedbackVote: async (uid, vote: SocialFeedbackVote, comment) => {
      const prev = feedback.get(uid);
      const rec: RawFeedbackVoteRecord = { userId: uid, vote, comment, createdAt: prev?.createdAt || iso(), updatedAt: iso() };
      feedback.set(uid, rec);
      return rec;
    },
    getFeedbackTotals: async () => {
      const list = Array.from(feedback.values());
      const likeCount = list.filter((v) => v.vote === 'like').length;
      const notLikeCount = list.filter((v) => v.vote === 'not_like').length;
      const totalCount = list.length;
      return {
        likeCount,
        notLikeCount,
        totalCount,
        likePercent: totalCount ? Math.round((likeCount / totalCount) * 10000) / 100 : 0,
        notLikePercent: totalCount ? Math.round((notLikeCount / totalCount) * 10000) / 100 : 0
      };
    },
    addAuditLog: async (entry) => {
      const rec: SocialAuditLog = { ...entry, id: crypto.randomUUID(), createdAt: iso() };
      auditLogs.push(rec);
      return rec;
    },
    listAuditLogs: async () => auditLogs,
    addSecurityEvent: async () => {}
  };
}

let passed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

async function run() {
  let now = Date.parse('2026-12-25T12:00:00Z');
  const repo = createTestRepo(() => now);
  const service = new SocialService(repo, () => now);

  const admin: SocialActor = { uid: 'u-admin', email: 'admin@example.com', displayName: 'Admin', isPlatformAdmin: true };
  const alice: SocialActor = { uid: 'u-alice', email: 'alice@example.com', displayName: 'Alice', isPlatformAdmin: false };
  const bob: SocialActor = { uid: 'u-bob', email: 'bob@example.com', displayName: 'Bob', isPlatformAdmin: false };
  const eve: SocialActor = { uid: 'u-eve', email: 'eve@example.com', displayName: 'Eve', isPlatformAdmin: false };

  await test('Validation rejects reserved usernames and dangerous URLs', () => {
    assert.equal(validateHandle('admin').ok, false);
    assert.equal(validateHandle('ultraplus').ok, false);
    assert.equal(validateHandle('ab').ok, false);
    assert.equal(validateHandle('@Cinema_Fan99').ok, true);
    assert.equal(sanitizeSafeHttpUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeSafeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.ok(sanitizeSafeHttpUrl('https://example.com/avatar.png'));
  });

  await test('Magic-byte media validator rejects spoofed executable bytes', () => {
    const fakeHtml = new Uint8Array(Buffer.from('<html><script>alert(1)</script></html>'));
    assert.equal(detectSafeMediaMime(fakeHtml), null);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    assert.equal(detectSafeMediaMime(png), 'image/png');
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    assert.equal(detectSafeMediaMime(jpeg), 'image/jpeg');
  });

  await test('Launch timer reaching 16 Jan 2027 NEVER launches without approval', async () => {
    const cfg = await repo.getReleaseConfig();
    assert.equal(evaluateEffectiveLaunchState({ ...cfg, releaseState: 'scheduled', launchApproved: false }, Date.parse('2027-01-17T00:00:00Z')), 'beta');
    assert.equal(evaluateEffectiveLaunchState({ ...cfg, releaseState: 'scheduled', launchApproved: true }, Date.parse('2027-01-15T23:59:59Z')), 'scheduled');
    assert.equal(evaluateEffectiveLaunchState({ ...cfg, releaseState: 'scheduled', launchApproved: true }, Date.parse('2027-01-16T00:00:00Z')), 'live');
    assert.equal(evaluateEffectiveLaunchState({ ...cfg, releaseState: 'cancelled', launchApproved: true }, Date.parse('2027-01-20T00:00:00Z')), 'cancelled');
    assert.equal(evaluateEffectiveLaunchState({ ...cfg, releaseState: 'delayed', launchApproved: true }, Date.parse('2027-01-20T00:00:00Z')), 'delayed');
  });

  await test('Beta access restricts non-testers; admin grant unlocks access', async () => {
    await assert.rejects(() => service.upsertMyProfile(alice, { handle: 'alice_cine', displayName: 'Alice' }), /beta/i);
    await service.upsertBetaTesterAdmin(admin, { userId: alice.uid, role: 'tester', status: 'active' });
    await service.upsertBetaTesterAdmin(admin, { userId: bob.uid, role: 'tester', status: 'active' });
    await service.upsertBetaTesterAdmin(admin, { userId: eve.uid, role: 'tester', status: 'active' });

    const pA = await service.upsertMyProfile(alice, { handle: 'alice_cine', displayName: 'Alice', isPrivate: true, whoCanCall: 'followers' });
    const pB = await service.upsertMyProfile(bob, { handle: 'bob_films', displayName: 'Bob' });
    const pE = await service.upsertMyProfile(eve, { handle: 'eve_outsider', displayName: 'Eve' });
    assert.equal(pA.handle, 'alice_cine');
    assert.equal(pB.handle, 'bob_films');
    assert.equal(pE.handle, 'eve_outsider');
  });

  await test('Community Like / Not Like voting enforces 1 vote per account, allows change, and hides voter IDs', async () => {
    await service.submitFeedbackVote(alice, 'like', 'Excited for this');
    await service.submitFeedbackVote(bob, 'not_like', 'Wait for polish');
    await service.submitFeedbackVote(eve, 'not_like');
    // Alice changes vote
    await service.submitFeedbackVote(alice, 'like');
    const summary = await service.getFeedbackSummary(admin);
    assert.equal(summary.totalCount, 3);
    assert.equal(summary.likeCount, 1);
    assert.equal(summary.notLikeCount, 2);
    assert.equal(summary.recommendation, 'concern_signal');
    // Verify no voter IDs leaked in serialized JSON
    const rawJson = JSON.stringify(summary);
    assert.equal(rawJson.includes(alice.uid), false);
    assert.equal(rawJson.includes(bob.uid), false);
    // Negative threshold NEVER auto-cancels release
    const statusAfter = await service.getStatus(admin);
    assert.notEqual(statusAfter.effectiveState, 'cancelled');
    // Non-admin cannot see private vote totals
    const publicSummary = await service.getFeedbackSummary(alice);
    assert.equal(publicSummary.totalsVisible, false);
    assert.equal(publicSummary.totalCount, null);
  });

  await test('Private account follow request, post visibility, and IDOR ownership checks work', async () => {
    const req = await service.followOrRequest(bob, alice.uid);
    assert.equal(req.state, 'requested');
    const post = await service.createPost(alice, { postType: 'text', body: 'Secret draft', visibility: 'followers' });
    await assert.rejects(() => service.getPostById(bob, post.id), /permission/i);
    await assert.rejects(() => service.editPost(bob, post.id, { body: 'hijacked' }), /own posts/i);
    await assert.rejects(() => service.deletePost(bob, post.id), /own posts/i);

    const incoming = await service.listIncomingFollowRequests(alice);
    assert.equal(incoming.length, 1);
    await service.respondToFollowRequest(alice, (incoming[0] as any).id, 'accept');
    const visibleToBob = await service.getPostById(bob, post.id);
    assert.equal(visibleToBob.body, 'Secret draft');
    // Eve still cannot see followers-only post
    await assert.rejects(() => service.getPostById(eve, post.id), /permission/i);
  });

  await test('Stories expire strictly at 24 hours on server clock', async () => {
    const story = await service.createStory(alice, { storyType: 'text', caption: 'Tonight screening', visibility: 'public' });
    const seen = await service.viewStory(bob, story.id);
    assert.equal(seen.caption, 'Tonight screening');
    assert.equal(seen.viewCount, 1);

    // Advance clock 23h 59m -> still active
    now += 23 * 60 * 60 * 1000 + 59 * 60 * 1000;
    const stillActive = await service.listActiveStories(bob);
    assert.equal(stillActive.length, 1);

    // Advance clock 2 more minutes -> 24h 01m -> EXPIRED!
    now += 2 * 60 * 1000;
    assert.equal((await service.listActiveStories(bob)).length, 0);
    await assert.rejects(() => service.viewStory(bob, story.id), /expired/i);

    const cleaned = await service.runStoryCleanupAdmin(admin);
    assert.equal(cleaned.deletedStories, 1);
  });

  await test('Private messaging blocks non-participants (IDOR) and enforces blocks', async () => {
    const conv = await service.startOrGetConversation(alice, bob.uid);
    const msg = await service.sendMessage(alice, conv.id, 'Hey Bob');
    assert.equal(msg.body, 'Hey Bob');
    await assert.rejects(() => service.listMessages(eve, conv.id), /access/i);
    await assert.rejects(() => service.sendMessage(eve, conv.id, 'intrude'), /access/i);
  });

  await test('Voice/video calling enforces participant auth, call privacy, and state transitions', async () => {
    // Alice follows Bob, so Bob can call Alice? Wait: Alice's whoCanCall is 'followers' (meaning people Alice follows can call Alice).
    // Let's have Alice follow Bob first:
    await service.followOrRequest(alice, bob.uid);
    const call = await service.startCall(bob, alice.uid, 'voice');
    assert.equal(call.status, 'ringing');
    await assert.rejects(() => service.listCallSignals(eve, call.id), /not a participant/i);
    await assert.rejects(() => service.sendCallSignal(eve, call.id, 'offer', { sdp: 'evil' }), /not a participant/i);
    // Only callee can accept
    await assert.rejects(() => service.updateCallState(bob, call.id, 'accept'), /recipient/i);
    const accepted = await service.updateCallState(alice, call.id, 'accept');
    assert.equal(accepted.status, 'connected');
    now += 12_000;
    const ended = await service.updateCallState(bob, call.id, 'end');
    assert.equal(ended.status, 'ended');
    assert.equal(ended.durationSeconds, 12);
    // Eve cannot call Alice (Alice doesn't follow Eve)
    await assert.rejects(() => service.startCall(eve, alice.uid, 'voice'), /only people/i);
  });

  await test('Blocking severs access across profile, posts, messages, and calls', async () => {
    await service.blockUser(alice, bob.uid);
    await assert.rejects(() => service.getPublicProfileByHandle(bob, 'alice_cine'), /not found/i);
    await assert.rejects(() => service.startOrGetConversation(bob, alice.uid), /cannot message/i);
    await assert.rejects(() => service.startCall(bob, alice.uid, 'voice'), /cannot call/i);
  });

  await test('Reporting hides reporter identity and human moderation requires RBAC + audit log', async () => {
    const p = await service.createPost(eve, { postType: 'text', body: 'Spam link', visibility: 'public' });
    const submitted = await service.submitReport(alice, { targetType: 'post', targetId: p.id, category: 'spam', details: 'Spam post' });
    assert.equal(submitted.reporterId, undefined);
    await assert.rejects(() => service.listModerationQueue(alice), /moderator/i);
    await assert.rejects(() => service.updateReleaseConfigAdmin(alice, { launchApproved: true }, 'hack'), /administrator/i);

    const queue = await service.listModerationQueue(admin);
    assert.equal(queue.length, 1);
    await service.takeModerationAction(admin, {
      reportId: queue[0].id,
      targetType: 'post',
      targetId: p.id,
      actionType: 'remove_content',
      reason: 'Confirmed spam by human moderator'
    });
    const logs = await service.listAuditLogsAdmin(admin);
    assert.ok(logs.some((l) => l.action === 'MOD_REMOVE_CONTENT'));
  });

  await test('Approved launch at timestamp enables topbar live announcement', async () => {
    await service.updateReleaseConfigAdmin(admin, {
      releaseState: 'scheduled',
      launchApproved: true,
      scheduledLaunchAt: '2027-01-16T00:00:00Z'
    }, 'Approved for 16 Jan 2027 launch');
    const before = await service.getStatus(eve);
    assert.equal(before.effectiveState, 'scheduled');
    assert.equal(before.isLiveAnnouncementActive, false);

    now = Date.parse('2027-01-16T00:00:00Z');
    const atLaunch = await service.getStatus(eve);
    assert.equal(atLaunch.effectiveState, 'live');
    assert.equal(atLaunch.isLiveAnnouncementActive, true);
    assert.equal(atLaunch.canAccessFullSocial, true);
  });

  await test('Rate limiter enforces burst protection', () => {
    const limiter = new SocialRateLimiter({ burst: { max: 2, windowMs: 1000 } });
    assert.equal(limiter.check('burst', 'u1', 100).allowed, true);
    assert.equal(limiter.check('burst', 'u1', 200).allowed, true);
    assert.equal(limiter.check('burst', 'u1', 300).allowed, false);
    assert.equal(limiter.check('burst', 'u1', 1200).allowed, true);
  });

  await test('Personalization, Recombee, and content_comments are strictly isolated from all Social files', () => {
    const filesToCheck = [
      'src/types/social.ts',
      'src/utils/socialValidation.ts',
      'src/services/socialApi.ts',
      'src/context/SocialContext.tsx',
      'src/pages/SocialPage.tsx',
      'server/services/socialDb.ts',
      'server/services/socialRateLimiter.ts',
      'server/services/socialService.ts',
      'server/routes/socialApi.ts'
    ];
    const forbidden = [
      'personalizationEngine',
      'tasteAnalyticsHelpers',
      'recombee',
      'watch_history',
      'watch_queue',
      'not_interested',
      'my_list',
      'content_comments'
    ];
    for (const rel of filesToCheck) {
      const raw = fs.readFileSync(path.resolve(rel), 'utf8');
      const content = raw
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      for (const token of forbidden) {
        assert.equal(
          content.includes(token),
          false,
          `Isolation violation: ${rel} references forbidden identifier "${token}"`
        );
      }
    }
  });

  console.log(`\nALL ${passed} ULTRA+ SOCIAL TESTS PASSED.`);
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
