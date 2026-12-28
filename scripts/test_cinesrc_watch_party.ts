// Automated protocol, origin-security, drift-correction & factory tests for CineSRC Watch Party sync
import assert from 'node:assert/strict';
import {
  CineSRCWatchPartyAdapter,
  CINESRC_TRUSTED_ORIGIN
} from '../src/services/playback/CineSRCWatchPartyAdapter';
import {
  evaluateWatchPartyDrift,
  NormalisedPlayerEvent
} from '../src/services/playback/WatchPartyPlayerAdapter';
import {
  WATCH_PARTY_SUPPORTED_PROVIDERS,
  DEFAULT_WATCH_PARTY_PROVIDER_ID,
  isWatchPartySupportedProvider,
  createWatchPartyAdapter
} from '../src/services/playback/watchPartyAdapterFactory';
import { buildCineSRCPlayerUrl } from '../src/services/playback/CineSRCProgressAdapter';

interface SentMessage {
  payload: any;
  targetOrigin: string;
}

class MockEventTarget {
  private listeners = new Map<string, Set<(event: any) => void>>();
  addEventListener(type: string, cb: (event: any) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(cb);
  }
  removeEventListener(type: string, cb: (event: any) => void) {
    this.listeners.get(type)?.delete(cb);
  }
  dispatchMessage(event: { origin: string; source: any; data: any }) {
    this.listeners.get('message')?.forEach((cb) => cb(event));
  }
}

function createMockIframe() {
  const sent: SentMessage[] = [];
  const contentWindow = {
    postMessage(payload: any, targetOrigin: string) {
      sent.push({ payload, targetOrigin });
    }
  };
  const iframe = { contentWindow } as unknown as HTMLIFrameElement;
  return { iframe, contentWindow, sent };
}

// 1. Provider registry & default priority
assert.equal(DEFAULT_WATCH_PARTY_PROVIDER_ID, 'cinesrc');
assert.equal(WATCH_PARTY_SUPPORTED_PROVIDERS[0].id, 'cinesrc');
assert.equal(WATCH_PARTY_SUPPORTED_PROVIDERS[0].badge, 'Primary');
assert.equal(WATCH_PARTY_SUPPORTED_PROVIDERS[0].supported, true);
assert.equal(WATCH_PARTY_SUPPORTED_PROVIDERS[0].supportsEpisodeTransitions, true);
assert.equal(WATCH_PARTY_SUPPORTED_PROVIDERS[1].id, 'vidzen');
assert.equal(WATCH_PARTY_SUPPORTED_PROVIDERS[1].badge, 'Fallback');
assert.equal(WATCH_PARTY_SUPPORTED_PROVIDERS[1].supported, true);
assert.equal(isWatchPartySupportedProvider('cinesrc'), true);
assert.equal(isWatchPartySupportedProvider('vidzen'), true);
assert.equal(isWatchPartySupportedProvider('cinezo'), false);

// 2. Embed URL contract
const movieUrl = buildCineSRCPlayerUrl({
  tmdbId: 157336,
  type: 'movie',
  autoplay: true,
  disableContinuePrompt: true,
  resumeSeconds: 142
});
assert.ok(movieUrl.startsWith('https://cinesrc.st/embed/movie/157336'));
assert.ok(movieUrl.includes('continueprompt=false'));
assert.ok(movieUrl.includes('t=142'));

const tvUrl = buildCineSRCPlayerUrl({
  tmdbId: 1396,
  type: 'tv',
  seasonNumber: 2,
  episodeNumber: 5,
  autoplay: false,
  autonext: false,
  disableContinuePrompt: true
});
assert.ok(tvUrl.startsWith('https://cinesrc.st/embed/tv/1396?s=2&e=5'));
assert.ok(tvUrl.includes('autoplay=false'));
assert.ok(tvUrl.includes('autonext=false'));
assert.ok(tvUrl.includes('continueprompt=false'));

