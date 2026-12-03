import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { ClassificationResult } from '../types/classification';
import {
  getCachedClassification,
  setCachedClassification
} from '../services/classification/contentPolicyEnforcer';
import { normalizeClassification } from '../services/classification/classificationEngine';
import { MAPPING_VERSION, normalizeRegionCode } from '../services/classification/regionMappings';

const pendingClassFetches = new Map<string, Promise<ClassificationResult>>();

export function useClassification(
  type: 'movie' | 'tv' | undefined,
  id: number | undefined,
  region = 'US',
  initialClassification?: ClassificationResult | null,
  initialCertification?: string | null,
  options?: { isEpisodeView?: boolean; skipFetch?: boolean }
): {
  classification: ClassificationResult | null;
  certification: string | null;
  isLoading: boolean;
} {
  const normalizedRegion = normalizeRegionCode(region);
  const isEpisodeView = Boolean(options?.isEpisodeView && type === 'tv');

  const resolveInitial = (): ClassificationResult | null => {
    if (
      initialClassification &&
      initialClassification.mappingVersion === MAPPING_VERSION &&
      normalizeRegionCode(initialClassification.requestedRegion) === normalizedRegion
    ) {
      return {
        ...initialClassification,
        isSeriesLevelForEpisode: Boolean(isEpisodeView || initialClassification.isSeriesLevelForEpisode)
      };
    }
    if (!id || !type) {
      if (initialCertification && initialCertification.trim()) {
        return normalizeClassification({
          mediaType: type || 'movie',
          requestedRegion: normalizedRegion,
          officialCode: initialCertification,
          officialRegion: 'US',
          isSeriesLevelForEpisode: isEpisodeView
        });
      }
      return null;
    }

    const cached = getCachedClassification(type, id, normalizedRegion);
    if (cached) {
      return isEpisodeView ? { ...cached, isSeriesLevelForEpisode: true } : cached;
    }
    return null;
  };

  const [classification, setClassification] = useState<ClassificationResult | null>(resolveInitial);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(id && type && !resolveInitial() && !options?.skipFetch));

  useEffect(() => {
    const syncInitial = resolveInitial();
    if (syncInitial) {
      setCachedClassification(syncInitial);
      setClassification(syncInitial);
      setIsLoading(false);
      return;
    }

    if (!id || !type || options?.skipFetch) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    const cacheKey = `${type}:${id}:${normalizedRegion}:${isEpisodeView ? 'ep' : 'base'}`;
    let fetchPromise = pendingClassFetches.get(cacheKey);

    if (!fetchPromise) {
      fetchPromise = api
        .getClassification(type, id, normalizedRegion, { isEpisodeView })
        .then((res) => {
          setCachedClassification(res);
          return res;
        })
        .catch(() =>
          normalizeClassification({
            tmdbId: id,
            mediaType: type,
            requestedRegion: normalizedRegion,
            stateOverride: 'failed',
            isSeriesLevelForEpisode: isEpisodeView
          })
        )
        .finally(() => {
          pendingClassFetches.delete(cacheKey);
        });
      pendingClassFetches.set(cacheKey, fetchPromise);
    }

    fetchPromise.then((res) => {
      if (isMounted) {
        setClassification(isEpisodeView ? { ...res, isSeriesLevelForEpisode: true } : res);
        setIsLoading(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [type, id, normalizedRegion, isEpisodeView, initialClassification, initialCertification, options?.skipFetch]);

  return {
    classification,
    certification: classification?.officialCode || (initialCertification ? initialCertification.trim().toUpperCase() : null),
    isLoading
  };
}

export function useCertification(
  type: 'movie' | 'tv' | undefined,
  id: number | undefined,
  initialCertification?: string | null,
  region = 'US'
): string | null {
  const { certification } = useClassification(type, id, region, undefined, initialCertification);
  return certification;
}
