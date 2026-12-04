// ULTRA+ Watch Party Real-Time Chat Component

import React, { useState, useRef, useEffect } from 'react';
import { Send, Eye, EyeOff, Shield } from 'lucide-react';
import { WatchPartyChatMessage } from '../../types/watchParty';
import { watchPartyService } from '../../services/watchPartyService';
import { useToast } from '../../context/ToastContext';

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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#080A0F]">
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 custom-scrollbar">
        {messages.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-xs">
            No messages yet. Say hello to the room.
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
                  <span className="inline-block px-2.5 py-1 rounded-md bg-white/[0.04] border border-white/10 text-[11px] text-slate-400">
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
                <div className="w-7 h-7 rounded-full bg-white/10 border border-white/15 overflow-hidden flex items-center justify-center text-[11px] font-semibold text-white shrink-0">
                  {msg.senderAvatar ? (
                    <img
                      src={msg.senderAvatar}
                      alt={safeSenderName}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    safeSenderName.charAt(0).toUpperCase()
                  )}
                </div>

                <div className={`max-w-[82%] space-y-1 ${isSelf ? 'items-end text-right' : 'items-start text-left'}`}>
                  <div className={`flex items-center gap-1.5 text-[11px] text-slate-400 ${isSelf ? 'justify-end' : ''}`}>
                    <span className="font-semibold text-slate-200 truncate max-w-[140px]">{safeSenderName}</span>
                    {msg.isHost && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px]">
                        Host
                      </span>
                    )}
                    {!msg.isHost && msg.isGuest && (
                      <span className="text-[10px] text-slate-500 font-mono">Guest</span>
                    )}
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>

                  <div
                    className={`px-3 py-2 rounded-xl text-xs leading-relaxed ${
                      isSelf
                        ? 'bg-white text-black font-medium'
                        : 'bg-[#121621] border border-white/10 text-slate-100'
                    }`}
                  >
                    {msg.isSpoiler && !isSpoilerRevealed ? (
                      <button
                        type="button"
                        onClick={() => toggleRevealSpoiler(msg.id)}
                        className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-400 hover:underline cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Spoiler Alert — Reveal</span>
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

      <form onSubmit={handleSendMessage} className="p-3 bg-[#0C0F16] border-t border-white/10 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setIsSpoiler(!isSpoiler)}
          className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border transition-colors shrink-0 cursor-pointer ${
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
          className="flex-1 min-w-0 min-h-[38px] px-3 rounded-lg bg-black/70 border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isSending}
          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-white text-black hover:bg-slate-200 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
