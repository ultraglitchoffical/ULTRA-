// ULTRA+ Watch Party Adapter Factory & Honest Provider Capability Registry

import { WatchPartyPlayerAdapter, ProviderSyncCapabilities } from './WatchPartyPlayerAdapter';
import { VidZenWatchPartyAdapter } from './VidZenWatchPartyAdapter';
import { MoviesApiWatchPartyAdapter } from './MoviesApiWatchPartyAdapter';

export const WATCH_PARTY_SUPPORTED_PROVIDERS: ProviderSyncCapabilities[] = [
  {
    id: 'vidzen',
    name: 'VidZen',
    badge: 'Sync Adapter',
    desc: 'Bidirectional play/pause/seek/status postMessage adapter implemented for https://vidzen.fun (external runtime behavior verified per session).',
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
    id: 'moviesapi',
    name: 'MoviesAPI.to',
    badge: 'Sync Adapter',
    desc: 'Bidirectional play/pause/seek/status postMessage adapter implemented for https://moviesapi.to (external runtime behavior verified per session).',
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
    id: 'cinesrc',
    name: 'Cinesrc',
    badge: 'Solo / CW Only',
    desc: 'Cinesrc supports Continue Watching progress tracking, not multi-user Watch Party room synchronization.',
    supported: false,
    supportsPlayPause: false,
    supportsSeek: false,
    supportsTimeUpdates: true,
    supportsDuration: true,
    supportsEpisodeTransitions: true,
    supportsPlayerCommands: false,
    verificationStatus: 'continue_watching_only_not_watch_party_verified'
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
  const p = providerId.toLowerCase();
  return p === 'vidzen' || p === 'moviesapi';
}

export function getWatchPartyProviderCapability(providerId?: string): ProviderSyncCapabilities | undefined {
  if (!providerId) return undefined;
  const normalized = providerId.toLowerCase();
  return WATCH_PARTY_SUPPORTED_PROVIDERS.find((p) => p.id === normalized);
}

export function createWatchPartyAdapter(
  providerId: string,
  iframe: HTMLIFrameElement
): WatchPartyPlayerAdapter | null {
  const normalized = (providerId || '').toLowerCase();

  if (normalized === 'vidzen') {
    return new VidZenWatchPartyAdapter(iframe);
  }
  if (normalized === 'moviesapi') {
    return new MoviesApiWatchPartyAdapter(iframe);
  }

  console.warn(`[WatchPartyAdapterFactory] Provider "${providerId}" is not enabled for synchronized Watch Party playback.`);
  return null;
}
