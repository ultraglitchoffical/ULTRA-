import { useEffect, useMemo, useState } from 'react';
import { ContentItem } from '../types/index';
import { ClassificationResult } from '../types/classification';
import { useAuth } from '../context/AuthContext';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';

export function usePolicyFilteredItems<T extends Partial<ContentItem>>(
  items: T[],
  enabled = true
): {
  filteredItems: T[];
  isCheckingPolicy: boolean;
  hiddenCount: number;
  classificationLookup: Map<string, ClassificationResult>;
} {
  const { activeAgePolicy } = useAuth();
  const restricted = isPolicyRestricted(activeAgePolicy);
  const [classificationLookup, setClassificationLookup] = useState<Map<string, ClassificationResult>>(
    () => new Map()
  );
  const [resolvedSignature, setResolvedSignature] = useState<string>('');

  const currentSignature = useMemo(() => {
    if (!enabled || !Array.isArray(items) || items.length === 0) {
      return `empty:${activeAgePolicy.ratingRegion}`;
    }
    const keys = items
      .map((i) => `${i?.type === 'tv' || i?.mediaType === 'tv' ? 'tv' : 'movie'}:${i?.tmdbId || i?.id || 0}`)
      .filter((k) => !k.endsWith(':0'))
      .join(',');
    return `${activeAgePolicy.ratingRegion}|${keys}`;
  }, [items, activeAgePolicy.ratingRegion, enabled]);

  useEffect(() => {
    if (!enabled || !Array.isArray(items) || items.length === 0) {
      setResolvedSignature(currentSignature);
      return;
    }

    let active = true;
    batchResolveClassifications(items, activeAgePolicy.ratingRegion)
      .then((resolved) => {
        if (!active) return;
        setClassificationLookup(resolved);
        setResolvedSignature(currentSignature);
      })
      .catch(() => {
        if (active) setResolvedSignature(currentSignature);
      });

    return () => {
      active = false;
    };
  }, [items, activeAgePolicy.ratingRegion, currentSignature, enabled]);

  const isCheckingPolicy = Boolean(
    enabled &&
      restricted &&
      Array.isArray(items) &&
      items.length > 0 &&
      resolvedSignature !== currentSignature
  );

  const filteredItems = useMemo(() => {
    if (!enabled || !Array.isArray(items) || items.length === 0) return [];
    if (isCheckingPolicy) return [];
    return filterCatalogForPolicy(items, activeAgePolicy, classificationLookup);
  }, [enabled, items, isCheckingPolicy, activeAgePolicy, classificationLookup]);

  const hiddenCount = isCheckingPolicy ? 0 : Math.max(0, (items?.length || 0) - filteredItems.length);

  return {
    filteredItems,
    isCheckingPolicy,
    hiddenCount,
    classificationLookup
  };
}
