import { useEffect, useMemo, useRef, useState } from 'react';
import { ContentItem } from '../types/index';
import { ClassificationResult } from '../types/classification';
import { useAuth } from '../context/AuthContext';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';

const EMPTY_ITEMS: any[] = [];
const EMPTY_LOOKUP = new Map<string, ClassificationResult>();

function areClassificationLookupsEqual(
  a: Map<string, ClassificationResult>,
  b: Map<string, ClassificationResult>
): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [key, valA] of a.entries()) {
    const valB = b.get(key);
    if (!valB) return false;
    if (
      valA.officialCode !== valB.officialCode ||
      valA.ultraBand !== valB.ultraBand ||
      valA.state !== valB.state ||
      valA.officialRegion !== valB.officialRegion ||
      valA.requestedRegion !== valB.requestedRegion
    ) {
      return false;
    }
  }
  return true;
}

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
  const [classificationLookup, setClassificationLookup] = useState<Map<string, ClassificationResult>>(EMPTY_LOOKUP);
  const [resolvedSignature, setResolvedSignature] = useState<string>('');

  const itemsRef = useRef<T[]>(items);
  itemsRef.current = items;

  const hasItems = Array.isArray(items) && items.length > 0;

  const currentSignature = useMemo(() => {
    if (!enabled || !hasItems || !restricted) {
      return `noop:${activeAgePolicy.ratingRegion}`;
    }
    const keys = items
      .map((i) => `${i?.type === 'tv' || i?.mediaType === 'tv' ? 'tv' : 'movie'}:${i?.tmdbId || i?.id || 0}`)
      .filter((k) => !k.endsWith(':0'))
      .join(',');
    return `${activeAgePolicy.ratingRegion}|${keys}`;
  }, [items, hasItems, activeAgePolicy.ratingRegion, enabled, restricted]);

  useEffect(() => {
    const latestItems = itemsRef.current;
    if (!enabled || !restricted || !Array.isArray(latestItems) || latestItems.length === 0) {
      setResolvedSignature((prev) => (prev === currentSignature ? prev : currentSignature));
      return;
    }

    let active = true;
    batchResolveClassifications(latestItems, activeAgePolicy.ratingRegion)
      .then((resolved) => {
        if (!active) return;
        setClassificationLookup((prev) =>
          areClassificationLookupsEqual(prev, resolved) ? prev : resolved
        );
        setResolvedSignature((prev) => (prev === currentSignature ? prev : currentSignature));
      })
      .catch(() => {
        if (active) {
          setResolvedSignature((prev) => (prev === currentSignature ? prev : currentSignature));
        }
      });

    return () => {
      active = false;
    };
  }, [currentSignature, activeAgePolicy.ratingRegion, restricted, enabled]);

  const isCheckingPolicy = Boolean(
    enabled &&
      restricted &&
      hasItems &&
      resolvedSignature !== currentSignature
  );

  const filteredItems = useMemo(() => {
    if (!enabled || !Array.isArray(items) || items.length === 0) return EMPTY_ITEMS as T[];
    if (!restricted) return items;
    if (isCheckingPolicy) return EMPTY_ITEMS as T[];
    return filterCatalogForPolicy(items, activeAgePolicy, classificationLookup);
  }, [enabled, items, restricted, isCheckingPolicy, activeAgePolicy, classificationLookup]);

  const hiddenCount = isCheckingPolicy ? 0 : Math.max(0, (items?.length || 0) - filteredItems.length);

  return {
    filteredItems,
    isCheckingPolicy,
    hiddenCount,
    classificationLookup
  };
}
