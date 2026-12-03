import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import firebaseConfig from '../../firebase-applet-config.json';

export interface VerifiedLabAdmin {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  authProvider: 'supabase' | 'firebase';
  role: 'admin';
  authTime: number;
  issuedAt: number;
}

export interface LabAuthenticatedRequest extends Request {
  labAdmin?: VerifiedLabAdmin;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const rawSupabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://xeixvjbecmtsfbhulmpt.supabase.co';
const SUPABASE_URL = rawSupabaseUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_kzxYJcszl6sy2nyVBT_AHw_KpujOCaD';

const DEFAULT_ADMIN_EMAILS = [
  'victoradesina418@gmail.com',
  'ultraglitchsupport@gmail.com'
];

let cachedCerts: Record<string, string> = {};
let cachedCertsExpiresAt = 0;

// Short-lived cache (max 30s) of verified Supabase users keyed by SHA-256(token)
const verifiedSupabaseCache = new Map<
  string,
  { admin: VerifiedLabAdmin; expiresAtMs: number }
>();

// Per-UID minimum accepted token issuedAt timestamp (in seconds) enforced on logout
const revokedBeforeByUid = new Map<string, number>();

function getAuthorizedAdminEmails(): Set<string> {
  const configured = (process.env.LAB_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_ADMIN_EMAILS, ...configured]);
}

