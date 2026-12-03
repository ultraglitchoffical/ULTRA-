import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { useUserData } from './UserDataContext';
import {
  BaseThemeMode,
  ResolvedThemeMode,
  AccentTokens,
  APPROVED_ACCENT_PRESETS,
  APPROVED_ACCENT_GRADIENTS,
  DEFAULT_BASE_THEME,
  DEFAULT_ACCENT_PRESET_ID,
  getAccentTokens,
  getAccentGradientTokens,
  generateThemeStylesheet
} from '../lib/themeSystem';
import { SavedThemePreset } from '../types';

export { APPROVED_ACCENT_PRESETS as ACCENT_PRESETS, APPROVED_ACCENT_GRADIENTS as ACCENT_GRADIENTS };

interface ThemeContextType {
  themeSetting: BaseThemeMode;
  resolvedMode: ResolvedThemeMode;
  themeMode: ResolvedThemeMode; // Alias for backwards compatibility
  accentPreset: string;
  customAccentColor: string;
  accentTokens: AccentTokens;
  accentColor: string;
  accentContrast: string;
  accentGradientEnabled: boolean;
  gradientPreset: string;
  savedThemes: SavedThemePreset[];
  tempHeroAmbient: string | null;
  setThemeMode: (mode: BaseThemeMode | 'dark' | 'light') => Promise<void>;
  setAccentPreset: (presetId: string) => Promise<void>;
  setCustomAccentColor: (hex: string) => Promise<void>;
  setGradientPreset: (gradientId: string) => Promise<void>;
  toggleAccentGradient: (enabled: boolean) => Promise<void>;
  saveCurrentThemePreset: (name: string) => Promise<void>;
  deleteSavedThemePreset: (id: string) => Promise<void>;
  applySavedThemePreset: (preset: SavedThemePreset) => Promise<void>;
  resetAppearance: () => Promise<void>;
  setTempHeroAmbient: (color: string | null) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { preferences, updatePreferences } = useUserData();
  const [systemIsDark, setSystemIsDark] = useState(true);
  const [tempHeroAmbient, setTempHeroAmbient] = useState<string | null>(null);

  // Monitor OS dark mode preference
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemIsDark(media.matches);

    const listener = (e: MediaQueryListEvent) => {
      setSystemIsDark(e.matches);
    };

    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  // Theme setting normalization
  const rawTheme = preferences.theme || DEFAULT_BASE_THEME;
  const themeSetting: BaseThemeMode = useMemo(() => {
    if (['white', 'light'].includes(rawTheme)) return 'white';
    if (['black', 'dark'].includes(rawTheme)) return 'black';
    if (['system', 'obsidian', 'midnight', 'graphite', 'cinema', 'pearl', 'carbon', 'monochrome'].includes(rawTheme)) {
      return rawTheme as BaseThemeMode;
    }
    return DEFAULT_BASE_THEME;
  }, [rawTheme]);

  // Resolved theme mode
  const resolvedMode: ResolvedThemeMode = useMemo(() => {
    if (themeSetting === 'system') {
      return systemIsDark ? 'black' : 'white';
    }
    return themeSetting as ResolvedThemeMode;
  }, [themeSetting, systemIsDark]);

  const accentPreset = preferences.accentPreset || DEFAULT_ACCENT_PRESET_ID;
  const customAccentColor = preferences.customAccentColor || '#FFFFFF';
  const accentGradientEnabled = !!preferences.accentGradientEnabled;
  const gradientPreset = preferences.gradientPreset || 'electric-violet';
  const savedThemes: SavedThemePreset[] = preferences.savedThemes || [];

  // Compute active accent tokens
  const accentTokens = useMemo(() => {
    return getAccentTokens(accentPreset, customAccentColor);
  }, [accentPreset, customAccentColor]);

  const accentColor = accentTokens.accent;
  const accentContrast = accentTokens.accentContrast;

