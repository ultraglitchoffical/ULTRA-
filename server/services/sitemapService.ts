// ULTRA+ XML & Plain Text Sitemap and Robots.txt Engine
// Compliant with standard Sitemaps XML protocol (sitemaps.org) & Google Search Central guidelines

export interface SitemapEntry {
  path: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority: string;
  lastmod?: string;
}

export const SITEMAP_ROUTES: SitemapEntry[] = [
  // Primary Discovery Hubs & Public Landing
  { path: '', changefreq: 'daily', priority: '1.0' },
  { path: '/movies', changefreq: 'daily', priority: '0.95' },
  { path: '/series', changefreq: 'daily', priority: '0.95' },
  { path: '/trending', changefreq: 'hourly', priority: '0.90' },
  { path: '/discover', changefreq: 'daily', priority: '0.90' },
  { path: '/4k-discovery', changefreq: 'hourly', priority: '0.90' },
  { path: '/4k-watch-test', changefreq: 'hourly', priority: '0.85' },
  { path: '/genres', changefreq: 'weekly', priority: '0.85' },
  { path: '/franchises', changefreq: 'weekly', priority: '0.85' },
  { path: '/double-feature', changefreq: 'weekly', priority: '0.80' },
  { path: '/binge-planner', changefreq: 'weekly', priority: '0.80' },
  { path: '/compare', changefreq: 'weekly', priority: '0.75' },
  { path: '/rewatch', changefreq: 'weekly', priority: '0.75' },
  { path: '/party', changefreq: 'daily', priority: '0.85' },

  // Informational & Support Pages
  { path: '/about', changefreq: 'monthly', priority: '0.70' },
  { path: '/status', changefreq: 'hourly', priority: '0.65' },
  { path: '/contact', changefreq: 'monthly', priority: '0.60' },
  { path: '/legal', changefreq: 'monthly', priority: '0.50' },
  { path: '/terms', changefreq: 'monthly', priority: '0.50' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.50' },
  { path: '/copyright', changefreq: 'monthly', priority: '0.50' },
  { path: '/transparency', changefreq: 'monthly', priority: '0.50' },
  { path: '/acceptable-use', changefreq: 'monthly', priority: '0.50' },
  { path: '/third-party', changefreq: 'monthly', priority: '0.50' },
  { path: '/ai-guidance', changefreq: 'monthly', priority: '0.50' },

  // Genre Sub-pages
  { path: '/genres/action', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/adventure', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/animation', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/comedy', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/crime', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/documentary', changefreq: 'weekly', priority: '0.75' },
  { path: '/genres/drama', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/family', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/fantasy', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/history', changefreq: 'weekly', priority: '0.75' },
  { path: '/genres/horror', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/music', changefreq: 'weekly', priority: '0.75' },
  { path: '/genres/mystery', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/romance', changefreq: 'weekly', priority: '0.75' },
  { path: '/genres/sci-fi', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/thriller', changefreq: 'weekly', priority: '0.80' },
  { path: '/genres/war', changefreq: 'weekly', priority: '0.75' },
  { path: '/genres/western', changefreq: 'weekly', priority: '0.70' }
];

/**
 * Generates valid W3C/Google XML Sitemap markup.
 * Guaranteed to have:
 * - Proper XML header and urlset namespace
 * - Absolute HTTPS URLs with NO hash fragments (#)
 * - ISO 8601 YYYY-MM-DD date format
 */
export function generateSitemapXml(baseUrl?: string): string {
  const host = (baseUrl || 'https://ultraplus.ai.studio').replace(/\/+$/, '');
  const today = new Date().toISOString().split('T')[0];

  const urlsXml = SITEMAP_ROUTES.map((route) => {
    const loc = `${host}${route.path ? (route.path.startsWith('/') ? route.path : `/${route.path}`) : ''}/`;
    const lastmod = route.lastmod || today;

    return `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;
}

/**
 * Generates standard plain-text Sitemap format (one absolute URL per line, non-HTML).
 */
export function generateSitemapTxt(baseUrl?: string): string {
  const host = (baseUrl || 'https://ultraplus.ai.studio').replace(/\/+$/, '');

  return SITEMAP_ROUTES.map((route) => {
    return `${host}${route.path ? (route.path.startsWith('/') ? route.path : `/${route.path}`) : ''}/`;
  }).join('\n') + '\n';
}

/**
 * Generates robots.txt linking directly to the canonical sitemap endpoint
 * and explicitly distinguishing indexable public routes from private/authenticated areas.
 */
export function generateRobotsTxt(baseUrl?: string): string {
  const host = (baseUrl || 'https://ultraplus.ai.studio').replace(/\/+$/, '');

  return `# robots.txt for ULTRA+ (https://ultraplus.ai.studio)
User-agent: *
Allow: /
Allow: /movies
Allow: /series
Allow: /tv
Allow: /trending
Allow: /discover
Allow: /4k-discovery
Allow: /4k-watch-test
Allow: /genres
Allow: /franchises
Allow: /double-feature
Allow: /binge-planner
Allow: /compare
Allow: /rewatch
Allow: /party$
Allow: /movie/
Allow: /tv/
Allow: /person/
Allow: /about
Allow: /status
Allow: /contact
Allow: /legal
Allow: /terms
Allow: /privacy
Allow: /copyright
Allow: /transparency
Allow: /acceptable-use
Allow: /third-party
Allow: /ai-guidance

# Prevent crawling of private user, auth, and admin areas
Disallow: /admin
Disallow: /discovery-lab
Disallow: /lab
Disallow: /4k-lab
Disallow: /settings
Disallow: /profile
Disallow: /my-list
Disallow: /watchlist
Disallow: /queue
Disallow: /history
Disallow: /favorites
Disallow: /continue-watching
Disallow: /analytics
Disallow: /taste
Disallow: /party/room
Disallow: /party/room-*
Disallow: /party/*-*-*
Disallow: /screensaver
Disallow: /idle
Disallow: /api/admin/
Disallow: /api/lab/
Disallow: /api/user/
Disallow: /api/auth/

User-agent: Googlebot
Allow: /
Disallow: /admin
Disallow: /settings
Disallow: /profile
Disallow: /my-list
Disallow: /watchlist
Disallow: /queue
Disallow: /history
Disallow: /favorites
Disallow: /continue-watching
Disallow: /analytics
Disallow: /party/room
Disallow: /party/room-*
Disallow: /screensaver
Disallow: /api/

User-agent: Bingbot
Allow: /
Disallow: /admin
Disallow: /settings
Disallow: /profile
Disallow: /my-list
Disallow: /watchlist
Disallow: /queue
Disallow: /history
Disallow: /favorites
Disallow: /continue-watching
Disallow: /analytics
Disallow: /party/room
Disallow: /party/room-*
Disallow: /screensaver
Disallow: /api/

Sitemap: ${host}/sitemap.xml
`;
}
