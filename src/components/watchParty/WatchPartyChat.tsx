// ULTRA+ Watch Party 2.0 Real-Time Chat
// Rounded Glossy Glass Styling, Replies, Custom Emoji Rendering, @Mentions, Copy/Report & Spoiler Blur

import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Eye,
  EyeOff,
  Shield,
  ArrowDown,
  Smile,
  Reply,
  Copy,
  Flag,
  X,
  AtSign,
  Music2
} from 'lucide-react';
import {
  CustomEmojiItem,
  WatchPartyChatMessage,
  WatchPartyChatReplyRef,
  WatchPartyCustomEmojiToken
} from '../../types/watchParty';
import { watchPartyService } from '../../services/watchPartyService';
import { useToast } from '../../context/ToastContext';
import { WatchPartyAvatar } from '../ui/WatchPartyAvatar';
import { EmojiPickerPopover } from './EmojiPickerPopover';

interface WatchPartyChatProps {
  partyId: string;
  currentUser: { id: string; profileId: string; name: string; avatar?: string; isGuest?: boolean };
  messages: WatchPartyChatMessage[];
  enabled?: boolean;
  onOpenSoundboard?: () => void;
  reducedMotion?: boolean;
}

function renderMessageBody(
  text: string,
  customEmojis?: WatchPartyCustomEmojiToken[]
): React.ReactNode {
  if (!customEmojis || customEmojis.length === 0) {
    return text;
  }
  const map = new Map(customEmojis.map((e) => [e.shortcode.toLowerCase(), e]));
  const parts = text.split(/(:[a-zA-Z0-9_-]{2,32}:)/g);
  return parts.map((part, idx) => {
    if (part.startsWith(':') && part.endsWith(':')) {
      const code = part.slice(1, -1).toLowerCase();
      const found = map.get(code);
      if (found && (found.imageUrl.startsWith('https://') || found.imageUrl.startsWith('http://localhost') || found.imageUrl.startsWith('http://127.0.0.1'))) {
        return (
          <img
            key={`${code}-${idx}`}
            src={found.imageUrl}
            alt={`:${found.shortcode}:`}
            title={found.name || `:${found.shortcode}:`}
            className="inline-block w-5 h-5 object-contain align-text-bottom mx-0.5"
          />
        );
      }
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const WatchPartyChat: React.FC<WatchPartyChatProps> = ({
  partyId,
  currentUser,
  messages,
  enabled = true,
  onOpenSoundboard,
  reducedMotion = false
}) => {
  const [inputText, setInputText] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);
  const [replyingTo, setReplyingTo] = useState<WatchPartyChatReplyRef | null>(null);
  const [selectedCustomEmojis, setSelectedCustomEmojis] = useState<WatchPartyCustomEmojiToken[]>([]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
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

  const handleInsertUnicode = (emoji: string) => {
    setInputText((prev) => `${prev}${emoji}`.slice(0, 500));
    setSendError(null);
    inputRef.current?.focus();
  };

  const handleInsertCustom = (emoji: CustomEmojiItem) => {
    const tokenText = `:${emoji.shortcode}:`;
    setInputText((prev) => {
      const spacer = prev && !prev.endsWith(' ') ? ' ' : '';
      return `${prev}${spacer}${tokenText} `.slice(0, 500);
    });
    setSelectedCustomEmojis((prev) => {
      if (prev.some((e) => e.shortcode === emoji.shortcode)) return prev;
      return [
        ...prev.slice(-7),
        {
          shortcode: emoji.shortcode,
          imageUrl: emoji.assetUrl,
          name: emoji.name,
          animated: emoji.isAnimated
        }
      ];
    });
    setSendError(null);
    inputRef.current?.focus();
  };

  const handleStartReply = (msg: WatchPartyChatMessage) => {
    setReplyingTo({
      messageId: msg.id,
      senderName: msg.senderName || 'Viewer',
      preview: (msg.isSpoiler ? 'Spoiler message' : msg.message || '').slice(0, 100)
    });
    inputRef.current?.focus();
  };

  const handleMention = (name: string) => {
    const clean = (name || '').trim().split(/\s+/)[0];
    if (!clean) return;
    setInputText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${clean} `.slice(0, 500));
    inputRef.current?.focus();
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Message copied.', 'success');
    } catch {
      showToast('Unable to copy message.', 'error');
    }
  };

  const handleReportMessage = async (msg: WatchPartyChatMessage) => {
    try {
      await watchPartyService.submitReport(partyId, {
        reportedParticipantId: msg.senderId,
        reportedMessageId: msg.id,
        reason: 'Inappropriate chat message',
        category: 'chat'
      });
      showToast('Message reported for review.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to report message.', 'error');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !enabled || isSending) return;

    setIsSending(true);
    setSendError(null);
    const activeTokens = selectedCustomEmojis.filter((token) =>
      trimmed.toLowerCase().includes(`:${token.shortcode.toLowerCase()}:`)
    );

    try {
      const res = await watchPartyService.sendChatMessage(partyId, trimmed, isSpoiler, {
        replyTo: replyingTo || undefined,
        customEmojis: activeTokens.length > 0 ? activeTokens : undefined
      });
      if (!res.ok) {
        const errText = res.error || 'Unable to send message.';
        setSendError(errText);
        showToast(errText, 'error');
        return;
      }
      setInputText('');
      setIsSpoiler(false);
      setIsEmojiOpen(false);
      setReplyingTo(null);
      setSelectedCustomEmojis([]);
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
        <div className="w-12 h-12 rounded-2xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center mb-3">
          <Shield className="w-5 h-5 text-slate-400" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-200">Chat Paused</p>
        <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
          The host has disabled room chat for this screening.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-transparent">
      <div
        ref={scrollContainerRef}
        data-tv-zone="wp-chat-messages"
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-4 py-4 custom-scrollbar"
      >
        {messages.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center text-slate-400 text-xs gap-1.5">
            <p className="text-slate-200 font-semibold">Room chat is quiet</p>
            <p className="text-slate-400 max-w-[220px] leading-relaxed">
              Say hello, drop a reaction, or reply to a moment while watching together.
            </p>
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
                !msg.replyTo &&
                Boolean(prev) &&
                prev!.senderId !== 'system' &&
                prev!.senderId === msg.senderId &&
                Math.abs(new Date(msg.createdAt || 0).getTime() - new Date(prev!.createdAt || 0).getTime()) < 5 * 60 * 1000;

              if (isSystem) {
                return (
                  <div key={msg.id} className="text-center py-2">
                    <span className="inline-block px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.06] text-[11px] text-slate-400 leading-snug max-w-[92%]">
                      {msg.message}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`group flex items-start gap-2.5 ${isSelf ? 'flex-row-reverse' : 'flex-row'} ${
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
                        className={`flex items-center gap-1.5 text-[11px] text-slate-400 mb-1 flex-wrap ${
                          isSelf ? 'justify-end' : ''
                        }`}
                      >
                        <span className="font-semibold text-slate-100 truncate max-w-[140px]">
                          {isSelf ? 'You' : safeSenderName}
                        </span>
                        {msg.isHost && (
                          <span className="text-[10px] font-semibold text-amber-300">Host</span>
                        )}
                        {!msg.isHost && msg.isCoHost && (
                          <span className="text-[10px] font-semibold text-sky-300">Mod</span>
                        )}
                        {!msg.isHost && !msg.isCoHost && msg.isGuest && (
                          <span className="text-[10px] text-slate-400">Guest</span>
                        )}
                        <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                          {msg.createdAt
                            ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : ''}
                        </span>
                      </div>
                    )}

                    <div
                      className={`px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed border ${
                        isSelf
                          ? 'bg-white text-black font-medium rounded-tr-md border-white/90 shadow-sm'
                          : 'bg-white/[0.07] text-slate-100 rounded-tl-md border-white/[0.1]'
                      }`}
                    >
                      {msg.replyTo && (
                        <div
                          className={`mb-1.5 px-2.5 py-1 rounded-xl border-l-2 text-[11px] text-left ${
                            isSelf
                              ? 'bg-black/[0.06] border-black/30 text-neutral-700'
                              : 'bg-black/25 border-sky-300/70 text-slate-300'
                          }`}
                        >
                          <p className="font-semibold truncate">{msg.replyTo.senderName}</p>
                          <p className="opacity-80 truncate">{msg.replyTo.preview}</p>
                        </div>
                      )}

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
                        <p className="whitespace-pre-wrap break-words">
                          {renderMessageBody(msg.message, msg.customEmojis)}
                        </p>
                      )}
                    </div>

                    {/* Message Quick Actions */}
                    <div
                      className={`mt-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${
                        isSelf ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleStartReply(msg)}
                        title="Reply"
                        aria-label="Reply to message"
                        className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Reply className="w-3 h-3" />
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleMention(safeSenderName)}
                          title="Mention viewer"
                          aria-label={`Mention ${safeSenderName}`}
                          className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] text-slate-300 hover:text-white cursor-pointer"
                        >
                          <AtSign className="w-3 h-3" />
                        </button>
                      )}
                      {!msg.isSpoiler && (
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.message)}
                          title="Copy text"
                          aria-label="Copy message"
                          className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] text-slate-300 hover:text-white cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      )}
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleReportMessage(msg)}
                          title="Report message"
                          aria-label="Report message"
                          className="p-1 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Flag className="w-3 h-3" />
                        </button>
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
          className="absolute bottom-[82px] left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold shadow-xl flex items-center gap-1.5 cursor-pointer z-20 whitespace-nowrap"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span className="tabular-nums">
            {unreadBelowCount} new message{unreadBelowCount > 1 ? 's' : ''}
          </span>
        </button>
      )}

      {/* Keyboard-Safe Glossy Composer */}
      <form
        data-tv-zone="wp-chat-composer"
        onSubmit={handleSendMessage}
        className="relative px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/25 border-t border-white/[0.08] space-y-2 shrink-0"
      >
        {replyingTo && (
          <div className="px-3 py-1.5 rounded-2xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-between gap-2 text-[11px]">
            <div className="min-w-0">
              <span className="font-semibold text-sky-300">Replying to {replyingTo.senderName}</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-slate-300 truncate">{replyingTo.preview}</span>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              aria-label="Cancel reply"
              className="p-0.5 rounded-lg text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {sendError && (
          <p className="text-[11px] text-rose-300 px-1">{sendError}</p>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsSpoiler((v) => !v)}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl border transition-colors shrink-0 cursor-pointer ${
              isSpoiler
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-white/[0.05] border-white/[0.1] text-slate-300 hover:text-white hover:bg-white/[0.1]'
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
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl border transition-colors cursor-pointer ${
                isEmojiOpen
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.05] border-white/[0.1] text-slate-300 hover:text-white hover:bg-white/[0.1]'
              }`}
              title="Open emoji picker"
              aria-label="Open emoji picker"
            >
              <Smile className="w-4 h-4" />
            </button>

            {isEmojiOpen && (
              <div className="absolute bottom-full left-0 mb-2 z-40 w-[330px] sm:w-[350px] max-w-[90vw]">
                <EmojiPickerPopover
                  onSelectUnicode={handleInsertUnicode}
                  onSelectCustom={handleInsertCustom}
                  onClose={() => setIsEmojiOpen(false)}
                  isAuthenticated={!currentUser.isGuest}
                  currentUserName={currentUser.name}
                  currentProfileId={currentUser.profileId}
                  reducedMotion={reducedMotion}
                />
              </div>
            )}
          </div>

          {onOpenSoundboard && (
            <button
              type="button"
              onClick={onOpenSoundboard}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl bg-white/[0.05] border border-white/[0.1] text-slate-300 hover:text-white hover:bg-white/[0.1] transition-colors shrink-0 cursor-pointer"
              title="Open room soundboard"
              aria-label="Open room soundboard"
            >
              <Music2 className="w-4 h-4" />
            </button>
          )}

          <input
            ref={inputRef}
            type="text"
            maxLength={500}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              if (sendError) setSendError(null);
            }}
            placeholder={
              replyingTo
                ? `Reply to ${replyingTo.senderName}...`
                : isSpoiler
                ? 'Write a spoiler message...'
                : 'Message the room...'
            }
            className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-2xl bg-white/[0.06] border border-white/[0.12] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-white/35"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || isSending}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl bg-white text-black hover:bg-neutral-200 disabled:opacity-35 transition-colors shrink-0 cursor-pointer"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
