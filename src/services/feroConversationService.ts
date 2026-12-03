// ULTRA+ Fero 2.0 Conversation & Message Persistence Service
// Strictly scoped by (userId, profileId) with Supabase primary persistence and unmigrated-schema fallback.

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { FeroConversation, FeroMessage, FeroMode } from '../types/index';

const LOCAL_STORAGE_PREFIX = 'ultra_fero_conversations_v2';

function getStorageKey(userId: string, profileId: string): string {
  return `${LOCAL_STORAGE_PREFIX}:${userId}:${profileId}`;
}

export function generateConversationTitle(prompt: string): string {
  const cleaned = (prompt || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Cinema Chat';
  if (cleaned.length <= 44) return cleaned;
  return `${cleaned.slice(0, 41).trimEnd()}...`;
}

function isSchemaMissingError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42703' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function readLocalConversations(userId: string, profileId: string): FeroConversation[] {
  try {
    const raw = localStorage.getItem(getStorageKey(userId, profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalConversations(userId: string, profileId: string, conversations: FeroConversation[]) {
  try {
    localStorage.setItem(getStorageKey(userId, profileId), JSON.stringify(conversations));
  } catch {
    // Non-fatal quota guard
  }
}

export function clearAllFeroLocalCache(): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LOCAL_STORAGE_PREFIX)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export async function listFeroConversations(
  userId?: string | null,
  profileId?: string | null
): Promise<{ conversations: FeroConversation[]; isRemoteBacked: boolean }> {
  const effectiveUserId = userId || 'guest';
  const effectiveProfileId = profileId || 'guest';

  if (
    isSupabaseConfigured &&
    userId &&
    profileId &&
    !userId.startsWith('usr_')
  ) {
    try {
      const { data: convRows, error: convErr } = await supabase
        .from('fero_conversations')
        .select('*')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .order('last_message_at', { ascending: false });

      if (convErr) {
        if (!isSchemaMissingError(convErr)) {
          console.warn('[FeroConversations] Remote fetch error:', convErr.message);
        }
        return {
          conversations: readLocalConversations(effectiveUserId, effectiveProfileId),
          isRemoteBacked: false
        };
      }

      if (!convRows || convRows.length === 0) {
        return { conversations: [], isRemoteBacked: true };
      }

      const convIds = convRows.map((c: any) => c.id);
      const { data: msgRows } = await supabase
        .from('fero_messages')
        .select('*')
        .in('conversation_id', convIds)
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .order('created_at', { ascending: true });

      const msgsByConv = new Map<string, FeroMessage[]>();
      for (const m of msgRows || []) {
        const list = msgsByConv.get(m.conversation_id) || [];
        list.push({
          id: m.id,
          sender: m.sender === 'user' ? 'user' : 'fero',
          text: m.text || '',
          timestamp: m.created_at,
          thought: m.thought || undefined,
          recommendations: Array.isArray(m.recommendations) ? m.recommendations : undefined,
          watchPlan: Array.isArray(m.watch_plan) ? m.watch_plan : undefined,
          discoveryMode: m.discovery_mode || undefined,
          suggestedPrompts: Array.isArray(m.suggested_prompts) ? m.suggested_prompts : undefined
        });
        msgsByConv.set(m.conversation_id, list);
      }

      const hydrated: FeroConversation[] = convRows.map((c: any) => ({
        id: c.id,
        userId: c.user_id,
        profileId: c.profile_id,
        title: c.title || 'New Cinema Chat',
        isPinned: Boolean(c.is_pinned),
        mode: c.mode || null,
        lastMessageAt: c.last_message_at || c.created_at,
        createdAt: c.created_at,
        updatedAt: c.updated_at || c.created_at,
        messages: msgsByConv.get(c.id) || []
      }));

      writeLocalConversations(effectiveUserId, effectiveProfileId, hydrated);
      return { conversations: hydrated, isRemoteBacked: true };
    } catch (err) {
      console.warn('[FeroConversations] Falling back cleanly:', err);
    }
  }

  return {
    conversations: readLocalConversations(effectiveUserId, effectiveProfileId),
    isRemoteBacked: false
  };
}

export async function createOrSaveFeroConversation(
  conversation: FeroConversation
): Promise<boolean> {
  const { userId, profileId } = conversation;
  const existing = readLocalConversations(userId, profileId).filter((c) => c.id !== conversation.id);
  const updatedLocal = [conversation, ...existing].sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );
  writeLocalConversations(userId, profileId, updatedLocal);

  if (
    isSupabaseConfigured &&
    userId !== 'guest' &&
    profileId !== 'guest' &&
    !userId.startsWith('usr_')
  ) {
    try {
      const { error } = await supabase.from('fero_conversations').upsert({
        id: conversation.id,
        user_id: conversation.userId,
        profile_id: conversation.profileId,
        title: conversation.title,
        is_pinned: conversation.isPinned,
        mode: conversation.mode || null,
        last_message_at: conversation.lastMessageAt,
        created_at: conversation.createdAt,
        updated_at: conversation.updatedAt
      });

      if (error) {
        if (!isSchemaMissingError(error)) {
          console.warn('[FeroConversations] Save metadata failed:', error.message);
        }
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function persistFeroMessage(params: {
  conversationId: string;
  userId: string;
  profileId: string;
  message: FeroMessage;
}): Promise<void> {
  const { conversationId, userId, profileId, message } = params;
  // Never persist incomplete/aborted streaming messages or transient error placeholders
  if (message.isStreaming || message.error) return;

  const list = readLocalConversations(userId, profileId);
  const idx = list.findIndex((c) => c.id === conversationId);
  if (idx !== -1) {
    const conv = list[idx];
    const hasMsg = conv.messages.some((m) => m.id === message.id);
    const nextMsgs = hasMsg
      ? conv.messages.map((m) => (m.id === message.id ? message : m))
      : [...conv.messages, message];
    list[idx] = {
      ...conv,
      messages: nextMsgs,
      lastMessageAt: message.timestamp,
      updatedAt: message.timestamp
    };
    list.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
    writeLocalConversations(userId, profileId, list);
  }

  if (
    isSupabaseConfigured &&
    userId !== 'guest' &&
    profileId !== 'guest' &&
    !userId.startsWith('usr_')
  ) {
    try {
      await supabase.from('fero_messages').upsert({
        id: message.id,
        conversation_id: conversationId,
        user_id: userId,
        profile_id: profileId,
        sender: message.sender,
        text: message.text,
        thought: message.thought || null,
        recommendations: message.recommendations || null,
        watch_plan: message.watchPlan || null,
        suggested_prompts: message.suggestedPrompts || null,
        discovery_mode: message.discoveryMode || null,
        created_at: message.timestamp
      });

      await supabase
        .from('fero_conversations')
        .update({
          last_message_at: message.timestamp,
          updated_at: message.timestamp
        })
        .eq('id', conversationId)
        .eq('user_id', userId)
        .eq('profile_id', profileId);
    } catch {
      // Handled silently; local scoped cache retains session copy
    }
  }
}

export async function renameFeroConversation(
  userId: string,
  profileId: string,
  conversationId: string,
  title: string
): Promise<void> {
  const cleanTitle = title.trim() || 'New Cinema Chat';
  const now = new Date().toISOString();
  const list = readLocalConversations(userId, profileId).map((c) =>
    c.id === conversationId ? { ...c, title: cleanTitle, updatedAt: now } : c
  );
  writeLocalConversations(userId, profileId, list);

  if (isSupabaseConfigured && userId !== 'guest' && profileId !== 'guest' && !userId.startsWith('usr_')) {
    await supabase
      .from('fero_conversations')
      .update({ title: cleanTitle, updated_at: now })
      .eq('id', conversationId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);
  }
}

export async function togglePinFeroConversation(
  userId: string,
  profileId: string,
  conversationId: string,
  isPinned: boolean
): Promise<void> {
  const now = new Date().toISOString();
  const list = readLocalConversations(userId, profileId).map((c) =>
    c.id === conversationId ? { ...c, isPinned, updatedAt: now } : c
  );
  writeLocalConversations(userId, profileId, list);

  if (isSupabaseConfigured && userId !== 'guest' && profileId !== 'guest' && !userId.startsWith('usr_')) {
    await supabase
      .from('fero_conversations')
      .update({ is_pinned: isPinned, updated_at: now })
      .eq('id', conversationId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);
  }
}

export async function deleteFeroConversation(
  userId: string,
  profileId: string,
  conversationId: string
): Promise<void> {
  const list = readLocalConversations(userId, profileId).filter((c) => c.id !== conversationId);
  writeLocalConversations(userId, profileId, list);

  if (isSupabaseConfigured && userId !== 'guest' && profileId !== 'guest' && !userId.startsWith('usr_')) {
    await supabase
      .from('fero_conversations')
      .delete()
      .eq('id', conversationId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);
  }
}

export function groupConversationsByDate(conversations: FeroConversation[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfLast7Days = startOfToday - 7 * 86_400_000;

  const pinned: FeroConversation[] = [];
  const today: FeroConversation[] = [];
  const yesterday: FeroConversation[] = [];
  const previous7Days: FeroConversation[] = [];
  const earlier: FeroConversation[] = [];

  for (const conv of conversations) {
    if (conv.isPinned) {
      pinned.push(conv);
      continue;
    }
    const ts = new Date(conv.lastMessageAt || conv.createdAt).getTime();
    if (ts >= startOfToday) {
      today.push(conv);
    } else if (ts >= startOfYesterday) {
      yesterday.push(conv);
    } else if (ts >= startOfLast7Days) {
      previous7Days.push(conv);
    } else {
      earlier.push(conv);
    }
  }

  return { pinned, today, yesterday, previous7Days, earlier };
}
