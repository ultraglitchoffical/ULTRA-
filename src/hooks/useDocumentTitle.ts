import { useEffect } from 'react';
import { seoService, PageSEOConfig, BreadcrumbItem } from '../services/seoService';

export type { PageSEOConfig, BreadcrumbItem };

export function useDocumentTitle(title: string) {
  useEffect(() => {
    seoService.update({ title });
  }, [title]);
}

export function usePageSEO(config: PageSEOConfig) {
  useEffect(() => {
    seoService.update(config);
  }, [
    config.title,
    config.description,
    config.path,
    config.image,
    config.type,
    config.isPrivate,
    JSON.stringify(config.breadcrumbs || null),
    JSON.stringify(config.structuredData || null)
  ]);
}