// 3. Origin & event.source strict validation + pending command queue flush on cinesrc:ready
{
  const target = new MockEventTarget();
  const { iframe, contentWindow, sent } = createMockIframe();
  const adapter = new CineSRCWatchPartyAdapter(iframe, { eventTarget: target as any });
  const received: NormalisedPlayerEvent[] = [];
  adapter.subscribe((e) => received.push(e));

  // Issue commands before ready -> must queue, not spam immediately
  adapter.seek(120);
  adapter.play();
  adapter.setVolume(0.7);
  adapter.setMuted(false);
  adapter.setPlaybackRate(1.04);
  assert.equal(sent.length, 0, 'Commands issued before cinesrc:ready must be queued');

  // Untrusted origin MUST be ignored
  target.dispatchMessage({
    origin: 'https://evil.example.com',
    source: contentWindow,
    data: { type: 'cinesrc:play', currentTime: 99 }
  });
  // Wrong www origin MUST be ignored (exact https://cinesrc.st required)
  target.dispatchMessage({
    origin: 'https://www.cinesrc.st',
    source: contentWindow,
    data: { type: 'cinesrc:play', currentTime: 99 }
  });
  // Wrong event.source MUST be ignored even with matching origin
  target.dispatchMessage({
    origin: CINESRC_TRUSTED_ORIGIN,
    source: { fake: true },
    data: { type: 'cinesrc:play', currentTime: 99 }
  });
  assert.equal(received.length, 0, 'Spoofed origin or source messages must be dropped');

  // Genuine cinesrc:ready flushes queued commands + queries status
  target.dispatchMessage({
    origin: CINESRC_TRUSTED_ORIGIN,
    source: contentWindow,
    data: { type: 'cinesrc:ready' }
  });
  assert.equal(adapter.isReady(), true);
  assert.equal(received[0].event, 'ready');
  assert.ok(sent.length >= 8, `Expected flushed commands + status getters, got ${sent.length}`);
  assert.ok(
    sent.every((m) => m.targetOrigin === 'https://cinesrc.st'),
    'Every outgoing message must target exact origin https://cinesrc.st'
  );
  const commandsSent = sent.map((m) => m.payload.command);
  for (const required of [
    'play',
    'seek',
    'getCurrentTime',
    'getDuration',
    'getPaused',
    'setVolume',
    'setMuted',
    'setPlaybackRate'
  ]) {
    assert.ok(commandsSent.includes(required), `Missing flushed/status command: ${required}`);
  }

  // Test pause command explicitly
  sent.length = 0;
  adapter.pause();
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].payload, { type: 'cinesrc:command', command: 'pause' });
  assert.equal(sent[0].targetOrigin, 'https://cinesrc.st');
  assert.equal(adapter.isWithinRemoteSyncWindow(), true, 'Remote pause must set echo suppression window');

  // Verify pause avoids jarring double-seek when timestamp is within 1.5s
  sent.length = 0;
  adapter.pause(120.8);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].payload.command, 'pause');

  // Verify play sends seek first when timestamp differs by > 1.5s
  sent.length = 0;
  adapter.play(250);
  assert.deepEqual(
    sent.map((m) => m.payload),
    [
      { type: 'cinesrc:command', command: 'seek', args: [250] },
      { type: 'cinesrc:command', command: 'play' }
    ]
  );

  // Verify all remaining incoming events normalize accurately
  const eventExpectations: Array<{ data: any; check: (e: NormalisedPlayerEvent) => void }> = [
    {
      data: { type: 'cinesrc:loadedmetadata', duration: 7200 },
      check: (e) => {
        assert.equal(e.event, 'loadedmetadata');
        assert.equal(e.duration, 7200);
      }
    },
    {
      data: { type: 'cinesrc:play', currentTime: 251 },
      check: (e) => {
        assert.equal(e.event, 'play');
        assert.equal(e.playing, true);
        assert.equal(e.currentTime, 251);
      }
    },
    {
      data: { type: 'cinesrc:pause', currentTime: 252 },
      check: (e) => {
        assert.equal(e.event, 'pause');
        assert.equal(e.playing, false);
        assert.equal(e.currentTime, 252);
      }
    },
    {
      data: { type: 'cinesrc:timeupdate', currentTime: 255, duration: 7200 },
      check: (e) => {
        assert.equal(e.event, 'timeupdate');
        assert.equal(e.currentTime, 255);
        assert.equal(e.duration, 7200);
      }
    },
    {
      data: { type: 'cinesrc:seeking', currentTime: 300 },
      check: (e) => {
        assert.equal(e.event, 'seeking');
        assert.equal(e.currentTime, 300);
      }
    },
    {
      data: { type: 'cinesrc:seeked', currentTime: 305 },
      check: (e) => {
        assert.equal(e.event, 'seeked');
        assert.equal(e.currentTime, 305);
      }
    },
    {
      data: { type: 'cinesrc:ended', currentTime: 7200 },
      check: (e) => {
        assert.equal(e.event, 'ended');
        assert.equal(e.playing, false);
      }
    },
    {
      data: {
        type: 'cinesrc:nextepisode',
        season: 3,
        episode: 7,
        internalNavigation: true,
        source: 'up-next'
      },
      check: (e) => {
        assert.equal(e.event, 'nextepisode');
        assert.equal(e.seasonNumber, 3);
        assert.equal(e.episodeNumber, 7);
        assert.equal(e.internalNavigation, true);
        assert.equal(e.source, 'up-next');
      }
    },
    {
      data: { type: 'cinesrc:error', error: 'Stream manifest failed' },
      check: (e) => {
        assert.equal(e.event, 'error');
        assert.equal(e.error, 'Stream manifest failed');
      }
    },
    {
      data: { type: 'cinesrc:response', command: 'getCurrentTime', result: 410.5 },
      check: (e) => {
        assert.equal(e.event, 'response');
        assert.equal(e.command, 'getCurrentTime');
        assert.equal(e.result, 410.5);
        assert.equal(e.currentTime, 410.5);
      }
    },
    {
      data: { type: 'cinesrc:response', command: 'getDuration', result: 5400 },
      check: (e) => {
        assert.equal(e.event, 'response');
        assert.equal(e.command, 'getDuration');
        assert.equal(e.duration, 5400);
      }
    },
    {
      data: { type: 'cinesrc:response', command: 'getPaused', result: true },
      check: (e) => {
        assert.equal(e.event, 'response');
        assert.equal(e.command, 'getPaused');
        assert.equal(e.result, true);
        assert.equal(e.playing, false);
      }
    }
  ];

  for (const exp of eventExpectations) {
    const before = received.length;
    target.dispatchMessage({
      origin: CINESRC_TRUSTED_ORIGIN,
      source: contentWindow,
      data: exp.data
    });
    assert.equal(received.length, before + 1, `Expected event for ${exp.data.type}`);
    exp.check(received[received.length - 1]);
  }

  // Cleanup check
  adapter.dispose();
  const afterDispose = received.length;
  target.dispatchMessage({
    origin: CINESRC_TRUSTED_ORIGIN,
    source: contentWindow,
    data: { type: 'cinesrc:play', currentTime: 500 }
  });
  assert.equal(received.length, afterDispose, 'Disposed adapter must not emit events');
}

