import { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { ClassificationResult } from '../types/classification';
import {
  getCachedClassification,
  setCachedClassification
} from '../services/classification/contentPolicyEnforcer';
import { normalizeClassification } from '../services/classification/classificationEngine';
import { MAPPING_VERSION, normalizeRegionCode } from '../services/classification/regionMappings';

const pendingClassFetches = new Map<string, Promise<ClassificationResult>>();

function isSameClassification(a: ClassificationResult | null, b: ClassificationResult | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.tmdbId === b.tmdbId &&
    a.mediaType === b.mediaType &&
    a.officialCode === b.officialCode &&
    a.officialRegion === b.officialRegion &&
    a.requestedRegion === b.requestedRegion &&
    a.ultraBand === b.ultraBand &&
    a.state === b.state &&
    a.isFallbackRegion === b.isFallbackRegion &&
    Boolean(a.isSeriesLevelForEpisode) === Boolean(b.isSeriesLevelForEpisode)
  );
}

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
  const skipFetch = Boolean(options?.skipFetch);

  const initialClassRef = useRef(initialClassification);
  initialClassRef.current = initialClassification;

  const initCode = initialClassification?.officialCode || '';
  const initState = initialClassification?.state || '';
  const initRegion = initialClassification?.requestedRegion || '';
  const initVersion = initialClassification?.mappingVersion ?? '';

  const resolveInitial = (): ClassificationResult | null => {
    const initCls = initialClassRef.current;
    if (
      initCls &&
      initCls.mappingVersion === MAPPING_VERSION &&
      normalizeRegionCode(initCls.requestedRegion) === normalizedRegion
    ) {
      return isEpisodeView && !initCls.isSeriesLevelForEpisode
        ? { ...initCls, isSeriesLevelForEpisode: true }
        : initCls;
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
      return isEpisodeView && !cached.isSeriesLevelForEpisode
        ? { ...cached, isSeriesLevelForEpisode: true }
        : cached;
    }
    return null;
  };

  const [classification, setClassification] = useState<ClassificationResult | null>(resolveInitial);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(id && type && !resolveInitial() && !skipFetch));

  useEffect(() => {
    const syncInitial = resolveInitial();
    if (syncInitial) {
      setCachedClassification(syncInitial);
      setClassification((prev) => (isSameClassification(prev, syncInitial) ? prev : syncInitial));
      setIsLoading((prev) => (prev ? false : prev));
      return;
    }

    if (!id || !type || skipFetch) {
      setClassification((prev) => (prev === null ? prev : null));
      setIsLoading((prev) => (prev ? false : prev));
      return;
    }

    let isMounted = true;
    setIsLoading((prev) => (prev ? prev : true));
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
        const next = isEpisodeView && !res.isSeriesLevelForEpisode ? { ...res, isSeriesLevelForEpisode: true } : res;
        setClassification((prev) => (isSameClassification(prev, next) ? prev : next));
        setIsLoading((prev) => (prev ? false : prev));
      }
    });

    return () => {
      isMounted = false;
    };
  }, [type, id, normalizedRegion, isEpisodeView, initCode, initState, initRegion, initVersion, initialCertification, skipFetch]);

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
