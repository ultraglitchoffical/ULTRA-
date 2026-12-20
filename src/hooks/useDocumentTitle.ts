import { useEffect, useRef } from 'react';
import { seoService, PageSEOConfig, BreadcrumbItem } from '../services/seoService';

export type { PageSEOConfig, BreadcrumbItem };

export function useDocumentTitle(title: string) {
  useEffect(() => {
    seoService.update({ title });
  }, [title]);
}

export function usePageSEO(config: PageSEOConfig) {
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    seoService.update(configRef.current);
  }, [
    config.title,
    config.description,
    config.path,
    config.image,
    config.type,
    config.isPrivate,
    config.breadcrumbs,
    config.structuredData
  ]);
}
