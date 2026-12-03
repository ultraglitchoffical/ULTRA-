// ULTRA+ Google Translation & Internationalization Service
// Integrates Google Website Translator with 175+ languages, cookie sync, and reactive events

import { SUPPORTED_LANGUAGES, SupportedLanguage, getLanguageByCode } from '../data/languagesData';

const LANGUAGE_STORAGE_KEY = 'ultra_selected_language';
const GOOGLE_TRANSLATE_SCRIPT_ID = 'google-translate-script';

declare global {
  interface Window {
    google?: any;
    googleTranslateElementInit?: () => void;
  }
}

class LanguageService {
  private currentLanguageCode: string = 'en';
  private listeners: Set<(lang: SupportedLanguage) => void> = new Set();
  private isScriptLoaded: boolean = false;

  constructor() {
    this.initFromStorage();
  }

  private initFromStorage() {
    if (typeof window === 'undefined') return;

    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved && getLanguageByCode(saved)) {
        this.currentLanguageCode = saved;
      } else {
        // Check googtrans cookie if set
        const match = document.cookie.match(/googtrans=\/en\/([a-zA-Z\-]+)/);
        if (match && match[1] && getLanguageByCode(match[1])) {
          this.currentLanguageCode = match[1];
        }
      }
    } catch {
      this.currentLanguageCode = 'en';
    }
  }

  /**
   * Initializes Google Translate script on the client side
   */
  public initGoogleTranslate(): void {
    if (typeof window === 'undefined') return;

    // Set global initialization callback
    window.googleTranslateElementInit = () => {
      if (window.google?.translate?.TranslateElement) {
        new window.google.translate.TranslateElement(
          {
            pageLanguage: 'en',
            autoDisplay: false,
            layout: window.google.translate.TranslateElement.InlineLayout?.SIMPLE || 0
          },
          'google_translate_element'
        );
      }
    };

    // Check if script is already present
    if (!document.getElementById(GOOGLE_TRANSLATE_SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = GOOGLE_TRANSLATE_SCRIPT_ID;
      script.type = 'text/javascript';
      script.async = true;
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.onload = () => {
        this.isScriptLoaded = true;
        // If user already had a non-English language selected, apply it
        if (this.currentLanguageCode !== 'en') {
          setTimeout(() => this.applyGoogleLanguage(this.currentLanguageCode), 800);
        }
      };
      document.head.appendChild(script);
    }
  }

  /**
   * Get currently active language
   */
  public getCurrentLanguage(): SupportedLanguage {
    return getLanguageByCode(this.currentLanguageCode) || SUPPORTED_LANGUAGES[0];
  }

  /**
   * Switch the entire application language via Google Translate
   */
  public setLanguage(code: string): boolean {
    const lang = getLanguageByCode(code);
    if (!lang) return false;

    this.currentLanguageCode = lang.code;

    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang.code);
    } catch {
      // Storage unavailable
    }

    // Set Google Translate Cookie (googtrans=/en/{code})
    this.setGoogleTranslateCookie(lang.code);

    // Apply translation through DOM combo if available
    this.applyGoogleLanguage(lang.code);

    // Notify in-app listeners
    this.notifyListeners(lang);

    // Dispatch global custom event
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('ultra-language-changed', {
          detail: { language: lang }
        })
      );
    }

    return true;
  }

  /**
   * Reset language to original English
   */
  public resetToEnglish(): void {
    this.setLanguage('en');
    this.clearGoogleTranslateCookie();
  }

  /**
   * Set googtrans cookie across domains and paths
   */
  private setGoogleTranslateCookie(langCode: string): void {
    if (typeof document === 'undefined') return;

    const cookieValue = langCode === 'en' ? '' : `/en/${langCode}`;
    const expires = langCode === 'en' ? 'Thu, 01 Jan 1970 00:00:00 GMT' : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();

    const domain = window.location.hostname;
    // Set for current host and root path
    document.cookie = `googtrans=${cookieValue}; expires=${expires}; path=/;`;
    if (domain.includes('.')) {
      document.cookie = `googtrans=${cookieValue}; expires=${expires}; path=/; domain=.${domain};`;
    }
  }

  /**
   * Clear googtrans cookie
   */
  private clearGoogleTranslateCookie(): void {
    if (typeof document === 'undefined') return;
    const past = 'Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = `googtrans=; expires=${past}; path=/;`;
    const domain = window.location.hostname;
    if (domain.includes('.')) {
      document.cookie = `googtrans=; expires=${past}; path=/; domain=.${domain};`;
    }
  }

  /**
   * Triggers the hidden Google Translate combo selector
   */
  private applyGoogleLanguage(langCode: string): void {
    if (typeof document === 'undefined') return;

    try {
      const select = document.querySelector('.goog-te-combo') as HTMLSelectElement | null;
      if (select) {
        select.value = langCode;
        select.dispatchEvent(new Event('change'));
      }
    } catch (err) {
      console.warn('[LanguageService] Could not trigger Google Translate element combo:', err);
    }
  }

  /**
   * Subscribe to language change events
   */
  public subscribe(callback: (lang: SupportedLanguage) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  private notifyListeners(lang: SupportedLanguage) {
    this.listeners.forEach(cb => {
      try {
        cb(lang);
      } catch (err) {
        console.error('[LanguageService] Error in listener callback:', err);
      }
    });
  }
}

export const languageService = new LanguageService();
