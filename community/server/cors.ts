// Explicit CORS allowlist & baseline security headers for standalone Community API.

import type { NextFunction, Request, Response } from 'express';

export function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const origins = new Set<string>();
  if (!raw || !raw.trim()) return origins;
  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '');
    if (trimmed === '*') continue; // Never allow wildcard CORS with authenticated APIs.
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origins.
    }
  }
  return origins;
}

export function isOriginAllowed(origin: string | undefined, allowlist: Set<string>): boolean {
  if (!origin) return true; // Same-origin / non-browser requests.
  try {
    return allowlist.has(new URL(origin).origin);
  } catch {
    return false;
  }
}

export function createCorsAndSecurityMiddleware(allowlist: Set<string>) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (origin) {
      if (!isOriginAllowed(origin, allowlist)) {
        return res.status(403).json({
          success: false,
          error: { code: 'CORS_ORIGIN_DENIED', message: 'Origin is not permitted.' },
          timestamp: new Date().toISOString()
        });
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    return next();
  };
}
