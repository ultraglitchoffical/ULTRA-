// ULTRA+ Community Comments Server Service
// Uses Supabase RLS with authenticated caller JWT when tables exist,
// and persists seamlessly via local file-backed fallback store if remote migration hasn't run yet.
// Strictly excludes user emails or sensitive PII from all public comment payloads.

import fs from 'node:fs';
import path from 'node:path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { ContentComment } from '../../src/types/index';

const rawServerUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://xeixvjbecmtsfbhulmpt.supabase.co';
const SUPABASE_URL = rawServerUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_kzxYJcszl6sy2nyVBT_AHw_KpujOCaD';

const isSupabaseReady = Boolean(
  SUPABASE_URL &&
  !SUPABASE_URL.includes('dummy') &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_ANON_KEY.includes('mock')
);

function getClient(accessToken?: string | null): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    ...(accessToken
      ? {
          global: {
            headers: {
              Authorization: `Bearer ${accessToken}`
            }
          }
        }
      : {})
  });
}

interface StoredLocalComment {
  id: string;
  userId: string;
  profileId: string;
  authorName: string;
  authorUsername?: string;
  authorAvatar?: string | null;
  contentId: number;
  contentType: 'movie' | 'tv';
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  parentId?: string | null;
  body: string;
  moderationStatus: 'approved' | 'flagged' | 'removed';
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoredLocalVote {
  commentId: string;
  userId: string;
  voteType: 1 | -1;
}

interface StoredLocalReport {
  id: string;
  commentId: string;
  reporterUserId: string;
  reason: string;
  details: string;
  createdAt: string;
}

interface LocalCommentsDb {
  comments: StoredLocalComment[];
  votes: StoredLocalVote[];
  reports: StoredLocalReport[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LOCAL_COMMENTS_PATH = path.join(DATA_DIR, 'community_comments.json');

function loadLocalDb(): LocalCommentsDb {
  try {
    if (fs.existsSync(LOCAL_COMMENTS_PATH)) {
      const raw = fs.readFileSync(LOCAL_COMMENTS_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        comments: Array.isArray(parsed.comments) ? parsed.comments : [],
        votes: Array.isArray(parsed.votes) ? parsed.votes : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : []
      };
    }
  } catch {
    // ignore read/parse failure
  }
  return { comments: [], votes: [], reports: [] };
}

function saveLocalDb(db: LocalCommentsDb): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_COMMENTS_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch {
    // ignore write failure in ephemeral read-only sandboxes
  }
}

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function sanitizeText(raw: string, maxLen = 2000): string {
  return String(raw || '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

export interface AuthCaller {
  userId: string;
  accessToken?: string;
}

export async function resolveAuthenticatedCaller(authHeader?: string): Promise<AuthCaller | null> {
  if (!authHeader) return null;
  const match = String(authHeader).match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token || !isSupabaseReady) return null;

  try {
    const client = getClient(token);
    const { data, error } = await client.auth.getUser(token);
    if (!error && data?.user?.id) {
      return { userId: data.user.id, accessToken: token };
    }
  } catch {
    // fall through
  }
  return null;
}

class CommentService {
  private buildNestedComments(
    flatRows: Array<{
      id: string;
      user_id?: string;
      userId?: string;
      profile_id?: string;
      profileId?: string;
      author_name?: string;
      authorName?: string;
      author_username?: string;
      authorUsername?: string;
      author_avatar?: string | null;
      authorAvatar?: string | null;
      content_id?: number;
      contentId?: number;
      content_type?: 'movie' | 'tv';
      contentType?: 'movie' | 'tv';
      season_number?: number | null;
      seasonNumber?: number | null;
      episode_number?: number | null;
      episodeNumber?: number | null;
      parent_id?: string | null;
      parentId?: string | null;
      body: string;
      likes_count?: number;
      dislikes_count?: number;
      is_edited?: boolean;
      isEdited?: boolean;
      moderation_status?: 'approved' | 'flagged' | 'removed';
      moderationStatus?: 'approved' | 'flagged' | 'removed';
      created_at?: string;
      createdAt?: string;
      updated_at?: string;
      updatedAt?: string;
    }>,
    voteRows: Array<{ comment_id?: string; commentId?: string; user_id?: string; userId?: string; vote_type?: number; voteType?: number }>,
    callerUserId?: string | null
  ): { comments: ContentComment[]; totalCount: number } {
    const likesByComment = new Map<string, { up: number; down: number; viewer: 1 | -1 | 0 }>();

    for (const v of voteRows) {
      const cid = v.comment_id || v.commentId || '';
      const uid = v.user_id || v.userId || '';
      const val = Number(v.vote_type ?? v.voteType ?? 0);
      if (!cid || (val !== 1 && val !== -1)) continue;
      const entry = likesByComment.get(cid) || { up: 0, down: 0, viewer: 0 as 1 | -1 | 0 };
      if (val === 1) entry.up += 1;
      else entry.down += 1;
      if (callerUserId && uid === callerUserId) {
        entry.viewer = val as 1 | -1;
      }
      likesByComment.set(cid, entry);
    }

    const mapped: ContentComment[] = flatRows
      .filter((r) => (r.moderation_status || r.moderationStatus || 'approved') !== 'removed')
      .map((r) => {
        const id = r.id;
        const ownerId = r.user_id || r.userId || '';
        const votes = likesByComment.get(id) || { up: r.likes_count || 0, down: r.dislikes_count || 0, viewer: 0 as 1 | -1 | 0 };
        const likesCount = votes.up;
        const dislikesCount = votes.down;
        return {
          id,
          profileId: r.profile_id || r.profileId || 'default',
          authorName: r.author_name || r.authorName || 'ULTRA+ Viewer',
          authorUsername: r.author_username || r.authorUsername || undefined,
          authorAvatar: r.author_avatar ?? r.authorAvatar ?? null,
          contentId: Number(r.content_id ?? r.contentId),
          contentType: (r.content_type || r.contentType || 'movie') as 'movie' | 'tv',
          seasonNumber: r.season_number ?? r.seasonNumber ?? null,
          episodeNumber: r.episode_number ?? r.episodeNumber ?? null,
          parentId: r.parent_id ?? r.parentId ?? null,
          body: r.body,
          likesCount,
          dislikesCount,
          score: likesCount - dislikesCount,
          viewerVote: votes.viewer,
          isEdited: Boolean(r.is_edited ?? r.isEdited),
          isOwner: Boolean(callerUserId && ownerId && callerUserId === ownerId),
          moderationStatus: (r.moderation_status || r.moderationStatus || 'approved') as 'approved' | 'flagged' | 'removed',
          createdAt: r.created_at || r.createdAt || new Date().toISOString(),
          updatedAt: r.updated_at || r.updatedAt || r.created_at || r.createdAt || new Date().toISOString(),
          replies: []
        };
      });

    const byId = new Map<string, ContentComment>();
    mapped.forEach((c) => byId.set(c.id, c));

    const topLevel: ContentComment[] = [];
    for (const c of mapped) {
      if (c.parentId && byId.has(c.parentId)) {
        const parent = byId.get(c.parentId)!;
        parent.replies = parent.replies || [];
        parent.replies.push(c);
      } else if (!c.parentId) {
        topLevel.push(c);
      }
    }

    // Sort top-level newest first, replies oldest first
    topLevel.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    for (const parent of topLevel) {
      if (parent.replies) {
        parent.replies.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        parent.replyCount = parent.replies.length;
      }
    }

    return { comments: topLevel, totalCount: mapped.length };
  }

  async listComments(params: {
    contentType: 'movie' | 'tv';
    contentId: number;
    seasonNumber?: number | null;
    episodeNumber?: number | null;
    callerUserId?: string | null;
    accessToken?: string;
  }): Promise<{ comments: ContentComment[]; totalCount: number; source: 'supabase' | 'local' }> {
    const { contentType, contentId, seasonNumber, episodeNumber, callerUserId, accessToken } = params;

    if (isSupabaseReady) {
      try {
        const client = getClient(accessToken);
        let query = client
          .from('content_comments')
          .select('id, user_id, profile_id, author_name, author_username, author_avatar, content_id, content_type, season_number, episode_number, parent_id, body, likes_count, dislikes_count, is_edited, moderation_status, created_at, updated_at')
          .eq('content_type', contentType)
          .eq('content_id', contentId)
          .order('created_at', { ascending: false })
          .limit(300);

        if (typeof seasonNumber === 'number' && Number.isInteger(seasonNumber)) {
          query = query.eq('season_number', seasonNumber);
          if (typeof episodeNumber === 'number' && Number.isInteger(episodeNumber)) {
            query = query.eq('episode_number', episodeNumber);
          }
        }

        const { data: rows, error } = await query;
        if (!error && rows) {
          const ids = rows.map((r: any) => r.id);
          let voteRows: any[] = [];
          if (ids.length > 0) {
            const { data: votes } = await client
              .from('content_comment_likes')
              .select('comment_id, user_id, vote_type')
              .in('comment_id', ids);
            if (Array.isArray(votes)) voteRows = votes;
          }
          const nested = this.buildNestedComments(rows, voteRows, callerUserId);
          return { ...nested, source: 'supabase' };
        }
        if (error && !isMissingTableError(error)) {
          throw error;
        }
      } catch (err) {
        if (!isMissingTableError(err)) {
          console.warn('[CommentService] Supabase read fallback:', (err as any)?.message);
        }
      }
    }

    const db = loadLocalDb();
    const filtered = db.comments.filter((c) => {
      if (c.contentType !== contentType || c.contentId !== contentId) return false;
      if (typeof seasonNumber === 'number' && Number.isInteger(seasonNumber)) {
        if (c.seasonNumber !== seasonNumber) return false;
        if (typeof episodeNumber === 'number' && Number.isInteger(episodeNumber) && c.episodeNumber !== episodeNumber) {
          return false;
        }
      }
      return true;
    });
    const ids = new Set(filtered.map((c) => c.id));
    const filteredVotes = db.votes.filter((v) => ids.has(v.commentId));
    return {
      ...this.buildNestedComments(filtered, filteredVotes, callerUserId),
      source: 'local'
    };
  }

  async createComment(params: {
    caller: AuthCaller;
    profileId: string;
    authorName: string;
    authorUsername?: string;
    authorAvatar?: string | null;
    contentType: 'movie' | 'tv';
    contentId: number;
    seasonNumber?: number | null;
    episodeNumber?: number | null;
    parentId?: string | null;
    body: string;
  }): Promise<ContentComment> {
    const cleanBody = sanitizeText(params.body, 2000);
    if (!cleanBody) {
      throw new Error('Comment body cannot be empty.');
    }

    const now = new Date().toISOString();
    const id = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const authorName = sanitizeText(params.authorName || 'ULTRA+ Viewer', 80) || 'ULTRA+ Viewer';
    const authorUsername = params.authorUsername ? sanitizeText(params.authorUsername, 50) : undefined;

    if (isSupabaseReady && params.caller.accessToken) {
      try {
        const client = getClient(params.caller.accessToken);
        const { data, error } = await client
          .from('content_comments')
          .insert({
            id,
            user_id: params.caller.userId,
            profile_id: params.profileId,
            author_name: authorName,
            author_username: authorUsername || null,
            author_avatar: params.authorAvatar || null,
            content_id: params.contentId,
            content_type: params.contentType,
            season_number: params.seasonNumber ?? null,
            episode_number: params.episodeNumber ?? null,
            parent_id: params.parentId || null,
            body: cleanBody,
            likes_count: 0,
            dislikes_count: 0,
            is_edited: false,
            moderation_status: 'approved',
            created_at: now,
            updated_at: now
          })
          .select('id, user_id, profile_id, author_name, author_username, author_avatar, content_id, content_type, season_number, episode_number, parent_id, body, likes_count, dislikes_count, is_edited, moderation_status, created_at, updated_at')
          .single();

        if (!error && data) {
          return {
            id: data.id,
            profileId: data.profile_id,
            authorName: data.author_name,
            authorUsername: data.author_username || undefined,
            authorAvatar: data.author_avatar || null,
            contentId: data.content_id,
            contentType: data.content_type,
            seasonNumber: data.season_number,
            episodeNumber: data.episode_number,
            parentId: data.parent_id,
            body: data.body,
            likesCount: 0,
            dislikesCount: 0,
            score: 0,
            viewerVote: 0,
            isEdited: false,
            isOwner: true,
            moderationStatus: data.moderation_status,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
            replies: []
          };
        }
        if (error && !isMissingTableError(error)) {
          throw error;
        }
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const db = loadLocalDb();
    const record: StoredLocalComment = {
      id,
      userId: params.caller.userId,
      profileId: params.profileId,
      authorName,
      authorUsername,
      authorAvatar: params.authorAvatar || null,
      contentId: params.contentId,
      contentType: params.contentType,
      seasonNumber: params.seasonNumber ?? null,
      episodeNumber: params.episodeNumber ?? null,
      parentId: params.parentId || null,
      body: cleanBody,
      moderationStatus: 'approved',
      isEdited: false,
      createdAt: now,
      updatedAt: now
    };
    db.comments.unshift(record);
    saveLocalDb(db);

    return {
      ...record,
      likesCount: 0,
      dislikesCount: 0,
      score: 0,
      viewerVote: 0,
      isOwner: true,
      replies: []
    };
  }

  async updateComment(params: {
    caller: AuthCaller;
    commentId: string;
    body: string;
  }): Promise<ContentComment> {
    const cleanBody = sanitizeText(params.body, 2000);
    if (!cleanBody) {
      throw new Error('Comment body cannot be empty.');
    }
    const now = new Date().toISOString();

    if (isSupabaseReady && params.caller.accessToken) {
      try {
        const client = getClient(params.caller.accessToken);
        const { data, error } = await client
          .from('content_comments')
          .update({ body: cleanBody, is_edited: true, updated_at: now })
          .eq('id', params.commentId)
          .eq('user_id', params.caller.userId)
          .select('id, user_id, profile_id, author_name, author_username, author_avatar, content_id, content_type, season_number, episode_number, parent_id, body, likes_count, dislikes_count, is_edited, moderation_status, created_at, updated_at')
          .single();

        if (!error && data) {
          return {
            id: data.id,
            profileId: data.profile_id,
            authorName: data.author_name,
            authorUsername: data.author_username || undefined,
            authorAvatar: data.author_avatar || null,
            contentId: data.content_id,
            contentType: data.content_type,
            seasonNumber: data.season_number,
            episodeNumber: data.episode_number,
            parentId: data.parent_id,
            body: data.body,
            likesCount: data.likes_count || 0,
            dislikesCount: data.dislikes_count || 0,
            score: (data.likes_count || 0) - (data.dislikes_count || 0),
            viewerVote: 0,
            isEdited: true,
            isOwner: true,
            moderationStatus: data.moderation_status,
            createdAt: data.created_at,
            updatedAt: data.updated_at
          };
        }
        if (error && !isMissingTableError(error)) {
          throw error;
        }
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const db = loadLocalDb();
    const target = db.comments.find((c) => c.id === params.commentId);
    if (!target) throw new Error('Comment not found.');
    if (target.userId !== params.caller.userId) throw new Error('Not authorized to edit this comment.');
    target.body = cleanBody;
    target.isEdited = true;
    target.updatedAt = now;
    saveLocalDb(db);

    const likes = db.votes.filter((v) => v.commentId === target.id && v.voteType === 1).length;
    const dislikes = db.votes.filter((v) => v.commentId === target.id && v.voteType === -1).length;
    return {
      ...target,
      likesCount: likes,
      dislikesCount: dislikes,
      score: likes - dislikes,
      viewerVote: db.votes.find((v) => v.commentId === target.id && v.userId === params.caller.userId)?.voteType || 0,
      isOwner: true
    };
  }

  async deleteComment(params: { caller: AuthCaller; commentId: string }): Promise<{ deleted: boolean }> {
    if (isSupabaseReady && params.caller.accessToken) {
      try {
        const client = getClient(params.caller.accessToken);
        const { error } = await client
          .from('content_comments')
          .delete()
          .eq('id', params.commentId)
          .eq('user_id', params.caller.userId);
        if (!error) {
          return { deleted: true };
        }
        if (!isMissingTableError(error)) {
          throw error;
        }
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const db = loadLocalDb();
    const target = db.comments.find((c) => c.id === params.commentId);
    if (!target) throw new Error('Comment not found.');
    if (target.userId !== params.caller.userId) throw new Error('Not authorized to delete this comment.');

    db.comments = db.comments.filter((c) => c.id !== params.commentId && c.parentId !== params.commentId);
    db.votes = db.votes.filter((v) => v.commentId !== params.commentId);
    saveLocalDb(db);
    return { deleted: true };
  }

  async toggleVote(params: {
    caller: AuthCaller;
    commentId: string;
    voteType: 1 | -1;
  }): Promise<{ likesCount: number; dislikesCount: number; score: number; viewerVote: 1 | -1 | 0 }> {
    if (isSupabaseReady && params.caller.accessToken) {
      try {
        const client = getClient(params.caller.accessToken);
        const { data: existing, error: fetchErr } = await client
          .from('content_comment_likes')
          .select('id, vote_type')
          .eq('comment_id', params.commentId)
          .eq('user_id', params.caller.userId)
          .maybeSingle();

        if (!fetchErr) {
          let nextViewerVote: 1 | -1 | 0 = params.voteType;
          if (existing) {
            if (existing.vote_type === params.voteType) {
              await client.from('content_comment_likes').delete().eq('id', existing.id);
              nextViewerVote = 0;
            } else {
              await client.from('content_comment_likes').update({ vote_type: params.voteType }).eq('id', existing.id);
            }
          } else {
            await client.from('content_comment_likes').insert({
              id: `vote_${params.commentId}_${params.caller.userId}`,
              comment_id: params.commentId,
              user_id: params.caller.userId,
              vote_type: params.voteType
            });
          }

          const { data: allVotes } = await client
            .from('content_comment_likes')
            .select('vote_type')
            .eq('comment_id', params.commentId);
          const likesCount = (allVotes || []).filter((v: any) => v.vote_type === 1).length;
          const dislikesCount = (allVotes || []).filter((v: any) => v.vote_type === -1).length;
          return {
            likesCount,
            dislikesCount,
            score: likesCount - dislikesCount,
            viewerVote: nextViewerVote
          };
        }
        if (!isMissingTableError(fetchErr)) throw fetchErr;
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const db = loadLocalDb();
    const existingIdx = db.votes.findIndex(
      (v) => v.commentId === params.commentId && v.userId === params.caller.userId
    );
    let nextViewerVote: 1 | -1 | 0 = params.voteType;
    if (existingIdx >= 0) {
      if (db.votes[existingIdx].voteType === params.voteType) {
        db.votes.splice(existingIdx, 1);
        nextViewerVote = 0;
      } else {
        db.votes[existingIdx].voteType = params.voteType;
      }
    } else {
      db.votes.push({
        commentId: params.commentId,
        userId: params.caller.userId,
        voteType: params.voteType
      });
    }
    saveLocalDb(db);

    const likesCount = db.votes.filter((v) => v.commentId === params.commentId && v.voteType === 1).length;
    const dislikesCount = db.votes.filter((v) => v.commentId === params.commentId && v.voteType === -1).length;
    return {
      likesCount,
      dislikesCount,
      score: likesCount - dislikesCount,
      viewerVote: nextViewerVote
    };
  }

  async reportComment(params: {
    caller: AuthCaller;
    commentId: string;
    reason: string;
    details?: string;
  }): Promise<{ reported: boolean }> {
    const cleanReason = sanitizeText(params.reason || 'Inappropriate content', 120);
    const cleanDetails = sanitizeText(params.details || '', 500);
    const now = new Date().toISOString();

    if (isSupabaseReady && params.caller.accessToken) {
      try {
        const client = getClient(params.caller.accessToken);
        const { error } = await client.from('content_comment_reports').upsert(
          {
            id: `rep_${params.commentId}_${params.caller.userId}`,
            comment_id: params.commentId,
            reporter_user_id: params.caller.userId,
            reason: cleanReason,
            details: cleanDetails,
            status: 'open',
            created_at: now
          },
          { onConflict: 'comment_id,reporter_user_id' }
        );
        if (!error) return { reported: true };
        if (!isMissingTableError(error)) throw error;
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const db = loadLocalDb();
    const already = db.reports.find(
      (r) => r.commentId === params.commentId && r.reporterUserId === params.caller.userId
    );
    if (!already) {
      db.reports.push({
        id: `rep_${Date.now()}`,
        commentId: params.commentId,
        reporterUserId: params.caller.userId,
        reason: cleanReason,
        details: cleanDetails,
        createdAt: now
      });
      saveLocalDb(db);
    }
    return { reported: true };
  }
}

export const commentService = new CommentService();
