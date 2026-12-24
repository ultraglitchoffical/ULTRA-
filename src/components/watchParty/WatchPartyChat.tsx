// ULTRA+ Watch Party Real-Time Chat Component
// Grouped Messages, Monochrome Styling, Emoji Picker, Spoiler Controls & Container-Only Auto-Scroll

import React, { useState, useRef, useEffect } from 'react';
import { Send, Eye, EyeOff, Shield, ArrowDown, Smile } from 'lucide-react';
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

const COMPOSER_EMOJIS = ['😂', '❤️', '🔥', '😲', '👏', '😢', '👍', '🎬', '🍿', '💀', '🤯', '✨'];

export const WatchPartyChat: React.FC<WatchPartyChatProps> = ({
  partyId,
  currentUser,
  messages,
  enabled = true
}) => {
  const [inputText, setInputText] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const prevLengthRef = useRef(messages.length);
  const { showToast } = useToast();

  const scrollContainerToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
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
      scrollContainerToBottom('smooth');
      setUnreadBelowCount(0);
    } else {
      setUnreadBelowCount((c) => c + delta);
    }
  }, [messages.length]);

  // Dismiss emoji picker on Escape or outside click
  useEffect(() => {
    if (!isEmojiOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setIsEmojiOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsEmojiOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isEmojiOpen]);

  const scrollToLatest = () => {
    scrollContainerToBottom('smooth');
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
      setIsEmojiOpen(false);
      isNearBottomRef.current = true;
      setTimeout(() => scrollContainerToBottom('smooth'), 40);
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
        <Shield className="w-6 h-6 mb-2 text-slate-600" />
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">Chat Paused</p>
        <p className="text-xs text-slate-500 mt-1 max-w-xs">
          The host has disabled room chat for this screening.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#080A0F]">
      <div
        ref={scrollContainerRef}
        data-tv-zone="wp-chat-messages"
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-4 py-4 custom-scrollbar"
      >
        {messages.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center text-slate-500 text-xs gap-1">
            <p className="text-slate-400 font-medium">No messages yet</p>
            <p>Start the conversation while watching together.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {messages.map((msg, idx) => {
              const safeSenderName = msg.senderName || 'Viewer';
              const isSelf = msg.senderId === currentUser.id;
              const isSystem = msg.senderId === 'system';
              const isSpoilerRevealed = revealedSpoilers[msg.id];
              const prev = idx > 0 ? messages[idx - 1] : null;
              const isGrouped =
                !isSystem &&
                Boolean(prev) &&
                prev!.senderId !== 'system' &&
                prev!.senderId === msg.senderId &&
                Math.abs(new Date(msg.createdAt || 0).getTime() - new Date(prev!.createdAt || 0).getTime()) < 5 * 60 * 1000;

              if (isSystem) {
                return (
                  <div key={msg.id} className="text-center py-2.5">
                    <span className="inline-block text-[11px] text-slate-500 leading-snug max-w-[90%]">
                      {msg.message}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${isSelf ? 'flex-row-reverse' : 'flex-row'} ${
                    isGrouped ? 'pt-0.5' : 'pt-3 first:pt-0'
                  }`}
                >
                  {isGrouped ? (
                    <div className="w-7 shrink-0" aria-hidden="true" />
                  ) : (
                    <WatchPartyAvatar
                      name={safeSenderName}
                      avatar={isSelf ? msg.senderAvatar || currentUser.avatar : msg.senderAvatar}
                      seed={msg.senderId}
                      size="sm"
                      className="mt-0.5"
                    />
                  )}

                  <div
                    className={`max-w-[82%] flex flex-col ${
                      isSelf ? 'items-end text-right' : 'items-start text-left'
                    }`}
                  >
                    {!isGrouped && (
                      <div
                        className={`flex items-center gap-1.5 text-[11px] text-slate-500 mb-1 flex-wrap ${
                          isSelf ? 'justify-end' : ''
                        }`}
                      >
                        <span className="font-medium text-slate-200 truncate max-w-[140px]">
                          {isSelf ? 'You' : safeSenderName}
                        </span>
                        {msg.isHost && (
                          <span className="text-[10px] font-medium text-amber-300">Host</span>
                        )}
                        {!msg.isHost && msg.isCoHost && (
                          <span className="text-[10px] font-medium text-sky-300">Mod</span>
                        )}
                        {!msg.isHost && !msg.isCoHost && msg.isGuest && (
                          <span className="text-[10px] text-slate-500">Guest</span>
                        )}
                        <span className="text-[10px] text-slate-600 tabular-nums shrink-0">
                          {msg.createdAt
                            ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : ''}
                        </span>
                      </div>
                    )}

                    <div
                      className={`px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed ${
                        isSelf
                          ? 'bg-white text-black font-medium rounded-tr-md'
                          : 'bg-[#14171F] text-slate-100 rounded-tl-md'
                      }`}
                    >
                      {msg.isSpoiler && !isSpoilerRevealed ? (
                        <button
                          type="button"
                          onClick={() => toggleRevealSpoiler(msg.id)}
                          className={`flex items-center gap-1.5 text-xs font-medium hover:underline cursor-pointer ${
                            isSelf ? 'text-neutral-700' : 'text-amber-300'
                          }`}
                        >
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                          <span>Spoiler — Tap to reveal</span>
                        </button>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {unreadBelowCount > 0 && (
        <button
          type="button"
          onClick={scrollToLatest}
          className="absolute bottom-[72px] left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold shadow-xl flex items-center gap-1.5 cursor-pointer z-20 whitespace-nowrap"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span className="tabular-nums">
            {unreadBelowCount} new message{unreadBelowCount > 1 ? 's' : ''}
          </span>
        </button>
      )}

      {/* Keyboard-Safe Composer */}
      <form
        data-tv-zone="wp-chat-composer"
        onSubmit={handleSendMessage}
        className="relative px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-[#0B0D12] border-t border-white/[0.08] flex items-center gap-2 shrink-0"
      >
        <button
          type="button"
          onClick={() => setIsSpoiler((v) => !v)}
          className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
            isSpoiler
              ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
              : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
          }`}
          title={isSpoiler ? 'Spoiler blur active' : 'Mark message as spoiler'}
          aria-label={isSpoiler ? 'Disable spoiler blur' : 'Mark message as spoiler'}
        >
          {isSpoiler ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>

        <div ref={emojiRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsEmojiOpen((v) => !v)}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              isEmojiOpen
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
            }`}
            title="Insert emoji"
            aria-label="Insert emoji"
          >
            <Smile className="w-4 h-4" />
          </button>

          {isEmojiOpen && (
            <div className="absolute bottom-full left-0 mb-2 p-2 rounded-xl bg-[#12151D] border border-white/[0.12] shadow-2xl grid grid-cols-6 gap-1 z-30 w-[216px]">
              {COMPOSER_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setInputText((prev) => `${prev}${emoji}`.slice(0, 500));
                    setIsEmojiOpen(false);
                  }}
                  className="w-8 h-8 rounded-lg hover:bg-white/[0.1] text-base flex items-center justify-center cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <input
          type="text"
          maxLength={500}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={isSpoiler ? 'Write a spoiler message...' : 'Message the room...'}
          className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-xl bg-black/60 border border-white/[0.1] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/35"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isSending}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white text-black hover:bg-neutral-200 disabled:opacity-35 transition-colors shrink-0 cursor-pointer"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
