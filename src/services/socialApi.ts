// ULTRA+ Social — Typed Client API Service
// Sends verified Supabase session Bearer token when authenticated.
// Never falls back to fake/mock social data; surfaces honest server error codes.

import { supabase } from '../lib/supabase';
import { COMMUNITY_BRAND } from '../config/communityBrand';
import {
  SocialAuditLog,
  SocialBetaTester,
  SocialCallSession,
  SocialCallSignal,
  SocialCallType,
  SocialComment,
  SocialConversation,
  SocialEffectiveStatus,
  SocialFeedbackSummary,
  SocialFeedbackVote,
  SocialMessage,
  SocialModerationAction,
  SocialNotification,
  SocialPost,
  SocialProfile,
  SocialProfileSummary,
  SocialReleaseConfig,
  SocialReport,
  SocialReportStatus,
  SocialStory,
  SocialStoryReaction
} from '../types/social';

export class SocialApiError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function getAuthHeader(): Promise<Record<string, string>> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Proceed unauthenticated for public endpoints
  }
  return {};
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const authHeader = await getAuthHeader();
  const res = await fetch(`${COMMUNITY_BRAND.apiBaseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
      ...(options.headers || {})
    }
  });

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    throw new SocialApiError(res.status, 'INVALID_RESPONSE', 'Unexpected server response.');
  }

  if (!res.ok || !payload?.success) {
    throw new SocialApiError(
      res.status,
      payload?.error?.code || 'REQUEST_FAILED',
      payload?.error?.message || `Request failed (${res.status}).`
    );
  }

  return payload.data as T;
}

export const socialApi = {
  getHealth: () =>
    request<{ serviceRoleConfigured: boolean; schemaReady: boolean; supabaseUrl: string | null; detail: string }>('/health'),

  getStatus: () => request<SocialEffectiveStatus>('/status'),

  getFeedback: () => request<SocialFeedbackSummary>('/feedback'),
  submitFeedback: (vote: SocialFeedbackVote, comment?: string) =>
    request<SocialFeedbackSummary>('/feedback', {
      method: 'POST',
      body: JSON.stringify({ vote, comment })
    }),

  getMe: () => request<{ status: SocialEffectiveStatus; profile: SocialProfile | null }>('/me'),
  saveMe: (input: Partial<SocialProfile>) =>
    request<SocialProfile>('/me', { method: 'PUT', body: JSON.stringify(input) }),

  getProfile: (handle: string) => request<SocialProfile>(`/profiles/${encodeURIComponent(handle)}`),

  uploadMedia: (bucket: 'social-avatars' | 'social-post-media' | 'social-story-media', dataBase64: string, fileName: string) =>
    request<{ storagePath: string; mimeType: string; byteSize: number; signedUrl: string }>('/media/upload', {
      method: 'POST',
      body: JSON.stringify({ bucket, dataBase64, fileName })
    }),

  follow: (targetUserId: string) =>
    request<{ state: 'following' | 'requested' }>(`/follows/${encodeURIComponent(targetUserId)}`, { method: 'POST' }),
  unfollow: (targetUserId: string) =>
    request<{ unfollowed: boolean }>(`/follows/${encodeURIComponent(targetUserId)}`, { method: 'DELETE' }),
  removeFollower: (followerUserId: string) =>
    request<{ removed: boolean }>(`/followers/${encodeURIComponent(followerUserId)}`, { method: 'DELETE' }),

  getFollowRequests: () =>
    request<{ id: string; requester: SocialProfileSummary; createdAt: string }[]>('/follow-requests'),
  respondFollowRequest: (requestId: string, decision: 'accept' | 'reject') =>
    request<{ decision: string }>(`/follow-requests/${encodeURIComponent(requestId)}`, {
      method: 'POST',
      body: JSON.stringify({ decision })
    }),

  getBlocks: () => request<SocialProfileSummary[]>('/blocks'),
  blockUser: (targetUserId: string) =>
    request<{ blocked: boolean }>(`/blocks/${encodeURIComponent(targetUserId)}`, { method: 'POST' }),
  unblockUser: (targetUserId: string) =>
    request<{ blocked: boolean }>(`/blocks/${encodeURIComponent(targetUserId)}`, { method: 'DELETE' }),

  getMutes: () => request<SocialProfileSummary[]>('/mutes'),
  muteUser: (targetUserId: string) =>
    request<{ muted: boolean }>(`/mutes/${encodeURIComponent(targetUserId)}`, { method: 'POST' }),
  unmuteUser: (targetUserId: string) =>
    request<{ muted: boolean }>(`/mutes/${encodeURIComponent(targetUserId)}`, { method: 'DELETE' }),

  getFeed: (params: { tab?: string; handle?: string; limit?: number; before?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.tab) qs.set('tab', params.tab);
    if (params.handle) qs.set('handle', params.handle);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    return request<{ items: SocialPost[]; nextCursor: string | null }>(`/feed?${qs.toString()}`);
  },
  getPost: (postId: string) => request<SocialPost>(`/posts/${encodeURIComponent(postId)}`),
  createPost: (input: Record<string, unknown>) =>
    request<SocialPost>('/posts', { method: 'POST', body: JSON.stringify(input) }),
  editPost: (postId: string, input: Record<string, unknown>) =>
    request<SocialPost>(`/posts/${encodeURIComponent(postId)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deletePost: (postId: string) =>
    request<{ deleted: boolean }>(`/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' }),
  togglePostLike: (postId: string, liked: boolean) =>
    request<{ likeCount: number; viewerHasLiked: boolean }>(`/posts/${encodeURIComponent(postId)}/like`, {
      method: 'POST',
      body: JSON.stringify({ liked })
    }),
  togglePostSave: (postId: string, saved: boolean) =>
    request<{ viewerHasSaved: boolean }>(`/posts/${encodeURIComponent(postId)}/save`, {
      method: 'POST',
      body: JSON.stringify({ saved })
    }),
  hidePost: (postId: string) =>
    request<{ hidden: boolean }>(`/posts/${encodeURIComponent(postId)}/hide`, { method: 'POST' }),
  votePoll: (postId: string, optionId: string) =>
    request<SocialPost>(`/posts/${encodeURIComponent(postId)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId })
    }),

  getComments: (postId: string) => request<SocialComment[]>(`/posts/${encodeURIComponent(postId)}/comments`),
  addComment: (postId: string, body: string, parentCommentId?: string | null) =>
    request<SocialComment>(`/posts/${encodeURIComponent(postId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body, parentCommentId: parentCommentId ?? null })
    }),
  editComment: (commentId: string, body: string) =>
    request<SocialComment>(`/comments/${encodeURIComponent(commentId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ body })
    }),
  deleteComment: (commentId: string) =>
    request<{ deleted: boolean }>(`/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' }),
  toggleCommentLike: (commentId: string, liked: boolean) =>
    request<{ likeCount: number; viewerHasLiked: boolean }>(`/comments/${encodeURIComponent(commentId)}/like`, {
      method: 'POST',
      body: JSON.stringify({ liked })
    }),
  hideComment: (commentId: string) =>
    request<{ hidden: boolean }>(`/comments/${encodeURIComponent(commentId)}/hide`, { method: 'POST' }),

  getStories: (handle?: string) =>
    request<SocialStory[]>(handle ? `/stories?handle=${encodeURIComponent(handle)}` : '/stories'),
  createStory: (input: Record<string, unknown>) =>
    request<SocialStory>('/stories', { method: 'POST', body: JSON.stringify(input) }),
  viewStory: (storyId: string) => request<SocialStory>(`/stories/${encodeURIComponent(storyId)}`),
  deleteStory: (storyId: string) =>
    request<{ deleted: boolean }>(`/stories/${encodeURIComponent(storyId)}`, { method: 'DELETE' }),
  reactToStory: (storyId: string, reaction: SocialStoryReaction | null) =>
    request<{ viewerReaction: SocialStoryReaction | null }>(`/stories/${encodeURIComponent(storyId)}/react`, {
      method: 'POST',
      body: JSON.stringify({ reaction })
    }),
  replyToStory: (storyId: string, body: string) =>
    request<{ id: string }>(`/stories/${encodeURIComponent(storyId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body })
    }),
  muteStory: (targetUserId: string, muted: boolean) =>
    request<{ muted: boolean }>(`/stories/mute/${encodeURIComponent(targetUserId)}`, {
      method: 'POST',
      body: JSON.stringify({ muted })
    }),

  discover: (q?: string) =>
    request<{ people: (SocialProfileSummary & { bio: string; viewerIsFollowing: boolean })[]; posts: SocialPost[] }>(
      q ? `/discover?q=${encodeURIComponent(q)}` : '/discover'
    ),

  getConversations: () => request<SocialConversation[]>('/conversations'),
  startConversation: (targetUserId: string) =>
    request<SocialConversation>('/conversations', { method: 'POST', body: JSON.stringify({ targetUserId }) }),
  respondMessageRequest: (conversationId: string, decision: 'accept' | 'decline') =>
    request<{ decision: string }>(`/conversations/${encodeURIComponent(conversationId)}/request`, {
      method: 'POST',
      body: JSON.stringify({ decision })
    }),
  getMessages: (conversationId: string) =>
    request<SocialMessage[]>(`/conversations/${encodeURIComponent(conversationId)}/messages`),
  sendMessage: (conversationId: string, body: string) =>
    request<SocialMessage>(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body })
    }),

  getCalls: () => request<SocialCallSession[]>('/calls'),
  startCall: (calleeId: string, callType: SocialCallType) =>
    request<SocialCallSession>('/calls', { method: 'POST', body: JSON.stringify({ calleeId, callType }) }),
  updateCallState: (callId: string, action: 'accept' | 'decline' | 'end' | 'miss') =>
    request<SocialCallSession>(`/calls/${encodeURIComponent(callId)}/state`, {
      method: 'POST',
      body: JSON.stringify({ action })
    }),
  sendCallSignal: (callId: string, signalType: SocialCallSignal['signalType'], payload: Record<string, unknown>) =>
    request<SocialCallSignal>(`/calls/${encodeURIComponent(callId)}/signals`, {
      method: 'POST',
      body: JSON.stringify({ signalType, payload })
    }),
  getCallSignals: (callId: string, since?: string) =>
    request<SocialCallSignal[]>(
      since ? `/calls/${encodeURIComponent(callId)}/signals?since=${encodeURIComponent(since)}` : `/calls/${encodeURIComponent(callId)}/signals`
    ),

  getNotifications: () => request<SocialNotification[]>('/notifications'),
  markNotificationRead: (id: string) =>
    request<{ read: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    request<{ readAll: boolean }>('/notifications/read-all', { method: 'POST' }),

  submitReport: (input: { targetType: string; targetId: string; category: string; details: string }) =>
    request<SocialReport>('/reports', { method: 'POST', body: JSON.stringify(input) }),

  getModerationReports: (status?: SocialReportStatus) =>
    request<SocialReport[]>(status ? `/moderation/reports?status=${encodeURIComponent(status)}` : '/moderation/reports'),
  getModerationActions: () => request<SocialModerationAction[]>('/moderation/actions'),
  takeModerationAction: (input: Record<string, unknown>) =>
    request<SocialModerationAction>('/moderation/actions', { method: 'POST', body: JSON.stringify(input) }),

  getAdminOverview: () =>
    request<{
      health: { serviceRoleConfigured: boolean; schemaReady: boolean; supabaseUrl: string | null; detail: string };
      config: SocialReleaseConfig;
      effectiveState: string;
      serverNow: string;
      openReportCount: number;
      testers: SocialBetaTester[];
      feedback: SocialFeedbackSummary;
      auditLogs: SocialAuditLog[];
      callingInfra: SocialEffectiveStatus['callingInfra'];
    }>('/admin/overview'),
  updateAdminConfig: (config: Partial<SocialReleaseConfig>, reason: string) =>
    request<{ config: SocialReleaseConfig; effectiveState: string }>('/admin/config', {
      method: 'PUT',
      body: JSON.stringify({ config, reason })
    }),
  upsertBetaTester: (input: { userId: string; role: 'tester' | 'moderator' | 'admin'; status: 'invited' | 'active' | 'revoked'; notes?: string }) =>
    request<SocialBetaTester>('/admin/testers', { method: 'POST', body: JSON.stringify(input) }),
  runAdminCleanup: () =>
    request<{ deletedStories: number; deletedSignals: number }>('/admin/cleanup', { method: 'POST' }),
  getAuditLogs: () => request<SocialAuditLog[]>('/admin/audit-logs')
};
