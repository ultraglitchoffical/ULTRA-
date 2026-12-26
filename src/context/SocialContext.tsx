// ULTRA+ Social — Account-Scoped React Context
// Deliberately isolated from UserDataContext / personalizationEngine / Recombee.

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { SOCIAL_DEFAULT_LAUNCH_UTC, SocialEffectiveStatus, SocialProfile } from '../types/social';
import { SocialApiError, socialApi } from '../services/socialApi';
import { useAuth } from './AuthContext';

const ANNOUNCEMENT_DISMISS_KEY = 'ultra_social_live_announcement_dismissed_v1';

interface SocialContextValue {
  status: SocialEffectiveStatus | null;
  profile: SocialProfile | null;
  loading: boolean;
  setupError: { code: string; message: string } | null;
  unreadNotifications: number;
  announcementDismissed: boolean;
  dismissAnnouncement: () => void;
  refreshStatus: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfile: (profile: SocialProfile | null) => void;
  plannedLaunchUtc: string;
}

const SocialContext = createContext<SocialContextValue | null>(null);

export const SocialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [status, setStatus] = useState<SocialEffectiveStatus | null>(null);
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupError, setSetupError] = useState<{ code: string; message: string } | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [announcementDismissed, setAnnouncementDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ANNOUNCEMENT_DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const dismissAnnouncement = useCallback(() => {
    setAnnouncementDismissed(true);
    try {
      localStorage.setItem(ANNOUNCEMENT_DISMISS_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await socialApi.getStatus();
      setStatus(next);
      setSetupError(null);
    } catch (err) {
      if (err instanceof SocialApiError && err.statusCode === 503) {
        setSetupError({ code: err.code, message: err.message });
      }
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setUnreadNotifications(0);
      return;
    }
    try {
      const me = await socialApi.getMe();
      setStatus(me.status);
      setProfile(me.profile);
      setSetupError(null);
      if (me.status.canAccessFullSocial && me.profile) {
        try {
          const notifs = await socialApi.getNotifications();
          setUnreadNotifications(notifs.filter((n) => !n.readAt).length);
        } catch {
          // non-blocking
        }
      }
    } catch (err) {
      if (err instanceof SocialApiError && err.statusCode === 503) {
        setSetupError({ code: err.code, message: err.message });
      }
      setProfile(null);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await refreshStatus();
      if (user) {
        await refreshProfile();
      } else {
        setProfile(null);
        setUnreadNotifications(0);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, refreshStatus, refreshProfile]);

  return (
    <SocialContext.Provider
      value={{
        status,
        profile,
        loading,
        setupError,
        unreadNotifications,
        announcementDismissed,
        dismissAnnouncement,
        refreshStatus,
        refreshProfile,
        setProfile,
        plannedLaunchUtc: status?.scheduledLaunchAt || SOCIAL_DEFAULT_LAUNCH_UTC
      }}
    >
      {children}
    </SocialContext.Provider>
  );
};

export function useSocial() {
  const ctx = useContext(SocialContext);
  if (!ctx) {
    throw new Error('useSocial must be used within SocialProvider.');
  }
  return ctx;
}