function decodeBase64UrlJson<T = Record<string, unknown>>(segment: string): T {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
    const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('MALFORMED_TOKEN');
    }
    return parsed as T;
  } catch {
    throw new Error('MALFORMED_TOKEN');
  }
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && Object.keys(cachedCerts).length > 0 && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Failed to fetch Google Firebase public keys (${response.status})`);
    }
    const certs = (await response.json()) as Record<string, string>;
    const cacheControl = response.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 21600) : 3600;
    cachedCerts = certs;
    cachedCertsExpiresAt = Date.now() + maxAgeSec * 1000;
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

interface FirebaseIdTokenHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface FirebaseIdTokenClaims {
  aud?: string;
  iss?: string;
  sub?: string;
  uid?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  admin?: boolean;
  role?: string;
}

interface SupabaseUserResponse {
  id?: string;
  email?: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  app_metadata?: {
    provider?: string;
    providers?: string[];
    role?: string;
    admin?: boolean;
  };
  user_metadata?: {
    full_name?: string;
    name?: string;
    displayName?: string;
    avatar_url?: string;
    picture?: string;
    email_verified?: boolean;
  };
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedLabAdmin> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('MALFORMED_TOKEN');
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson<FirebaseIdTokenHeader>(headerSeg);
  const claims = decodeBase64UrlJson<FirebaseIdTokenClaims>(payloadSeg);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('INVALID_TOKEN_HEADER');
  }

  let certs = await fetchGooglePublicCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await fetchGooglePublicCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) {
    throw new Error('UNKNOWN_SIGNING_KEY');
  }

  const signingInput = `${headerSeg}.${payloadSeg}`;
  const signatureBuffer = Buffer.from(
    sigSeg.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (sigSeg.length % 4)) % 4),
    'base64'
  );

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(signingInput);
  verifier.end();

  if (!verifier.verify(pem, signatureBuffer)) {
    throw new Error('INVALID_TOKEN_SIGNATURE');
  }

  const projectId = firebaseConfig.projectId;
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  if (claims.aud !== projectId) {
    throw new Error('INVALID_AUDIENCE');
  }
  if (claims.iss !== expectedIssuer) {
    throw new Error('INVALID_ISSUER');
  }
  if (!claims.sub || typeof claims.sub !== 'string' || claims.sub.length > 128) {
    throw new Error('INVALID_SUBJECT');
  }
  if (!claims.exp || claims.exp <= nowSec - 5) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (!claims.iat || claims.iat > nowSec + 60) {
    throw new Error('INVALID_ISSUED_AT');
  }
  if (claims.auth_time && claims.auth_time > nowSec + 60) {
    throw new Error('INVALID_AUTH_TIME');
  }

  const minValidIssuedAt = revokedBeforeByUid.get(claims.sub);
  if (minValidIssuedAt && claims.iat <= minValidIssuedAt) {
    throw new Error('SESSION_REVOKED');
  }

  if (claims.email_verified !== true || !claims.email) {
    throw new Error('EMAIL_NOT_VERIFIED');
  }

  const normalizedEmail = claims.email.trim().toLowerCase();
  const allowlist = getAuthorizedAdminEmails();
  const isAuthorizedAdmin =
    claims.admin === true ||
    claims.role === 'admin' ||
    allowlist.has(normalizedEmail);

  if (!isAuthorizedAdmin) {
    throw new Error('ROLE_FORBIDDEN');
  }

  return {
    uid: claims.sub,
    email: normalizedEmail,
    displayName: (claims.name || normalizedEmail.split('@')[0] || 'Admin').slice(0, 120),
    photoURL: typeof claims.picture === 'string' ? claims.picture : undefined,
    authProvider: 'firebase',
    role: 'admin',
    authTime: claims.auth_time || claims.iat,
    issuedAt: claims.iat
  };
}

export async function verifySupabaseAccessToken(token: string): Promise<VerifiedLabAdmin> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('MALFORMED_TOKEN');
  }

  const [, payloadSeg] = parts;
  const claims = decodeBase64UrlJson<{
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
  }>(payloadSeg);

  const nowSec = Math.floor(Date.now() / 1000);
  if (!claims.exp || claims.exp <= nowSec - 5) {
    throw new Error('TOKEN_EXPIRED');
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const cached = verifiedSupabaseCache.get(tokenHash);
  if (cached && Date.now() < cached.expiresAtMs) {
    const minValidIssuedAt = revokedBeforeByUid.get(cached.admin.uid);
    if (minValidIssuedAt && cached.admin.issuedAt <= minValidIssuedAt) {
      verifiedSupabaseCache.delete(tokenHash);
      throw new Error('SESSION_REVOKED');
    }
    return cached.admin;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let supaUser: SupabaseUserResponse;
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json'
      },
      signal: controller.signal
    });

    if (response.status === 401 || response.status === 403) {
      throw new Error('INVALID_TOKEN_SIGNATURE');
    }
    if (!response.ok) {
      throw new Error(`SUPABASE_VERIFY_FAILED_${response.status}`);
    }
    supaUser = (await response.json()) as SupabaseUserResponse;
  } finally {
    clearTimeout(timeout);
  }

  if (!supaUser?.id || typeof supaUser.id !== 'string' || supaUser.id.length > 128) {
    throw new Error('INVALID_SUBJECT');
  }

  const minValidIssuedAt = revokedBeforeByUid.get(supaUser.id);
  const issuedAt = typeof claims.iat === 'number' ? claims.iat : nowSec;
  if (minValidIssuedAt && issuedAt <= minValidIssuedAt) {
    throw new Error('SESSION_REVOKED');
  }

  const isEmailVerified = Boolean(
    supaUser.email_confirmed_at ||
    supaUser.confirmed_at ||
    supaUser.user_metadata?.email_verified
  );

  if (!isEmailVerified || !supaUser.email) {
    throw new Error('EMAIL_NOT_VERIFIED');
  }

  const normalizedEmail = supaUser.email.trim().toLowerCase();
  const allowlist = getAuthorizedAdminEmails();

  // Only trust server-managed app_metadata or server-side admin allowlist (never client-editable user_metadata)
  const isAuthorizedAdmin =
    supaUser.app_metadata?.admin === true ||
    supaUser.app_metadata?.role === 'admin' ||
    allowlist.has(normalizedEmail);

  if (!isAuthorizedAdmin) {
    throw new Error('ROLE_FORBIDDEN');
  }

  const displayName = (
    supaUser.user_metadata?.full_name ||
    supaUser.user_metadata?.name ||
    supaUser.user_metadata?.displayName ||
    normalizedEmail.split('@')[0] ||
    'Admin'
  ).slice(0, 120);

  const verifiedAdmin: VerifiedLabAdmin = {
    uid: supaUser.id,
    email: normalizedEmail,
    displayName,
    photoURL: supaUser.user_metadata?.avatar_url || supaUser.user_metadata?.picture,
    authProvider: 'supabase',
    role: 'admin',
    authTime: issuedAt,
    issuedAt
  };

  const cacheTtlMs = Math.min(30_000, Math.max(1_000, (claims.exp - nowSec) * 1000));
  verifiedSupabaseCache.set(tokenHash, {
    admin: verifiedAdmin,
    expiresAtMs: Date.now() + cacheTtlMs
  });

  return verifiedAdmin;
}

export async function verifyLabAuthToken(token: string): Promise<VerifiedLabAdmin> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('MALFORMED_TOKEN');
  }

  const claims = decodeBase64UrlJson<{ iss?: string }>(parts[1]);
  const firebaseIssuer = `https://securetoken.google.com/${firebaseConfig.projectId}`;

  if (claims.iss === firebaseIssuer) {
    return verifyFirebaseIdToken(token);
  }

  if (claims.iss && claims.iss.startsWith(SUPABASE_URL)) {
    return verifySupabaseAccessToken(token);
  }

  // Try Firebase verification first if issuer matches pattern, otherwise Supabase verification
  if (claims.iss && claims.iss.includes('securetoken.google.com')) {
    return verifyFirebaseIdToken(token);
  }

  return verifySupabaseAccessToken(token);
}

export function revokeAdminSession(uid: string): void {
  revokedBeforeByUid.set(uid, Math.floor(Date.now() / 1000));
  for (const [hash, entry] of verifiedSupabaseCache.entries()) {
    if (entry.admin.uid === uid) {
      verifiedSupabaseCache.delete(hash);
    }
  }
}

export async function requireLabAdmin(
  req: LabAuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Administrator authentication token is required.'
      }
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: 'Authentication token is missing or malformed.'
      }
    });
    return;
  }

  try {
    const verifiedAdmin = await verifyLabAuthToken(token);
    req.labAdmin = verifiedAdmin;
    next();
  } catch (err: any) {
    const code = err?.message || 'UNAUTHORIZED';
    const isForbidden = code === 'ROLE_FORBIDDEN' || code === 'EMAIL_NOT_VERIFIED';
    res.status(isForbidden ? 403 : 401).json({
      success: false,
      error: {
        code,
        message: isForbidden
          ? 'Access denied. Only authorized administrators may access ULTRA+ 4K Discovery Lab.'
          : 'Your administrator session is invalid or expired. Please sign in again.'
      }
    });
  }
}
