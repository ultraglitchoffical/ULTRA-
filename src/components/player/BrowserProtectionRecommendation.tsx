// Deprecated floating recommendation toast.
// Replaced by the prominent full player-area PlayerProtectionScreen rendered before
// loading external iframes for the 5 eligible unsandboxed secondary providers.

import React from 'react';

interface BrowserProtectionRecommendationProps {
  providerId: string;
  onOpenModal?: () => void;
}

export const BrowserProtectionRecommendation: React.FC<BrowserProtectionRecommendationProps> = () => {
  return null;
};
