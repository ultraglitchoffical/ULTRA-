// ULTRA+ Smart TV Detection, Platform Adapters & Universal Spatial Navigation Engine
// Supports Samsung Tizen, LG webOS, Google TV, Android TV, Amazon Fire TV (Silk), and Hisense VIDAA

export type SmartTvPlatform =
  | 'tizen'
  | 'webos'
  | 'android_tv'
  | 'google_tv'
  | 'fire_tv'
  | 'vidaa'
  | 'philips'
  | 'panasonic'
  | 'generic_tv'
  | 'desktop_mobile';

export type TvModePreference = 'auto' | 'always' | 'disabled';

const STORAGE_KEY_TV_MODE = 'ultra_tv_mode_preference';

class SmartTvService {
  private platform: SmartTvPlatform = 'desktop_mobile';
  private preference: TvModePreference = 'auto';
  private tvModeActive: boolean = false;
  private listeners: Set<(active: boolean, platform: SmartTvPlatform) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(STORAGE_KEY_TV_MODE);
        if (stored === 'auto' || stored === 'always' || stored === 'disabled') {
          this.preference = stored;
        }
      } catch {}
      this.detectPlatform();
      this.evaluateTvMode();
    }
  }

  public detectPlatform(): SmartTvPlatform {
    if (typeof navigator === 'undefined') return 'desktop_mobile';
    const ua = navigator.userAgent || '';
    const lowerUa = ua.toLowerCase();

    if (/tizen/i.test(lowerUa)) {
      this.platform = 'tizen';
    } else if (/webos|netcast/i.test(lowerUa)) {
      this.platform = 'webos';
    } else if (/googletv/i.test(lowerUa)) {
      this.platform = 'google_tv';
    } else if (/android.*tv|aftb|amazon-tv|silk.*tv|leanback/i.test(lowerUa)) {
      if (/aftb|amazon-tv|silk/i.test(lowerUa)) {
        this.platform = 'fire_tv';
      } else {
        this.platform = 'android_tv';
      }
    } else if (/vidaa|hisense/i.test(lowerUa)) {
      this.platform = 'vidaa';
    } else if (/philips/i.test(lowerUa)) {
      this.platform = 'philips';
    } else if (/panasonic/i.test(lowerUa)) {
      this.platform = 'panasonic';
    } else if (
      /smart-tv|smarttv|hbbtv|appletv|roku|googletv/i.test(lowerUa) ||
      (window.innerWidth >= 1920 && /netcast|smarttv|tv safari/i.test(lowerUa))
    ) {
      this.platform = 'generic_tv';
    } else {
      this.platform = 'desktop_mobile';
    }

    return this.platform;
  }

  public getPlatform(): SmartTvPlatform {
    return this.platform;
  }

  public getPreference(): TvModePreference {
    return this.preference;
  }

  public setPreference(pref: TvModePreference): void {
    this.preference = pref;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_TV_MODE, pref);
      } catch {}
    }
    this.evaluateTvMode();
  }

  public isTvModeActive(): boolean {
    return this.tvModeActive;
  }

  private evaluateTvMode(): void {
    const isTvPlatform = this.platform !== 'desktop_mobile';
    let nextActive = false;

    if (this.preference === 'always') {
      nextActive = true;
    } else if (this.preference === 'disabled') {
      nextActive = false;
    } else {
      // Auto
      nextActive = isTvPlatform;
    }

    if (this.tvModeActive !== nextActive) {
      this.tvModeActive = nextActive;
      this.notifyListeners();
      if (typeof document !== 'undefined') {
        if (nextActive) {
          document.documentElement.classList.add('tv-mode-active');
        } else {
          document.documentElement.classList.remove('tv-mode-active');
        }
      }
    }
  }

  public subscribe(callback: (active: boolean, platform: SmartTvPlatform) => void): () => void {
    this.listeners.add(callback);
    callback(this.tvModeActive, this.platform);
    return () => {
      this.listeners.delete(callback);
    };
  }

  private notifyListeners(): void {
    for (const l of this.listeners) {
      try {
        l(this.tvModeActive, this.platform);
      } catch {}
    }
  }
}

export const smartTvService = new SmartTvService();
