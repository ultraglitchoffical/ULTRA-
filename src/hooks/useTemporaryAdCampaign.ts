// ULTRA+ Temporary Advertising Campaign Hook
// Fetches live server schedule status (no-store) with fail-closed fallback,
// polls periodically and on tab focus/visibility so emergency compliance shutdowns
// propagate reliably to active sessions without requiring a manual refresh.
// Zero tracking scripts, zero cookies, zero PII collected.

import { useEffect, useState, useCallback } from 'react';
import {
  DEFAULT_ENABLED_AD_UNITS,
  TemporaryAdEvaluation,
  TemporaryAdRuntimeConfig,
  evaluateTemporaryAdCampaign
} from '../config/temporaryAdCampaign';
import { useAuth } from '../context/AuthContext';

const ADMIN_PREVIEW_STORAGE_KEY = 'ultra_temp_ad_admin_preview';
const PREVIEW_SYNC_EVENT = 'ultra:temp-ad-preview-change';

export function getAdminAdPreviewPreference(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.localStorage.getItem(ADMIN_PREVIEW_STORAGE_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

export function setAdminAdPreviewPreference(enabled: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (enabled) {
      window.localStorage.setItem(ADMIN_PREVIEW_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(PREVIEW_SYNC_EVENT, { detail: { enabled } }));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function runtimeFromEvaluation(ev: TemporaryAdEvaluation): TemporaryAdRuntimeConfig {
  return {
    enabled: ev.enabledByAdmin,
    enabledUnits: ev.enabledUnits || { ...DEFAULT_ENABLED_AD_UNITS },
    allowLiveDuringInternalTest: Boolean(ev.allowLiveDuringInternalTest),
    providerConfigured: ev.providerConfigured,
    providerName: ev.providerName,
    complianceSuspended: ev.complianceSuspended,
    complianceSuspensionReason: ev.complianceSuspensionReason,
    complianceSuspendedAt: ev.complianceSuspendedAt,
    complianceSuspendedBy: ev.complianceSuspendedBy,
    lastComplianceResolution: ev.lastComplianceResolution
  };
}

// Lightweight module-level dedupe so multiple checks share one status request
let cachedStatus: TemporaryAdEvaluation | null = null;
let cachedAtMs = 0;
let inFlightPromise: Promise<TemporaryAdEvaluation> | null = null;
const CACHE_TTL_MS = 30_000;
const POLL_INTERVAL_MS = 30_000;

async function fetchCampaignStatus(force = false): Promise<TemporaryAdEvaluation> {
  const now = Date.now();
  if (!force && cachedStatus && now - cachedAtMs < CACHE_TTL_MS) {
    // Always re-evaluate date locally so stale cache can never keep an ended/holiday/suspended campaign alive
    return evaluateTemporaryAdCampaign(now, runtimeFromEvaluation(cachedStatus));
  }

  if (!force && inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = fetch('/api/ads/campaign-status', {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const data = json?.data as TemporaryAdEvaluation | undefined;
      if (data && typeof data.phase === 'string' && typeof data.isEnded === 'boolean') {
        cachedStatus = data;
        cachedAtMs = Date.now();
        return data;
      }
      throw new Error('Malformed campaign status');
    })
    .catch(() => {
      // Fail-closed: never serve live ads when status fetch fails; preserve compliance hold state
      return evaluateTemporaryAdCampaign(Date.now(), {
        enabled: false,
        enabledUnits: cachedStatus?.enabledUnits || { ...DEFAULT_ENABLED_AD_UNITS },
        providerConfigured: false,
        providerName: null,
        complianceSuspended: cachedStatus ? cachedStatus.complianceSuspended : true,
        complianceSuspensionReason:
          cachedStatus?.complianceSuspensionReason ||
          'Unable to verify campaign status; ads paused safely.',
        complianceSuspendedAt: cachedStatus?.complianceSuspendedAt || null,
        complianceSuspendedBy: cachedStatus?.complianceSuspendedBy || null,
        lastComplianceResolution: cachedStatus?.lastComplianceResolution || null
      });
    })
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

export function invalidateTemporaryAdCampaignCache(): void {
  cachedStatus = null;
  cachedAtMs = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PREVIEW_SYNC_EVENT, { detail: { refresh: true } }));
  }
}

export function openTemporaryAdAnnouncement(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ultra:open-temp-ad-announcement'));
  }
}

export function useTemporaryAdCampaign() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [adminPreviewEnabled, setAdminPreviewEnabledState] = useState<boolean>(() =>
    getAdminAdPreviewPreference()
  );

  const [baseEvaluation, setBaseEvaluation] = useState<TemporaryAdEvaluation>(() =>
    cachedStatus ||
    evaluateTemporaryAdCampaign(Date.now(), {
      enabled: false,
      enabledUnits: { ...DEFAULT_ENABLED_AD_UNITS },
      providerConfigured: false,
      providerName: null,
      complianceSuspended: true
    })
  );

  const refresh = useCallback(async (force = false) => {
    const next = await fetchCampaignStatus(force);
    setBaseEvaluation(next);
    if ((next.isEnded || next.complianceSuspended) && getAdminAdPreviewPreference()) {
      setAdminAdPreviewPreference(false);
      setAdminPreviewEnabledState(false);
    }
  }, []);

  useEffect(() => {
    void refresh(false);

    // Poll every 30s so active sessions receive emergency compliance shutdowns promptly
    // and pause/end automatically at UTC midnight.
    const interval = window.setInterval(() => {
      setBaseEvaluation((prev) =>
        evaluateTemporaryAdCampaign(Date.now(), runtimeFromEvaluation(prev))
      );
      if (!document.hidden) {
        void refresh(true);
      }
    }, POLL_INTERVAL_MS);

    const handleSync = (evt: Event) => {
      const detail = (evt as CustomEvent)?.detail;
      setAdminPreviewEnabledState(getAdminAdPreviewPreference());
      if (detail?.refresh) {
        void refresh(true);
      }
    };

    const handleVisibilityOrFocus = () => {
      if (!document.hidden) {
        void refresh(true);
      }
    };

    window.addEventListener(PREVIEW_SYNC_EVENT, handleSync);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener(PREVIEW_SYNC_EVENT, handleSync);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [refresh]);

  const effectiveEvaluation = evaluateTemporaryAdCampaign(
    Date.now(),
    runtimeFromEvaluation(baseEvaluation),
    {
      isAdmin,
      adminPreviewEnabled:
        isAdmin &&
        adminPreviewEnabled &&
        !baseEvaluation.complianceSuspended &&
        !baseEvaluation.isEnded
    }
  );

  const setAdminPreviewEnabled = useCallback(
    (enabled: boolean) => {
      if (!isAdmin) return;
      if (enabled && (baseEvaluation.complianceSuspended || baseEvaluation.isEnded)) {
        setAdminAdPreviewPreference(false);
        setAdminPreviewEnabledState(false);
        return;
      }
      setAdminAdPreviewPreference(enabled);
      setAdminPreviewEnabledState(enabled);
    },
    [isAdmin, baseEvaluation.complianceSuspended, baseEvaluation.isEnded]
  );

  return {
    evaluation: effectiveEvaluation,
    isAdmin,
    adminPreviewEnabled:
      isAdmin &&
      adminPreviewEnabled &&
      !effectiveEvaluation.complianceSuspended &&
      !effectiveEvaluation.isEnded,
    setAdminPreviewEnabled,
    refresh
  };
}