// 4. Factory instantiation in browser-like global window
{
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = new MockEventTarget();
  try {
    const { iframe } = createMockIframe();
    const csAdapter = createWatchPartyAdapter('cinesrc', iframe);
    const vzAdapter = createWatchPartyAdapter('vidzen', iframe);
    const czAdapter = createWatchPartyAdapter('cinezo', iframe);
    assert.equal(csAdapter?.providerId, 'cinesrc');
    assert.equal(vzAdapter?.providerId, 'vidzen');
    assert.equal(czAdapter, null);
    csAdapter?.dispose();
    vzAdapter?.dispose();
  } finally {
    (globalThis as any).window = prevWindow;
  }
}

// 5. 3-tier drift correction verification
{
  // Tiny drift (< 0.6s) -> ignore
  const tiny = evaluateWatchPartyDrift({ targetTime: 100.4, localTime: 100.0, roomRate: 1, currentAppliedRate: 1 });
  assert.equal(tiny.action, 'none');
  assert.equal(tiny.recommendedRate, 1);

  // Moderate behind (+1.2s) -> speed up gently to 1.04x
  const behind = evaluateWatchPartyDrift({ targetTime: 101.2, localTime: 100.0, roomRate: 1, currentAppliedRate: 1 });
  assert.equal(behind.action, 'rate_adjust');
  assert.equal(behind.recommendedRate, 1.04);

  // Moderate ahead (-1.2s) -> slow down gently to 0.96x
  const ahead = evaluateWatchPartyDrift({ targetTime: 98.8, localTime: 100.0, roomRate: 1, currentAppliedRate: 1 });
  assert.equal(ahead.action, 'rate_adjust');
  assert.equal(ahead.recommendedRate, 0.96);

  // Converged back within 0.35s while rate was nudged -> reset cleanly to 1.0x
  const reset = evaluateWatchPartyDrift({ targetTime: 100.2, localTime: 100.0, roomRate: 1, currentAppliedRate: 1.04 });
  assert.equal(reset.action, 'rate_adjust');
  assert.equal(reset.recommendedRate, 1);

  // Substantial drift (>= 2.5s) -> hard seek & reset rate
  const large = evaluateWatchPartyDrift({ targetTime: 104.0, localTime: 100.0, roomRate: 1, currentAppliedRate: 1.04 });
  assert.equal(large.action, 'seek');
  assert.equal(large.targetTime, 104.0);
  assert.equal(large.recommendedRate, 1);

  // Provider without playbackRate support -> ignores moderate drift (no seek jitter)
  const noRate = evaluateWatchPartyDrift({
    targetTime: 101.2,
    localTime: 100.0,
    roomRate: 1,
    currentAppliedRate: 1,
    supportsRateAdjust: false
  });
  assert.equal(noRate.action, 'none');
}

console.log('PASS: CineSRC Watch Party protocol, security, factory & drift tests (all assertions passed)');
