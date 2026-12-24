import { WatchPartyData, WatchPartySettings } from '../types/watchParty';

/**
 * Generates a clean, shareable Watch Party invite link matching the /#/watch-party/:code router.
 * Safely validates custom links and prevents dev-container URLs from being exposed.
 */
export function getPartyInviteLink(
  party?:
    | Partial<WatchPartyData>
    | {
        id?: string;
        roomCode?: string;
        customLink?: string;
        customCode?: string;
        settings?: Partial<WatchPartySettings>;
      }
    | null,
  inviteToken?: string | null
): string {
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isDevContainerHost =
    currentOrigin.includes('aistudio') ||
    currentOrigin.includes('google') ||
    currentOrigin.includes('run.app') ||
    currentOrigin.includes('cloudworkstations');

  const baseDomain = !currentOrigin || isDevContainerHost ? 'https://ultraplus.ai.studio' : currentOrigin;

  if (!party) return `${baseDomain}/#/watch-party`;

  const cleanToken = typeof inviteToken === 'string' ? inviteToken.trim() : '';

  // 1. Direct absolute custom link (only allow https/http schemes)
  const customLink = party.customLink || party.settings?.customLink;
  if (customLink && customLink.trim()) {
    const trimmed = customLink.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return cleanToken && !parsed.href.includes('invite=')
            ? `${parsed.href}${parsed.href.includes('?') ? '&' : '?'}invite=${encodeURIComponent(cleanToken)}`
            : parsed.href;
        }
      } catch {
        // Fall through to canonical code link
      }
    }
  }

  // 2. Canonical room code or fallback ID
  const code =
    ('roomCode' in party && party.roomCode ? party.roomCode : '') ||
    party.customCode ||
    party.settings?.customCode ||
    party.id ||
    '';

  const safeCode = encodeURIComponent(code.trim());
  const tokenQuery = cleanToken ? `?invite=${encodeURIComponent(cleanToken)}` : '';
  return `${baseDomain}/#/watch-party/${safeCode}${tokenQuery}`;
}

/**
 * Extracts a room code and optional invitation token from either a raw room code or a pasted invite URL.
 */
export function parseWatchPartyJoinInput(raw: string): { code: string; inviteToken?: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { code: '' };

  let code = trimmed;
  let inviteToken: string | undefined;

  try {
    const hashMatch = trimmed.match(/#\/?(?:watch-party|party)\/([a-zA-Z0-9_.-]+)(?:\?([^#\s]*))?/i);
    if (hashMatch) {
      code = decodeURIComponent(hashMatch[1]);
      if (hashMatch[2]) {
        const params = new URLSearchParams(hashMatch[2]);
        const tok = params.get('invite')?.trim();
        if (tok) inviteToken = tok;
      }
      return { code: code.trim(), inviteToken };
    }

    const pathMatch = trimmed.match(/\/(?:watch-party|party)\/([a-zA-Z0-9_.-]+)(?:\?([^#\s]*))?/i);
    if (pathMatch) {
      code = decodeURIComponent(pathMatch[1]);
      if (pathMatch[2]) {
        const params = new URLSearchParams(pathMatch[2]);
        const tok = params.get('invite')?.trim();
        if (tok) inviteToken = tok;
      }
      return { code: code.trim(), inviteToken };
    }
  } catch {
    // Fallback to raw trimmed code
  }

  return {
    code: code.replace(/[^a-zA-Z0-9_.-]/g, '').trim(),
    inviteToken
  };
}

