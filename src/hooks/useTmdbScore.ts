import { useState, useEffect } from 'react';
import { tmdbScoreManager, ScoreData } from '../services/tmdbScoreManager';

function isSameScore(a: ScoreData, b: ScoreData): boolean {
  return (
    a.tmdbId === b.tmdbId &&
    a.type === b.type &&
    a.rating === b.rating &&
    a.voteCount === b.voteCount &&
    a.imdbRating === b.imdbRating
  );
}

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

    const current = tmdbScoreManager.getScore(validId, mediaType, initialRating, initialVoteCount);
    setScoreData((prev) => (isSameScore(prev, current) ? prev : current));

    const unsubscribe = tmdbScoreManager.subscribe(validId, mediaType, (updated) => {
      setScoreData((prev) => (isSameScore(prev, updated) ? prev : updated));
    });

    return () => unsubscribe();
  }, [validId, mediaType, initialRating, initialVoteCount]);

  return scoreData;
}
