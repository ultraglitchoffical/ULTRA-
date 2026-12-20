import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { SystemNotification, NotificationCategory } from '../types/index';
import { api } from '../services/api';

export interface NotificationContextType {
  notifications: SystemNotification[];
  unreadCount: number;
  selectedCategory: string;
  setSelectedCategory: (category: string) => void;
  filteredNotifications: SystemNotification[];
  addNotification: (notification: { title: string; message: string; category?: string; type?: string; actionLabel?: string; actionLink?: string; priority?: any }) => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearNotifications: () => void;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await api.getUserNotifications();
      if (Array.isArray(data)) {
        setNotifications(data);
      }
    } catch {
      // Silently fall back
    }
  }, []);

  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchNotifications();
    }, 60000); // 60s cadence, paused when tab is hidden

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchNotifications();
      }
    };

    const handleLogout = () => {
      setNotifications([]);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('ultra:logout', handleLogout);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('ultra:logout', handleLogout);
    };
  }, [fetchNotifications]);

  const addNotification = useCallback((notif: { title: string; message: string; category?: string; type?: any; actionLabel?: string; actionLink?: string; priority?: any }) => {
    const newNotif: SystemNotification = {
      ...notif,
      id: `notif_local_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      category: (notif.category || 'system') as NotificationCategory,
      type: (notif.type || 'info') as any,
      isRead: false,
      timestamp: new Date().toISOString()
    };
    setNotifications((prev) => [newNotif, ...prev]);
  }, []);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    try {
      await api.markNotificationRead(id);
    } catch {
      // Handled
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await api.markAllNotificationsRead();
    } catch {
      // Handled
    }
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await api.deleteNotification(id);
    } catch {
      // Handled
    }
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (selectedCategory === 'all') return notifications;
    if (selectedCategory === 'unread') return notifications.filter((n) => !n.isRead);
    return notifications.filter((n) => n.category === selectedCategory);
  }, [notifications, selectedCategory]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      selectedCategory,
      setSelectedCategory,
      filteredNotifications,
      addNotification,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      clearNotifications,
      refreshNotifications: fetchNotifications
    }),
    [
      notifications,
      unreadCount,
      selectedCategory,
      filteredNotifications,
      addNotification,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      clearNotifications,
      fetchNotifications
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
