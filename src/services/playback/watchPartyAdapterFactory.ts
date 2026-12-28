// ULTRA+ Watch Party Adapter Factory & Honest Provider Capability Registry

import { WatchPartyPlayerAdapter, ProviderSyncCapabilities } from './WatchPartyPlayerAdapter';
import { CineSRCWatchPartyAdapter } from './CineSRCWatchPartyAdapter';
import { VidZenWatchPartyAdapter } from './VidZenWatchPartyAdapter';

export const DEFAULT_WATCH_PARTY_PROVIDER_ID = 'cinesrc' as const;

export const WATCH_PARTY_SUPPORTED_PROVIDERS: ProviderSyncCapabilities[] = [
  {
    id: 'cinesrc',
    name: 'CineSRC',
    badge: 'Primary',
    desc: 'Default Watch Party sync provider. Bidirectional cinesrc:command & cinesrc:* postMessage sync including TV episode transitions.',
    supported: true,
    supportsPlayPause: true,
    supportsSeek: true,
    supportsTimeUpdates: true,
    supportsDuration: true,
    supportsEpisodeTransitions: true,
    supportsPlayerCommands: true,
    verificationStatus: 'adapter_implemented_external_unverified'
  },
  {
    id: 'vidzen',
    name: 'VidZen',
    badge: 'Fallback',
    desc: 'Secondary fallback Watch Party sync provider for https://vidzen.fun rooms and host-switched fallback playback.',
    supported: true,
    supportsPlayPause: true,
    supportsSeek: true,
    supportsTimeUpdates: true,
    supportsDuration: true,
    supportsEpisodeTransitions: false,
    supportsPlayerCommands: true,
    verificationStatus: 'adapter_implemented_external_unverified'
  },
  {
    id: 'cinezo',
    name: 'Cinezo',
    badge: 'Solo Only',
    desc: 'Cinezo is available for solo viewing, not synchronized multi-user Watch Party playback.',
    supported: false,
    supportsPlayPause: false,
    supportsSeek: false,
    supportsTimeUpdates: false,
    supportsDuration: false,
    supportsEpisodeTransitions: false,
    supportsPlayerCommands: false,
    verificationStatus: 'unsupported_for_watch_party'
  }
];

export function isWatchPartySupportedProvider(providerId?: string): boolean {
  if (!providerId) return false;
  const p = providerId.trim().toLowerCase();
  return p === 'cinesrc' || p === 'vidzen';
}

export function getWatchPartyProviderCapability(providerId?: string): ProviderSyncCapabilities | undefined {
  if (!providerId) return undefined;
  const normalized = providerId.trim().toLowerCase();
  return WATCH_PARTY_SUPPORTED_PROVIDERS.find((p) => p.id === normalized);
}

export function createWatchPartyAdapter(
  providerId: string,
  iframe: HTMLIFrameElement
): WatchPartyPlayerAdapter | null {
  const normalized = (providerId || '').trim().toLowerCase();

  if (normalized === 'cinesrc') {
    return new CineSRCWatchPartyAdapter(iframe);
  }

  if (normalized === 'vidzen') {
    return new VidZenWatchPartyAdapter(iframe);
  }

  console.warn(`[WatchPartyAdapterFactory] Provider "${providerId}" is not enabled for synchronized Watch Party playback.`);
  return null;
}
