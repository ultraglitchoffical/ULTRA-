// Standalone Community Theme Context — localStorage + prefers-color-scheme
// Zero dependency on host streaming user data or theme presets.

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

type CommunityThemeMode = 'black' | 'white';

interface CommunityThemeContextValue {
  themeMode: CommunityThemeMode;
  resolvedMode: CommunityThemeMode;
  setThemeMode: (mode: 'black' | 'white' | 'dark' | 'light') => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'community_theme_mode';
const CommunityThemeContext = createContext<CommunityThemeContextValue | undefined>(undefined);

function getInitialTheme(): CommunityThemeMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'white' || saved === 'black') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'white';
  }
  return 'black';
}

export const CommunityThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setMode] = useState<CommunityThemeMode>(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeMode);
    if (themeMode === 'white') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  const value = useMemo<CommunityThemeContextValue>(() => ({
    themeMode,
    resolvedMode: themeMode,
    setThemeMode: (mode) => setMode(mode === 'white' || mode === 'light' ? 'white' : 'black'),
    toggleTheme: () => setMode((prev) => (prev === 'white' ? 'black' : 'white'))
  }), [themeMode]);

  return (
    <CommunityThemeContext.Provider value={value}>
      {children}
    </CommunityThemeContext.Provider>
  );
};

export function useTheme(): CommunityThemeContextValue {
  const ctx = useContext(CommunityThemeContext);
  if (!ctx) throw new Error('useTheme must be used within CommunityThemeProvider.');
  return ctx;
}
