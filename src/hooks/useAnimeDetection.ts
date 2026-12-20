import { useEffect, useMemo, useState } from 'react';
import type { AnimeDetectionResult, ContentItem } from '../types/index';
import {
  animeDetectionService,
  type AnimeDetectionInput
} from '../services/anime/animeDetectionService';

export function useAnimeDetection(
  input: AnimeDetectionInput | ContentItem | null | undefined
): AnimeDetectionResult | null {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    return animeDetectionService.subscribe(() => {
      setRevision((prev) => prev + 1);
    });
  }, []);

  return useMemo(() => {
    if (!input) return null;
    // revision triggers recompute after manual overrides or cache invalidations
    void revision;
    return animeDetectionService.detectFromItem(input);
  }, [input, revision]);
}

export function useAnimeOverrideTick(): number {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    return animeDetectionService.subscribe(() => {
      setRevision((prev) => prev + 1);
    });
  }, []);

  return revision;
}
