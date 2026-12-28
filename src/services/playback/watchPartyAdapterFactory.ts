// ULTRA+ Watch Party Adapter Factory & Provider Capability Registry
import { WatchPartyPlayerAdapter, ProviderSyncCapabilities } from './WatchPartyPlayerAdapter';
import { CinesrcWatchPartyAdapter } from './CinesrcWatchPartyAdapter';
import { VidZenWatchPartyAdapter } from './VidZenWatchPartyAdapter';

export const WATCH_PARTY_SUPPORTED_PROVIDERS: ProviderSyncCapabilities[] = [
  {
    id: 'cinesrc', name: 'CineSRC', badge: 'Primary',
    desc: 'Primary Watch Party player using CineSRC documented postMessage events and commands, including TV episode transitions.',
    supported: true, supportsPlayPause: true, supportsSeek: true, supportsTimeUpdates: true,
    supportsDuration: true, supportsEpisodeTransitions: true, supportsPlayerCommands: true,
    verificationStatus: 'adapter_implemented_external_unverified'
  },
  {
    id: 'vidzen', name: 'VidZen', badge: 'Fallback',
    desc: 'Fallback Watch Party provider with a bidirectional postMessage adapter.',
    supported: true, supportsPlayPause: true, supportsSeek: true, supportsTimeUpdates: true,
    supportsDuration: true, supportsEpisodeTransitions: false, supportsPlayerCommands: true,
    verificationStatus: 'adapter_implemented_external_unverified'
  },
  {
    id: 'cinezo', name: 'Cinezo', badge: 'Solo Only',
    desc: 'Cinezo is available for solo ULTRA+ viewing, not synchronized Watch Party playback.',
    supported: false, supportsPlayPause: false, supportsSeek: false, supportsTimeUpdates: false,
    supportsDuration: false, supportsEpisodeTransitions: false, supportsPlayerCommands: false,
    verificationStatus: 'unsupported_for_watch_party'
  }
];

export function isWatchPartySupportedProvider(providerId?: string): boolean {
  if (!providerId) return false;
  const normalized = providerId.trim().toLowerCase();
  return normalized === 'cinesrc' || normalized === 'vidzen';
}

export function getWatchPartyProviderCapability(providerId?: string): ProviderSyncCapabilities | undefined {
  if (!providerId) return undefined;
  return WATCH_PARTY_SUPPORTED_PROVIDERS.find((provider) => provider.id === providerId.toLowerCase());
}

export function createWatchPartyAdapter(providerId: string, iframe: HTMLIFrameElement): WatchPartyPlayerAdapter | null {
  const normalized = (providerId || '').trim().toLowerCase();
  if (normalized === 'cinesrc') return new CinesrcWatchPartyAdapter(iframe);
  if (normalized === 'vidzen') return new VidZenWatchPartyAdapter(iframe);
  console.warn(`[WatchPartyAdapterFactory] Provider "${providerId}" is not enabled for synchronized Watch Party playback.`);
  return null;
}
