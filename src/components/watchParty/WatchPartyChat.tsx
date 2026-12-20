// ULTRA+ Watch Party 2.0 Real-Time Chat Component
// Enhanced Typography, Avatars, Moderator/Host Badges, Unread Scroll-Jump & Preserved Spoiler Controls

import React, { useState, useRef, useEffect } from 'react';
import { Send, Eye, EyeOff, Shield, ArrowDown } from 'lucide-react';
import { WatchPartyChatMessage } from '../../types/watchParty';
import { watchPartyService } from '../../services/watchPartyService';
import { useToast } from '../../context/ToastContext';
import { WatchPartyAvatar } from '../ui/WatchPartyAvatar';

interface WatchPartyChatProps {
  partyId: string;
  currentUser: { id: string; profileId: string; name: string; avatar?: string };
  messages: WatchPartyChatMessage[];
  enabled?: boolean;
}

export const WatchPartyChat: React.FC<WatchPartyChatProps> = ({
  partyId,
  currentUser,
  messages,
  enabled = true
}) => {
  const [inputText, setInputText] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const prevLengthRef = useRef(messages.length);
  const { showToast } = useToast();

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 80;
    isNearBottomRef.current = nearBottom;
    if (nearBottom && unreadBelowCount > 0) {
      setUnreadBelowCount(0);
    }
  };

  useEffect(() => {
    const delta = messages.length - prevLengthRef.current;
    prevLengthRef.current = messages.length;
    if (delta <= 0) return;

    if (isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setUnreadBelowCount(0);
    } else {
      setUnreadBelowCount((c) => c + delta);
    }
  }, [messages.length]);

  const scrollToLatest = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setUnreadBelowCount(0);
    isNearBottomRef.current = true;
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !enabled || isSending) return;

    setIsSending(true);
    try {
      const res = await watchPartyService.sendChatMessage(partyId, trimmed, isSpoiler);
      if (!res.ok) {
        showToast(res.error || 'Unable to send message.', 'error');
        return;
      }
      setInputText('');
      setIsSpoiler(false);
      isNearBottomRef.current = true;
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    } finally {
      setIsSending(false);
    }
  };

  const toggleRevealSpoiler = (msgId: string) => {
    setRevealedSpoilers((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  if (!enabled) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400">
        <Shield className="w-7 h-7 mb-2 text-slate-500" />
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">Chat Disabled</p>
        <p className="text-xs text-slate-500 mt-1">The host has paused party chat for this session.</p>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#080A0F]">
      <div
        ref={scrollContainerRef}
        data-tv-zone="wp-chat-messages"
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 custom-scrollbar"
      >
        {messages.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-xs">
            No messages yet. Say hello to the theater.
          </div>
        ) : (
          messages.map((msg) => {
            const safeSenderName = msg.senderName || 'Viewer';
            const isSelf = msg.senderId === currentUser.id;
            const isSystem = msg.senderId === 'system';
            const isSpoilerRevealed = revealedSpoilers[msg.id];

            if (isSystem) {
              return (
                <div key={msg.id} className="text-center py-1">
                  <span className="inline-block px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-[11px] text-slate-400">
                    {msg.message}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isSelf ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <WatchPartyAvatar
                  name={safeSenderName}
                  avatar={isSelf ? msg.senderAvatar || currentUser.avatar : msg.senderAvatar}
                  seed={msg.senderId}
                  size="sm"
                  className="mt-0.5"
                />

                <div className={`max-w-[82%] space-y-1 flex flex-col ${isSelf ? 'items-end text-right' : 'items-start text-left'}`}>
                  <div className={`flex items-center gap-1.5 text-[11px] text-slate-400 flex-wrap ${isSelf ? 'justify-end' : ''}`}>
                    <span className="font-semibold text-slate-200 truncate max-w-[130px]">{safeSenderName}</span>
                    {msg.isHost && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/25 text-amber-300 font-mono text-[9px] uppercase">
                        Host
                      </span>
                    )}
                    {!msg.isHost && msg.isCoHost && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/25 text-sky-300 font-mono text-[9px] uppercase">
                        Mod
                      </span>
                    )}
                    {!msg.isHost && !msg.isCoHost && msg.isGuest && (
                      <span className="text-[10px] text-slate-500 font-mono">Guest</span>
                    )}
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>

                  <div
                    className={`px-3.5 py-2 rounded-2xl text-xs leading-relaxed shadow-sm ${
                      isSelf
                        ? 'bg-white text-black font-medium rounded-tr-sm'
                        : 'bg-[#121622] border border-white/10 text-slate-100 rounded-tl-sm'
                    }`}
                  >
                    {msg.isSpoiler && !isSpoilerRevealed ? (
                      <button
                        type="button"
                        onClick={() => toggleRevealSpoiler(msg.id)}
                        className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-400 hover:underline cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Spoiler Alert — Tap to Reveal</span>
                      </button>
                    ) : (
                      <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {unreadBelowCount > 0 && (
        <button
          type="button"
          onClick={scrollToLatest}
          className="absolute bottom-16 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold shadow-lg flex items-center gap-1.5 cursor-pointer z-20"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span>{unreadBelowCount} new message{unreadBelowCount > 1 ? 's' : ''}</span>
        </button>
      )}

      <form data-tv-zone="wp-chat-composer" onSubmit={handleSendMessage} className="p-3 bg-[#0C0F16] border-t border-white/10 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setIsSpoiler(!isSpoiler)}
          className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
            isSpoiler
              ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
              : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
          }`}
          title={isSpoiler ? 'Spoiler tag active' : 'Mark message as spoiler'}
        >
          {isSpoiler ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>

        <input
          type="text"
          maxLength={500}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={isSpoiler ? 'Type spoiler message...' : 'Message the room...'}
          className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-xl bg-black/70 border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isSending}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white text-black hover:bg-slate-200 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
