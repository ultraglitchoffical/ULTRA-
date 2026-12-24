// ULTRA+ TV Idle Mode & Discovery Screensaver Route
// Reuses the unified AFK Mode overlay so /screensaver and /idle share the exact same
// Movie & TV Carousel, Originals, Clocks, Community, Personal Backdrops, and Shuffle engine.

import React from 'react';
import { AfkOverlay } from '../components/afk/AfkOverlay';

export const ScreensaverPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  return (
    <AfkOverlay
      forceActive
      onForceExit={() => onNavigate('/')}
      onNavigate={onNavigate}
    />
  );
};
