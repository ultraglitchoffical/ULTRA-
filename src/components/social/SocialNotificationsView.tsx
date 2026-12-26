// ULTRA+ Social — Notifications & Preferences View

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { SocialNotification } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';

export const SocialNotificationsView: React.FC = () => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [items, setItems] = useState<SocialNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await socialApi.getNotifications());
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    await socialApi.markNotificationRead(id);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
  };

  const markAll = async () => {
    await socialApi.markAllNotificationsRead();
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || now })));
  };

  const cardCls = isLight ? 'bg-white border border-black/10 text-black' : 'bg-[#0C0F15] border border-white/10 text-white';
  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';

  return (
    <div className={`rounded-2xl p-5 ${cardCls}`}>
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4" />
          <h3 className="text-sm font-semibold">Notifications</h3>
        </div>
        {items.some((n) => !n.readAt) && (
          <button
            type="button"
            onClick={markAll}
            className="inline-flex items-center gap-1.5 text-xs font-medium underline cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {error && <p className="text-xs text-rose-400 mb-3">{error}</p>}

      {loading ? (
        <p className={`text-xs ${mutedCls}`}>Loading notifications...</p>
      ) : items.length === 0 ? (
        <p className={`text-xs ${mutedCls}`}>You are all caught up.</p>
      ) : (
        <div className="divide-y divide-white/10">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => !n.readAt && markRead(n.id)}
              className={`w-full text-left py-3 px-2 rounded-lg flex items-start justify-between gap-3 cursor-pointer ${
                !n.readAt ? (isLight ? 'bg-black/[0.03]' : 'bg-white/[0.04]') : ''
              }`}
            >
              <div>
                <p className={`text-xs ${!n.readAt ? 'font-semibold' : ''}`}>{n.summary}</p>
                <p className={`text-[11px] mt-0.5 tabular-nums ${mutedCls}`}>
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              {!n.readAt && <span className="text-[10px] font-semibold uppercase tracking-wider shrink-0">New</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
