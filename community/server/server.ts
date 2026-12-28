// Standalone Community Express Server
// Serves ONLY Community API endpoints (/api/social/*) + /health.
// Zero ULTRA+ streaming, TMDB, Recombee, Watch Party, 4K, AFK, or Firebase dependencies.

import 'dotenv/config';
import express from 'express';
import { createCorsAndSecurityMiddleware, parseAllowedOrigins } from './cors';
import { createCommunityRouter } from './router';

export function createStandaloneCommunityApp() {
  const app = express();
  app.disable('x-powered-by');

  const trustProxyRaw = (process.env.COMMUNITY_TRUST_PROXY || '1').trim().toLowerCase();
  if (trustProxyRaw === 'true' || trustProxyRaw === '1') {
    app.set('trust proxy', 1);
  } else if (/^\d+$/.test(trustProxyRaw)) {
    app.set('trust proxy', Number(trustProxyRaw));
  }

  const allowedOrigins = parseAllowedOrigins(process.env.COMMUNITY_ALLOWED_ORIGINS);
  app.use(createCorsAndSecurityMiddleware(allowedOrigins));
  app.use(express.json({ limit: '5mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'community-api',
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/social', createCommunityRouter());

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Endpoint not found.' },
      timestamp: new Date().toISOString()
    });
  });

  return app;
}

const isDirectEntry = typeof process !== 'undefined' && process.argv[1]?.includes('community/server/server');
if (isDirectEntry) {
  const port = Number(process.env.PORT || 4000);
  const app = createStandaloneCommunityApp();
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`[Community API] Listening on http://0.0.0.0:${port}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