  // Sync document root attribute & class for global CSS access
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolvedMode);
    if (resolvedMode === 'white' || resolvedMode === 'pearl') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [resolvedMode]);

  const setThemeMode = async (mode: BaseThemeMode | 'dark' | 'light') => {
    let normalizedMode: BaseThemeMode = 'black';
    if (mode === 'white' || mode === 'light') normalizedMode = 'white';
    else if (mode === 'dark') normalizedMode = 'black';
    else if (['system', 'obsidian', 'midnight', 'graphite', 'cinema', 'pearl', 'carbon', 'monochrome'].includes(mode)) {
      normalizedMode = mode as BaseThemeMode;
    }
    await updatePreferences({ theme: normalizedMode as any });
  };

  const setAccentPreset = async (presetId: string) => {
    await updatePreferences({ accentPreset: presetId });
  };

  const setCustomAccentColor = async (hex: string) => {
    await updatePreferences({ accentPreset: 'custom', customAccentColor: hex });
  };

  const setGradientPreset = async (gradientId: string) => {
    await updatePreferences({ gradientPreset: gradientId, accentGradientEnabled: true });
  };

  const toggleAccentGradient = async (enabled: boolean) => {
    await updatePreferences({ accentGradientEnabled: enabled });
  };

  const saveCurrentThemePreset = async (name: string) => {
    const newPreset: SavedThemePreset = {
      id: `theme_${Date.now()}`,
      name: name.trim() || 'Custom Preset',
      baseMode: themeSetting,
      accentPreset,
      customHex: accentPreset === 'custom' ? customAccentColor : undefined,
      gradientEnabled: accentGradientEnabled,
      gradientPreset,
      createdAt: new Date().toISOString()
    };
    const updated = [...savedThemes, newPreset];
    await updatePreferences({ savedThemes: updated });
  };

  const deleteSavedThemePreset = async (id: string) => {
    const updated = savedThemes.filter((t) => t.id !== id);
    await updatePreferences({ savedThemes: updated });
  };

  const applySavedThemePreset = async (preset: SavedThemePreset) => {
    await updatePreferences({
      theme: preset.baseMode as any,
      accentPreset: preset.accentPreset,
      customAccentColor: preset.customHex || '#FFFFFF',
      accentGradientEnabled: !!preset.gradientEnabled,
      gradientPreset: preset.gradientPreset || 'electric-violet'
    });
  };

  const resetAppearance = async () => {
    await updatePreferences({
      theme: 'black',
      accentPreset: 'white',
      customAccentColor: '#FFFFFF',
      accentGradientEnabled: false,
      gradientPreset: 'electric-violet'
    });
    setTempHeroAmbient(null);
  };

  // Generate dynamic theme stylesheet
  const styleBlock = useMemo(() => {
    return generateThemeStylesheet(
      resolvedMode,
      accentTokens,
      tempHeroAmbient,
      { enabled: accentGradientEnabled, gradientPreset }
    );
  }, [resolvedMode, accentTokens, tempHeroAmbient, accentGradientEnabled, gradientPreset]);

  const value = useMemo(
    () => ({
      themeSetting,
      resolvedMode,
      themeMode: resolvedMode, // Alias
      accentPreset,
      customAccentColor,
      accentTokens,
      accentColor,
      accentContrast,
      accentGradientEnabled,
      gradientPreset,
      savedThemes,
      tempHeroAmbient,
      setThemeMode,
      setAccentPreset,
      setCustomAccentColor,
      setGradientPreset,
      toggleAccentGradient,
      saveCurrentThemePreset,
      deleteSavedThemePreset,
      applySavedThemePreset,
      resetAppearance,
      setTempHeroAmbient
    }),
    [
      themeSetting,
      resolvedMode,
      accentPreset,
      customAccentColor,
      accentTokens,
      accentColor,
      accentContrast,
      accentGradientEnabled,
      gradientPreset,
      savedThemes,
      tempHeroAmbient
    ]
  );

  return (
    <ThemeContext.Provider value={value}>
      <style id="ultra-plus-theme-vars">{styleBlock}</style>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
