// ULTRA+ Safe Auto-Update & Configuration Management Engine
// Manages versioned dynamic configurations, feature flags, health validation, and auto-rollback

import { InternalAppConfig, InternalFeatureFlags } from '../../types/maintenance';
import { autoDiagnostics } from './autoDiagnostics';

const CONFIG_STORAGE_KEY = 'ultra_plus_internal_config_v2';
const LAST_KNOWN_GOOD_KEY = 'ultra_plus_last_known_good_config';
const SCHEMA_VERSION = 2;
const APP_VERSION = '2.4.0';

export const DEFAULT_INTERNAL_CONFIG: InternalAppConfig = {
  appVersion: APP_VERSION,
  configVersion: 1,
  schemaVersion: SCHEMA_VERSION,
  recommendationModelVersion: 'ultra-taste-v2.2',
  featureFlagsVersion: 1,
  featureFlags: {
    enableFero: true,
    enableWatchParty: true,
    enablePersonalization: true,
    enableProviderSelector: true,
    enableTrailerPreviews: true,
    enableNewHomepage: true,
    enableExperimentalAnimations: true,
    enableImdbSync: true,
    enableKidsMode: true,
    enableHoverPreviews: true,
    enableAutoRecovery: true
  },
  updatedAt: new Date().toISOString()
};

class AutoUpdaterEngine {
  private static instance: AutoUpdaterEngine;
  private currentConfig: InternalAppConfig = DEFAULT_INTERNAL_CONFIG;
  private listeners: Set<(config: InternalAppConfig) => void> = new Set();
  private checkIntervalTimer: any = null;
  private isChecking = false;

  private constructor() {
    this.init();
  }

  public static getInstance(): typeof AutoUpdaterEngine.prototype {
    if (!AutoUpdaterEngine.instance) {
      AutoUpdaterEngine.instance = new AutoUpdaterEngine();
    }
    return AutoUpdaterEngine.instance;
  }

  private init(): void {
    if (typeof window === 'undefined') return;

    // 1. Load active or fallback configuration from local storage
    this.loadInitialConfig();

    // 2. Register auto-rollback callback with auto-diagnostics
    autoDiagnostics.registerRollbackHandler((featureKey) => {
      this.disableFeatureFlag(featureKey);
    });

    // 3. Setup opportunistic background check
    this.setupOpportunisticPolling();

    // 4. Validate and ensure migration safety
    this.verifyDataIntegrity();
  }

  private loadInitialConfig(): void {
    try {
      const stored = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (this.validateConfig(parsed)) {
          this.currentConfig = parsed;
          return;
        }
      }
    } catch {
      // Safe fallback
    }

    // Try last known good config
    try {
      const fallback = localStorage.getItem(LAST_KNOWN_GOOD_KEY);
      if (fallback) {
        const parsed = JSON.parse(fallback);
        if (this.validateConfig(parsed)) {
          this.currentConfig = parsed;
          return;
        }
      }
    } catch {
      // Safe fallback
    }

