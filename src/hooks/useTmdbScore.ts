import { useState, useEffect } from 'react';
import { tmdbScoreManager, ScoreData } from '../services/tmdbScoreManager';

export function useTmdbScore(
  tmdbId?: number,
  type?: 'movie' | 'tv' | string,
  initialRating?: number,
  initialVoteCount?: number
): ScoreData {
  const mediaType: 'movie' | 'tv' = type === 'tv' ? 'tv' : 'movie';
  const validId = tmdbId && tmdbId > 0 ? tmdbId : 0;

  const [scoreData, setScoreData] = useState<ScoreData>(() => {
    if (!validId) {
      return {
        tmdbId: 0,
        type: mediaType,
        rating: initialRating && !isNaN(initialRating) ? Number(initialRating.toFixed(1)) : 0,
        voteCount: initialVoteCount || 0,
        lastUpdated: Date.now()
      };
    }
    return tmdbScoreManager.getScore(validId, mediaType, initialRating, initialVoteCount);
  });

  useEffect(() => {
    if (!validId) return;

    // Get live score or trigger SWR revalidation
    const current = tmdbScoreManager.getScore(validId, mediaType, initialRating, initialVoteCount);
    setScoreData(current);

    // Subscribe to background updates
    const unsubscribe = tmdbScoreManager.subscribe(validId, mediaType, (updated) => {
      setScoreData(updated);
    });

    return () => unsubscribe();
  }, [validId, mediaType, initialRating, initialVoteCount]);

  return scoreData;
}
