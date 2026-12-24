import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, Check, Trash2, X, Info, AlertTriangle, ShieldAlert, Sparkles, Film, Users, Zap, ExternalLink } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { SystemNotification } from '../../types/index';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';
import { openTemporaryAdAnnouncement } from '../../hooks/useTemporaryAdCampaign';
import { TEMPORARY_AD_ANNOUNCEMENT } from '../../config/temporaryAdCampaign';

export const NotificationCenter: React.FC<{
  onNavigate?: (path: string) => void;
  dataTvGroup?: string;
  dataTvOrder?: number | string;
}> = ({ onNavigate, dataTvGroup, dataTvOrder }) => {
  const {
    notifications,
    unreadCount,
    selectedCategory,
    setSelectedCategory,
    filteredNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearNotifications
  } = useNotifications();

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const categoryNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: 7,
    loop: true
  });

  const listNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'vertical',
    itemCount: filteredNotifications.length,
    onEscape: () => setIsOpen(false)
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const getIcon = (category?: string, type?: string) => {
    if (category === 'security' || type === 'alert') return <ShieldAlert className="w-4 h-4 text-rose-400" />;
    if (category === 'important') return <AlertTriangle className="w-4 h-4 text-amber-400" />;
    if (category === 'recommendations' || category === 'fero') return <Sparkles className="w-4 h-4 text-violet-400" />;
    if (category === 'watch_party') return <Users className="w-4 h-4 text-cyan-400" />;
    if (category === 'episodes') return <Film className="w-4 h-4 text-emerald-400" />;
    return <Zap className="w-4 h-4 text-blue-400" />;
  };

  const categories = [
    { id: 'all', label: 'All' },
    { id: 'unread', label: 'Unread' },
    { id: 'important', label: 'Important' },
    { id: 'recommendations', label: 'Recommendations' },
    { id: 'watch_party', label: 'Watch Party' },
    { id: 'episodes', label: 'Episodes' },
    { id: 'security', label: 'Security' }
  ];

  const handleActionClick = (notif: SystemNotification) => {
    markAsRead(notif.id);
    if (
      notif.id === TEMPORARY_AD_ANNOUNCEMENT.id ||
      notif.actionLink === TEMPORARY_AD_ANNOUNCEMENT.actionLink
    ) {
      openTemporaryAdAnnouncement();
      setIsOpen(false);
      return;
    }
    if (notif.actionLink) {
      if (notif.actionLink.startsWith('/') && onNavigate) {
        onNavigate(notif.actionLink);
      } else if (notif.actionLink.startsWith('http')) {
        window.location.href = notif.actionLink;
      }
    }
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        data-tv-group={dataTvGroup}
        data-tv-order={dataTvOrder}
        onClick={() => setIsOpen(!isOpen)}
        className="relative w-9 h-9 rounded-full bg-black/[0.05] hover:bg-black/[0.1] border border-black/10 text-black dark:bg-white/[0.06] dark:hover:bg-white/[0.14] dark:border-white/10 dark:hover:border-white/25 dark:text-slate-200 dark:hover:text-white transition-colors shrink-0 cursor-pointer flex items-center justify-center"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4 text-inherit" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white border border-black/80" data-keep-white="true">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            data-tv-modal="true"
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="absolute right-0 mt-2.5 w-80 sm:w-96 rounded-2xl bg-white border border-black/12 text-black shadow-2xl dark:bg-[#0C0E13] dark:border-white/12 dark:text-white dark:shadow-black/80 overflow-hidden z-50 flex flex-col max-h-[85vh]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-black/10 bg-black/[0.02] dark:border-white/10 dark:bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-black dark:text-white" />
                <h3 className="font-bold text-sm text-black dark:text-white">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-black dark:text-rose-300 border border-rose-500/30">
                    {unreadCount} Unread
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {notifications.length > 0 && (
                  <>
                    <button
                      onClick={markAllAsRead}
                      className="text-[11px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      Mark Read
                    </button>
                    <button
                      onClick={clearNotifications}
                      className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  data-tv-modal-close="true"
                  aria-label="Close notifications"
                  className="p-1 rounded-lg text-slate-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div
              ref={categoryNav.containerRef}
              {...categoryNav.containerProps}
              role="tablist"
              aria-label="Notification categories"
              className="px-3 py-2 border-b border-black/10 dark:border-white/10 flex gap-1.5 overflow-x-auto scrollbar-none bg-black/[0.03] dark:bg-black/40"
            >
              {categories.map((cat, idx) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    role="tab"
                    aria-selected={active}
                    {...categoryNav.getItemProps(idx)}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer transition-all ${
                      active
                        ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
                        : 'bg-black/[0.05] text-black hover:bg-black/10 dark:bg-white/5 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white'
                    }`}
                    data-keep-white={active ? 'true' : undefined}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* List */}
            <div className="overflow-y-auto overflow-x-hidden flex-1 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
              {filteredNotifications.length === 0 ? (
                <div className="px-4 py-10 text-center flex flex-col items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-white/[0.03] flex items-center justify-center mb-3">
                    <Bell className="w-5 h-5 text-slate-500" />
                  </div>
                  <p className="text-sm font-medium text-slate-400">No notifications in this category</p>
                  <p className="text-xs text-slate-500 mt-1">Activity, episode alerts, and security notices will appear here.</p>
                </div>
              ) : (
                <div
                  ref={listNav.containerRef}
                  {...listNav.containerProps}
                  role="list"
                  aria-label="Notifications"
                  className="divide-y divide-white/5"
                >
                  {filteredNotifications.map((notif, idx) => (
                    <div
                      key={notif.id}
                      role="listitem"
                      {...listNav.getItemProps(idx, {
                        onActivate: () => handleActionClick(notif)
                      })}
                      className={`p-3.5 flex gap-3 transition-colors relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black dark:focus-visible:ring-white ${
                        !notif.isRead ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">{getIcon(notif.category, notif.type)}</div>

                      <div className="flex-1 min-w-0 pr-6">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                            {notif.category || 'system'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            · {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <h4 className={`text-xs font-semibold leading-snug ${!notif.isRead ? 'text-white' : 'text-slate-200'}`}>
                          {notif.title}
                        </h4>

                        <p className={`text-xs leading-relaxed mt-1 ${!notif.isRead ? 'text-slate-200' : 'text-slate-300'}`}>
                          {notif.message}
                        </p>

                        {notif.actionLabel && (
                          <button
                            onClick={() => handleActionClick(notif)}
                            className="mt-2 px-3 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-90 transition-opacity"
                          >
                            <span>{notif.actionLabel}</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Right Action Menu */}
                      <div className="absolute right-3 top-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => markAsRead(notif.id)}
                          title="Toggle Read State"
                          className="p-1 rounded bg-white/10 hover:bg-white/20 text-slate-300 text-[10px] cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => deleteNotification(notif.id)}
                          title="Dismiss Notification"
                          className="p-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
