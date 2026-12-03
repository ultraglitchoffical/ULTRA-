import { WatchPartyData, WatchPartySettings } from '../types/watchParty';

/**
 * Generates a clean, shareable Watch Party invite link.
 * Guarantees custom link / alias support and prevents Google AI Studio / dev container URLs from being exposed.
 */
export function getPartyInviteLink(
  party?: Partial<WatchPartyData> | { id?: string; customLink?: string; customCode?: string; settings?: Partial<WatchPartySettings> } | null
): string {
  if (!party) return 'https://ultraplus.ai.studio/#party/';

  // 1. Direct custom link
  const customLink = party.customLink || party.settings?.customLink;
  if (customLink && customLink.trim()) {
    const trimmed = customLink.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    return `https://${trimmed}`;
  }

  // 2. Custom code or fallback party ID
  const code = party.customCode || party.settings?.customCode || party.id || '';

  // 3. Clean domain evaluation
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isDevContainerHost =
    currentOrigin.includes('aistudio') ||
    currentOrigin.includes('google') ||
    currentOrigin.includes('run.app') ||
    currentOrigin.includes('cloudworkstations');

  // Canonical ultraplus.ai.studio domain for sharing
  const baseDomain = isDevContainerHost ? 'https://ultraplus.ai.studio' : currentOrigin;

  return `${baseDomain}/#party/${code}`;
}
