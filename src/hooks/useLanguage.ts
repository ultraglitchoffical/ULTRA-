// ULTRA+ React Hook for Language & Translation
import { useState, useEffect } from 'react';
import { languageService } from '../services/languageService';
import { SupportedLanguage } from '../data/languagesData';

export function useLanguage() {
  const [currentLanguage, setCurrentLanguage] = useState<SupportedLanguage>(() =>
    languageService.getCurrentLanguage()
  );

  useEffect(() => {
    // Ensure Google Translate is initialized
    languageService.initGoogleTranslate();

    const unsubscribe = languageService.subscribe((newLang) => {
      setCurrentLanguage(newLang);
    });

    return unsubscribe;
  }, []);

  const changeLanguage = (code: string) => {
    return languageService.setLanguage(code);
  };

  const resetLanguage = () => {
    languageService.resetToEnglish();
  };

  return {
    currentLanguage,
    changeLanguage,
    resetLanguage
  };
}