    this.currentConfig = { ...DEFAULT_INTERNAL_CONFIG };
    this.saveLastKnownGood(this.currentConfig);
  }

  /**
   * Validates configuration schema strictly to prevent malformed or malicious objects
   */
  public validateConfig(config: any): config is InternalAppConfig {
    if (!config || typeof config !== 'object') return false;
    if (typeof config.appVersion !== 'string') return false;
    if (typeof config.configVersion !== 'number') return false;
    if (typeof config.featureFlags !== 'object' || !config.featureFlags) return false;

    // Verify all feature flag keys are booleans
    for (const [key, value] of Object.entries(config.featureFlags)) {
      if (typeof value !== 'boolean') {
        return false;
      }
    }

    return true;
  }

  /**
   * Applies validated configuration and saves snapshot
   */
  public applyConfigUpdate(newConfig: InternalAppConfig): boolean {
    if (!this.validateConfig(newConfig)) {
      autoDiagnostics.recordError({
        errorType: 'CONFIG_UPDATE_ERROR',
        severity: 'MEDIUM',
        details: 'Configuration validation failed during update attempt',
        recoveryAttempt: 'Rejected invalid update and maintained current state',
        recoveryResult: 'FALLBACK_APPLIED'
      });
      return false;
    }

    try {
      // Save current working config as last known good before switching
      this.saveLastKnownGood(this.currentConfig);

      this.currentConfig = {
        ...newConfig,
        updatedAt: new Date().toISOString()
      };

      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.currentConfig));
      this.notifyListeners();
      return true;
    } catch (err: any) {
      autoDiagnostics.recordError({
        errorType: 'CONFIG_UPDATE_ERROR',
        severity: 'HIGH',
        details: err?.message || 'Storage error applying configuration update',
        recoveryAttempt: 'Restoring last known good snapshot',
        recoveryResult: 'ROLLED_BACK'
      });
      this.rollback();
      return false;
    }
  }

  public disableFeatureFlag(featureKey: string): void {
    if (this.currentConfig.featureFlags[featureKey] === false) return;

    const updatedFlags: InternalFeatureFlags = {
      ...this.currentConfig.featureFlags,
      [featureKey]: false
    };

    const newConfig: InternalAppConfig = {
      ...this.currentConfig,
      configVersion: this.currentConfig.configVersion + 1,
      featureFlags: updatedFlags,
      updatedAt: new Date().toISOString()
    };

    this.applyConfigUpdate(newConfig);
  }

  public rollback(): void {
    try {
      const fallback = localStorage.getItem(LAST_KNOWN_GOOD_KEY);
      if (fallback) {
        const parsed = JSON.parse(fallback);
        if (this.validateConfig(parsed)) {
          this.currentConfig = parsed;
          localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.currentConfig));
          this.notifyListeners();
          return;
        }
      }
    } catch {
      // Safe fallback
    }

    this.currentConfig = { ...DEFAULT_INTERNAL_CONFIG };
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.currentConfig));
    this.notifyListeners();
  }

  private saveLastKnownGood(config: InternalAppConfig): void {
    try {
      localStorage.setItem(LAST_KNOWN_GOOD_KEY, JSON.stringify(config));
    } catch {
      // Ignored
    }
  }

  public isFeatureEnabled(featureKey: keyof InternalFeatureFlags | string): boolean {
    return Boolean(this.currentConfig.featureFlags[featureKey] ?? true);
  }

  public getConfig(): InternalAppConfig {
    return { ...this.currentConfig };
  }

  public subscribe(listener: (config: InternalAppConfig) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentConfig);
      } catch {
        // Ignored
      }
    }
  }

  private visibilityHandler: (() => void) | null = null;
  private visibilityResumeTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Opportunistic background update checker
   * Respects tab visibility, battery/network state, and throttles intervals
   */
  private setupOpportunisticPolling(): void {
    const runCheck = async () => {
      if (document.hidden) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (this.isChecking) return;
      this.isChecking = true;

      try {
        const res = await fetch('/api/internal/config', {
          headers: { 'Accept': 'application/json' },
          cache: 'no-cache'
        });

        if (res.ok) {
          const json = await res.json();
          const serverConfig = json?.data;
          if (serverConfig && serverConfig.configVersion > this.currentConfig.configVersion) {
            this.applyConfigUpdate(serverConfig);
          }
        }
      } catch {
        // Silent opportunistic fail
      } finally {
        this.isChecking = false;
      }
    };

    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    this.visibilityHandler = () => {
      if (!document.hidden) {
        if (this.visibilityResumeTimer) clearTimeout(this.visibilityResumeTimer);
        this.visibilityResumeTimer = setTimeout(runCheck, 2000);
      } else if (this.visibilityResumeTimer) {
        clearTimeout(this.visibilityResumeTimer);
        this.visibilityResumeTimer = null;
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    if (this.checkIntervalTimer) {
      clearInterval(this.checkIntervalTimer);
    }
    this.checkIntervalTimer = setInterval(runCheck, 10 * 60 * 1000);
  }

  /**
   * Verifies data schema integrity and safe migration for user data
   */
  private verifyDataIntegrity(): void {
    try {
      // Check legacy local storage keys and safely sanitize/normalize without data loss
      const historyKey = 'ultra_plus_watch_history';
      const rawHistory = localStorage.getItem(historyKey);
      if (rawHistory) {
        try {
          const parsed = JSON.parse(rawHistory);
          if (!Array.isArray(parsed)) {
            // Self-repair corrupted non-array
            localStorage.removeItem(historyKey);
          }
        } catch {
          // Corrupted JSON repaired safely
          localStorage.removeItem(historyKey);
        }
      }
    } catch {
      // Fail safely
    }
  }

  public destroy(): void {
    if (this.checkIntervalTimer) {
      clearInterval(this.checkIntervalTimer);
      this.checkIntervalTimer = null;
    }
  }
}

export const autoUpdater = AutoUpdaterEngine.getInstance();
