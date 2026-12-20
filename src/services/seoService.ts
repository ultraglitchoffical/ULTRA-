// ULTRA+ Dynamic SEO & Discoverability Management Engine
// Compliant with Google Search Central, Schema.org, Open Graph, and Twitter Cards specifications

export interface BreadcrumbItem {
  name: string;
  path?: string;
}

export interface PageSEOConfig {
  title: string;
  description?: string;
  path?: string;
  image?: string;
  type?: 'website' | 'article' | 'video.movie' | 'video.tv_show' | 'profile';
  isPrivate?: boolean; // If true, applies "noindex, nofollow"
  breadcrumbs?: BreadcrumbItem[];
  structuredData?: Record<string, any> | Array<Record<string, any>>;
}

const PRODUCTION_ORIGIN = 'https://ultraplus.ai.studio';
const DEFAULT_DESCRIPTION = 'Stream movies, trending TV series, and anime with synchronized live Watch Parties, native WebRTC camera and voice chat, and TMDB cinematic discovery on ULTRA+.';
const DEFAULT_IMAGE = `${PRODUCTION_ORIGIN}/favicon.svg`;

export function buildBreadcrumbSchema(
  breadcrumbs: BreadcrumbItem[],
  origin: string = PRODUCTION_ORIGIN
): Record<string, any> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map((crumb, index) => {
      let itemUrl = origin;
      if (crumb.path) {
        const cleanPath = crumb.path.startsWith('/') ? crumb.path : `/${crumb.path}`;
        itemUrl = cleanPath === '/' ? origin : `${origin}${cleanPath}`;
      }
      return {
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: itemUrl
      };
    })
  };
}

export const seoService = {
  /**
   * Updates document title, meta descriptions, canonical URLs, robots directives, Open Graph, and Structured Data.
   */
  update(config: PageSEOConfig): void {
    if (typeof document === 'undefined') return;

    const {
      title,
      description = DEFAULT_DESCRIPTION,
      path = '/',
      image = DEFAULT_IMAGE,
      type = 'website',
      isPrivate = false,
      breadcrumbs,
      structuredData
    } = config;

    // 1. Title
    const formattedTitle = title.includes('ULTRA+') ? title : `${title} — ULTRA+`;
    if (document.title !== formattedTitle) {
      document.title = formattedTitle;
    }

    // 2. Canonical URL (Strict HTTPS Production Domain, no localhost, no hash in canonical tag)
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const canonicalUrl = `${PRODUCTION_ORIGIN}${cleanPath === '/' ? '' : cleanPath}`;
    this.setLink('canonical', canonicalUrl);

    // 3. Primary Meta Tags
    this.setMeta('title', formattedTitle);
    this.setMeta('description', description);

    // 4. Search Engine Crawling & Robots Directives
    if (isPrivate) {
      this.setMeta('robots', 'noindex, nofollow');
      this.setMeta('googlebot', 'noindex, nofollow');
      this.setMeta('bingbot', 'noindex, nofollow');
    } else {
      this.setMeta('robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
      this.setMeta('googlebot', 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');
      this.setMeta('bingbot', 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');
    }

    // 5. Open Graph Meta Tags
    this.setMetaProperty('og:site_name', 'ULTRA+');
    this.setMetaProperty('og:title', formattedTitle);
    this.setMetaProperty('og:description', description);
    this.setMetaProperty('og:url', canonicalUrl);
    this.setMetaProperty('og:type', type);
    this.setMetaProperty('og:image', image);
    this.setMetaProperty('og:locale', 'en_US');

    // 6. Twitter Card Meta Tags
    this.setMeta('twitter:card', 'summary_large_image');
    this.setMeta('twitter:title', formattedTitle);
    this.setMeta('twitter:description', description);
    this.setMeta('twitter:url', canonicalUrl);
    this.setMeta('twitter:image', image);

    // 7. Dynamic JSON-LD Structured Data (combining Custom Schema & BreadcrumbList)
    let finalStructuredData: any = structuredData;
    if (breadcrumbs && breadcrumbs.length > 0) {
      const breadcrumbSchema = buildBreadcrumbSchema(breadcrumbs, PRODUCTION_ORIGIN);
      if (!finalStructuredData) {
        finalStructuredData = breadcrumbSchema;
      } else if (Array.isArray(finalStructuredData)) {
        finalStructuredData = [...finalStructuredData, breadcrumbSchema];
      } else {
        finalStructuredData = [finalStructuredData, breadcrumbSchema];
      }
    }

    this.setDynamicStructuredData(finalStructuredData);
  },

  setMeta(name: string, content: string): void {
    let element = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute('name', name);
      document.head.appendChild(element);
    }
    if (element.getAttribute('content') !== content) {
      element.setAttribute('content', content);
    }
  },

  setMetaProperty(property: string, content: string): void {
    let element = document.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null;
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute('property', property);
      document.head.appendChild(element);
    }
    if (element.getAttribute('content') !== content) {
      element.setAttribute('content', content);
    }
  },

  setLink(rel: string, href: string): void {
    let element = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
    if (!element) {
      element = document.createElement('link');
      element.setAttribute('rel', rel);
      document.head.appendChild(element);
    }
    if (element.getAttribute('href') !== href) {
      element.setAttribute('href', href);
    }
  },

  setDynamicStructuredData(data?: Record<string, any> | Array<Record<string, any>>): void {
    const SCRIPT_ID = 'ultra-dynamic-schema';
    let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;

    if (!data) {
      if (script && script.parentNode) {
        script.parentNode.removeChild(script);
      }
      return;
    }

    if (!script) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    try {
      const jsonText = JSON.stringify(data);
      if (script.textContent !== jsonText) {
        script.textContent = jsonText;
      }
    } catch {
      // Ignore serialization issues
    }
  }
};
