/**
 * Centralized Authentication URL & Redirect Service Utility
 *
 * Dynamically evaluates runtime context, environment flags, and hostname
 * to deliver consistent post-authentication redirect URIs across all authentication
 * workflows (Supabase OAuth, Google Sign-In, Email Confirmations, Password Resets).
 *
 * Guaranteed Production Target: https://ultraplus.ai.studio/
 * Local Development Target: http://localhost:3000/
 */

export interface AuthRedirectConfig {
  baseUrl: string;
  isProduction: boolean;
  isDevelopment: boolean;
  environmentName: 'production' | 'staging' | 'development' | 'preview';
}

export const PRODUCTION_SITE_URL = 'https://ultraplus.ai.studio';
export const LOCAL_DEV_URL = 'http://localhost:3000';

/**
 * Inspects environment variables, browser window context, and hostnames to detect
 * the current operating runtime environment.
 */
export function detectAuthEnvironment(): AuthRedirectConfig {
  // 1. Environment Variable Detection (Vite / Build / Process)
  const envSiteUrl =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SITE_URL) ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_APP_URL) ||
    (typeof process !== 'undefined' && (process.env?.VITE_SITE_URL || process.env?.VITE_APP_URL || process.env?.APP_URL));

  const isViteDev = typeof import.meta !== 'undefined' && Boolean((import.meta as any).env?.DEV);
  const isNodeDev = typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';

  // 2. Client Browser Runtime Inspection
  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;

    // Check if running on local development desktop (pure localhost, not preview cloud containers)
    const isLocalhostHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
    const isCloudContainer = origin.includes('run.app') || origin.includes('ai.studio');

    if (isLocalhostHost && isViteDev && !isCloudContainer) {
      return {
        baseUrl: origin ? (origin.endsWith('/') ? origin : `${origin}/`) : `${LOCAL_DEV_URL}/`,
        isProduction: false,
        isDevelopment: true,
        environmentName: 'development'
      };
    }

    // Official production domain or AI Studio custom domain
    if (hostname === 'ultraplus.ai.studio' || hostname.endsWith('.ai.studio')) {
      return {
        baseUrl: `${PRODUCTION_SITE_URL}/`,
        isProduction: true,
        isDevelopment: false,
        environmentName: 'production'
      };
    }

    // Cloud Run preview container or custom deployment
    if (isCloudContainer) {
      // If explicit production site URL is defined or default to standard production site
      return {
        baseUrl: `${PRODUCTION_SITE_URL}/`,
        isProduction: true,
        isDevelopment: false,
        environmentName: 'preview'
      };
    }
  }

  // 3. Environment Variable Override Fallback
  if (envSiteUrl && typeof envSiteUrl === 'string' && envSiteUrl.trim().length > 0) {
    let cleanUrl = envSiteUrl.trim();
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      cleanUrl = `https://${cleanUrl}`;
    }
    const finalUrl = cleanUrl.endsWith('/') ? cleanUrl : `${cleanUrl}/`;
    return {
      baseUrl: finalUrl,
      isProduction: !finalUrl.includes('localhost'),
      isDevelopment: finalUrl.includes('localhost'),
      environmentName: finalUrl.includes('localhost') ? 'development' : 'production'
    };
  }

  // 4. Fallback Default to Production
  return {
    baseUrl: `${PRODUCTION_SITE_URL}/`,
    isProduction: true,
    isDevelopment: false,
    environmentName: 'production'
  };
}

/**
 * Returns the sanitized post-auth redirect URL.
 *
 * @param path Optional subpath or hash fragment to append (e.g., '#type=recovery')
 * @returns Fully qualified redirect URL string
 */
export function getAuthRedirectUri(path?: string): string {
  const { baseUrl } = detectAuthEnvironment();
  
  if (!path) {
    return baseUrl;
  }

  const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  const cleanPath = path.startsWith('/') || path.startsWith('#') ? path : `/${path}`;

  return `${cleanBase}${cleanPath}`;
}

/**
 * Convenience helper specifically formatted for OAuth providers requiring strict base URLs.
 */
export function getOAuthRedirectUri(): string {
  return getAuthRedirectUri();
}

/**
 * Convenience helper specifically formatted for password reset / recovery callbacks.
 */
export function getPasswordResetRedirectUri(): string {
  return getAuthRedirectUri('#type=recovery');
}

/**
 * Convenience helper specifically formatted for email confirmation redirects.
 */
export function getEmailConfirmationRedirectUri(): string {
  return getAuthRedirectUri();
}
