// ULTRA+ Full-Stack Node.js / Express Server Entry Point

import express from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { apiRouter } from './server/routes/api';
import { labApiRouter } from './server/routes/labApi';
import { community4kApiRouter } from './server/routes/community4kApi';
import { afkApiRouter } from './server/routes/afkApi';
import { socialApiRouter } from './server/routes/socialApi';
import { getPublicSupabaseClientConfig } from './server/middleware/authTokenVerifier';
import { generateSitemapXml, generateSitemapTxt, generateRobotsTxt } from './server/services/sitemapService';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Body parsers
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Basic Security & CORS Headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Mount ULTRA+ 4K Discovery Lab Admin-Only API FIRST
  app.use('/api/lab', labApiRouter);

  // Mount ULTRA+ Community-Powered 4K Discovery API
  app.use('/api/community-4k', community4kApiRouter);

  // Mount ULTRA+ AFK Mode & Community Screensavers API
  app.use('/api/afk', afkApiRouter);

  // Mount ULTRA+ Social Platform API
  app.use('/api/social', socialApiRouter);

  // Mount ULTRA+ API Routes
  app.use('/api', apiRouter);

  // XML & Plain Text Sitemap Endpoints (Search Engine Compliant Non-HTML Formats)
  const xmlSitemapRoutes = [
    '/sitemap.xml',
    '/sitemap.xml/',
    '/sitemaps.xml',
    '/sitemaps.xml/',
    '/sitemap_index.xml',
    '/sitemap-index.xml',
    '/sitemap',
    '/sitemap/',
    '/.well-known/sitemap.xml',
    '/api/sitemap.xml',
    '/api/sitemap'
  ];

  app.get(xmlSitemapRoutes, (req, res) => {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = req.get('host') || 'ultraplus.ai.studio';
    const baseUrl = `${proto}://${host}`;

    const xml = generateSitemapXml(baseUrl);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'all');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).type('application/xml').send(xml);
  });

  // Bing Webmaster Verification Endpoint
  app.get(['/BingSiteAuth.xml', '/bingsiteauth.xml', '/BingSiteAuth.xml/'], (req, res) => {
    const bingXml = `<?xml version="1.0"?>
<users>
\t<user>FB35FCBC614E7EF7FE26F312E01F5A74</user>
</users>
`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'all');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).type('application/xml').send(bingXml);
  });

  // IndexNow API Key Verification Endpoints
  const indexNowKey = process.env.INDEXNOW_KEY || '3733e5afc42344ecbd9fed3046bf6c0a';
  const indexNowRoutes = [
    `/${indexNowKey}.txt`,
    `/${indexNowKey}.txt/`,
    '/indexnow.txt',
    '/indexnow.txt/',
    '/.well-known/indexnow.txt',
    `/.well-known/${indexNowKey}.txt`,
    '/api/indexnow.txt',
    '/api/indexnow/key.txt'
  ];

  app.get(indexNowRoutes, (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'all');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).type('text/plain').send(indexNowKey);
  });

  // Plain Text Sitemap Endpoint (Non-HTML format compliant with Sitemaps protocol)
  app.get(['/sitemap.txt', '/sitemap.txt/'], (req, res) => {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = req.get('host') || 'ultraplus.ai.studio';
    const baseUrl = `${proto}://${host}`;

    const txt = generateSitemapTxt(baseUrl);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'all');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).type('text/plain').send(txt);
  });

  // robots.txt Endpoint
  app.get(['/robots.txt', '/robots.txt/'], (req, res) => {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = req.get('host') || 'ultraplus.ai.studio';
    const baseUrl = `${proto}://${host}`;

    const txt = generateRobotsTxt(baseUrl);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).type('text/plain').send(txt);
  });

  // Health check alias
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'ULTRA+', timestamp: new Date().toISOString() });
  });

  const labRoutes = ['/discovery-lab', '/discovery-lab/', '/discovery-lab.html', '/lab', '/lab/', '/4k-lab', '/4k-lab/'];

  // Serve extracted standalone Community SPA at /community (separate from ULTRA+ /social)
  const communityDistPath = path.join(process.cwd(), 'community', 'dist');
  const serveCommunityHtml = (_req: express.Request, res: express.Response) => {
    const indexPath = path.join(communityDistPath, 'index.html');
    if (!fs.existsSync(indexPath)) {
      res.status(503).type('text/plain').send('Standalone Community build not found. Run: npx vite build --config community/vite.config.ts');
      return;
    }
    const pub = getPublicSupabaseClientConfig();
    const safeConfigJson = JSON.stringify({
      supabaseUrl: pub.supabaseUrl,
      supabasePublishableKey: pub.supabasePublishableKey,
      apiBaseUrl: '/api/social',
      routeBase: '/community'
    }).replace(/</g, '\\u003c');
    const html = fs.readFileSync(indexPath, 'utf-8').replace(
      '<!-- __COMMUNITY_RUNTIME_CONFIG__ -->',
      `<script>window.__COMMUNITY_CONFIG__=${safeConfigJson};</script>`
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(html);
  };

  app.use('/community/assets', express.static(path.join(communityDistPath, 'assets')));
  app.get(['/community', '/community/*', '/community/'], (req, res, next) => {
    if (req.path.startsWith('/community/assets/')) {
      next();
      return;
    }
    serveCommunityHtml(req, res);
  });

  // Vite middleware for development vs static build for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: 3000, hmr: false, ws: false },
      appType: 'spa',
    });

    app.get(labRoutes, async (req, res, next) => {
      try {
        const htmlPath = path.join(process.cwd(), 'discovery-lab.html');
        const template = fs.readFileSync(htmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.status(200).send(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.get(labRoutes, (_req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.sendFile(path.join(distPath, 'discovery-lab.html'));
    });
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ULTRA+] Core enterprise streaming platform listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[ULTRA+ Server Crash]', err);
  process.exit(1);
});
