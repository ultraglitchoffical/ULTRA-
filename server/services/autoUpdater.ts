// ULTRA+ Server Auto-Updater & Versioned Configuration Service

export interface ServerInternalConfig {
  appVersion: string;
  configVersion: number;
  schemaVersion: number;
  recommendationModelVersion: string;
  featureFlagsVersion: number;
  featureFlags: Record<string, boolean>;
  updatedAt: string;
}

export const CURRENT_SERVER_CONFIG: ServerInternalConfig = {
  appVersion: '2.4.0',
  configVersion: 1,
  schemaVersion: 2,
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

class ServerAutoUpdater {
  private static instance: ServerAutoUpdater;
  private config: ServerInternalConfig = { ...CURRENT_SERVER_CONFIG };

  private constructor() {}

  public static getInstance(): ServerAutoUpdater {
    if (!ServerAutoUpdater.instance) {
      ServerAutoUpdater.instance = new ServerAutoUpdater();
    }
    return ServerAutoUpdater.instance;
  }

  public getConfig(): ServerInternalConfig {
    return { ...this.config };
  }

  public updateConfig(newConfig: Partial<ServerInternalConfig>): ServerInternalConfig {
    if (newConfig.featureFlags) {
      this.config.featureFlags = {
        ...this.config.featureFlags,
        ...newConfig.featureFlags
      };
    }
    if (typeof newConfig.configVersion === 'number') {
      this.config.configVersion = newConfig.configVersion;
    } else {
      this.config.configVersion += 1;
    }
    this.config.updatedAt = new Date().toISOString();
    return { ...this.config };
  }
}

export const serverAutoUpdater = ServerAutoUpdater.getInstance();
