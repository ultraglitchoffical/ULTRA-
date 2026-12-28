// ULTRA+ Social — Private 1:1 Direct Messaging View
// Enforces backend membership checks, message requests, read receipts, and blocks.

import React, { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { SocialConversation, SocialMessage } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';

interface SocialMessagesViewProps {
  currentUserId: string;
  initialTargetUserId?: string | null;
}

export const SocialMessagesView: React.FC<SocialMessagesViewProps> = ({ currentUserId, initialTargetUserId }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [conversations, setConversations] = useState<SocialConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SocialMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    setLoading(true);
    try {
      const list = await socialApi.getConversations();
      setConversations(list);
      if (!selectedId && list.length > 0) setSelectedId(list[0].id);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load conversations.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void (async () => {
      if (initialTargetUserId && initialTargetUserId !== currentUserId) {
        try {
          const conv = await socialApi.startConversation(initialTargetUserId);
          setSelectedId(conv.id);
        } catch (err: any) {
          setError(err?.message || 'Unable to start conversation.');
        }
      }
      await loadConversations();
    })();
  }, [initialTargetUserId, currentUserId, loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    let active = true;
    const fetchMsgs = async () => {
      try {
        const list = await socialApi.getMessages(selectedId);
        if (active) setMessages(list);
      } catch (err: any) {
        if (active) setError(err?.message || 'Unable to load messages.');
      }
    };
    void fetchMsgs();
    const timer = setInterval(fetchMsgs, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    try {
      const sent = await socialApi.sendMessage(selectedId, draft.trim());
      setMessages((prev) => [...prev, sent]);
      setDraft('');
      void loadConversations();
    } catch (err: any) {
      setError(err?.message || 'Unable to send message.');
    }
  };

  const handleRequestDecision = async (convId: string, decision: 'accept' | 'decline') => {
    try {
      await socialApi.respondMessageRequest(convId, decision);
      if (decision === 'decline' && selectedId === convId) setSelectedId(null);
      await loadConversations();
    } catch (err: any) {
      setError(err?.message || 'Unable to update message request.');
    }
  };

  const selected = conversations.find((c) => c.id === selectedId) || null;
  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';
  const cardCls = isLight ? 'bg-white border border-black/10 text-black' : 'bg-[#0C0F15] border border-white/10 text-white';

  return (
    <div className={`rounded-2xl overflow-hidden grid md:grid-cols-[280px_1fr] min-h-[480px] ${cardCls}`}>
      <aside className={`border-b md:border-b-0 md:border-r p-3 space-y-1 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
        <h3 className="text-xs font-semibold uppercase tracking-wider px-2 py-1.5">Messages</h3>
        {loading ? (
          <p className={`text-xs px-2 py-2 ${mutedCls}`}>Loading...</p>
        ) : conversations.length === 0 ? (
          <p className={`text-xs px-2 py-2 ${mutedCls}`}>No conversations yet. Visit a member profile to start a message.</p>
        ) : (
          conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              className={`w-full text-left px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                selectedId === c.id
                  ? isLight ? 'bg-black/10 font-semibold' : 'bg-white/15 font-semibold'
                  : isLight ? 'hover:bg-black/5' : 'hover:bg-white/[0.06]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs truncate">@{c.peer.handle}</span>
                {c.unreadCount > 0 && <span className="text-[10px] font-bold tabular-nums">{c.unreadCount}</span>}
              </div>
              <p className={`text-[11px] truncate mt-0.5 ${mutedCls}`}>
                {c.membershipStatus === 'request' ? 'Message request' : c.lastMessagePreview || 'No messages yet'}
              </p>
            </button>
          ))
        )}
      </aside>

      <div className="flex flex-col">
        {!selected ? (
          <div className={`flex-1 flex items-center justify-center p-6 text-xs ${mutedCls}`}>
            Select a conversation to read and reply privately.
          </div>
        ) : (
          <>
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              <div>
                <p className="text-sm font-semibold">{selected.peer.displayName}</p>
                <p className={`text-[11px] ${mutedCls}`}>@{selected.peer.handle}</p>
              </div>
              {selected.membershipStatus === 'request' && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleRequestDecision(selected.id, 'accept')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}>Accept</button>
                  <button type="button" onClick={() => handleRequestDecision(selected.id, 'decline')} className="px-3 py-1.5 rounded-lg text-xs border border-white/15 cursor-pointer">Decline</button>
                </div>
              )}
            </div>

            <div className="flex-1 p-4 space-y-2.5 overflow-y-auto max-h-[420px]">
              {messages.map((m) => {
                const mine = m.senderId === currentUserId;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs ${
                      mine
                        ? isLight ? 'bg-black text-white' : 'bg-white text-black'
                        : isLight ? 'bg-black/[0.06] text-black' : 'bg-white/[0.08] text-white'
                    }`}>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p className={`text-[10px] mt-1 opacity-65 tabular-nums`}>
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {mine ? (m.readAt ? ' · Read' : ' · Sent') : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {selected.membershipStatus === 'request' && (
              <div className={`px-4 py-2 border-t text-[11px] ${mutedCls} ${isLight ? 'border-black/10' : 'border-white/10'}`}>
                Accept this message request to continue the conversation.
              </div>
            )}

            <form onSubmit={handleSend} className={`p-3 border-t flex gap-2 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                disabled={selected.membershipStatus === 'declined' || selected.membershipStatus === 'left' || selected.membershipStatus === 'request'}
                placeholder={
                  selected.membershipStatus === 'request'
                    ? 'Accept request before replying...'
                    : selected.membershipStatus === 'declined' || selected.membershipStatus === 'left'
                    ? 'This conversation is closed.'
                    : 'Write a private message...'
                }
                className={`flex-1 rounded-xl px-3.5 py-2 text-xs border disabled:opacity-50 ${isLight ? 'bg-neutral-50 border-black/15' : 'bg-white/[0.03] border-white/15'}`}
              />
              <button
                type="submit"
                disabled={selected.membershipStatus === 'declined' || selected.membershipStatus === 'left' || selected.membershipStatus === 'request'}
                aria-label="Send message"
                className={`px-4 min-h-[40px] rounded-xl cursor-pointer disabled:opacity-50 ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
        {error && <p className="px-4 pb-3 text-xs text-rose-400">{error}</p>}
      </div>
    </div>
  );
};
