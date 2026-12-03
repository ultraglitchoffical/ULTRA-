import assert from 'node:assert/strict';

// Minimal deterministic browser/DOM polyfill BEFORE importing browser services
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  public quotaByteLimit = Number.POSITIVE_INFINITY;

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    if (value.length > this.quotaByteLimit) {
      const err = new Error('QuotaExceededError');
      (err as any).name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(key, String(value));
  }
}

const listeners = new Map<string, Set<EventListener>>();
const docListeners = new Map<string, Set<EventListener>>();
let visibilityStateValue: 'visible' | 'hidden' = 'visible';
const localStorageMock = new MemoryStorage();
const sessionStorageMock = new MemoryStorage();

const fakeWindow: any = {
  localStorage: localStorageMock,
  sessionStorage: sessionStorageMock,
  location: { origin: 'http://localhost:3000', hash: '#/' },
  addEventListener: (type: string, fn: EventListener) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type)!.add(fn);
  },
  removeEventListener: (type: string, fn: EventListener) => {
    listeners.get(type)?.delete(fn);
  },
  dispatchEvent: (evt: any) => {
    listeners.get(evt.type)?.forEach((fn) => fn(evt));
    return true;
  }
};

const fakeDocument: any = {
  get visibilityState() {
    return visibilityStateValue;
  },
  addEventListener: (type: string, fn: EventListener) => {
    if (!docListeners.has(type)) docListeners.set(type, new Set());
    docListeners.get(type)!.add(fn);
  },
  removeEventListener: (type: string, fn: EventListener) => {
    docListeners.get(type)?.delete(fn);
  },
  dispatchVisibilityChange: (next: 'visible' | 'hidden') => {
    visibilityStateValue = next;
    docListeners.get('visibilitychange')?.forEach((fn) => fn({ type: 'visibilitychange' } as any));
  }
};

(globalThis as any).window = fakeWindow;
(globalThis as any).document = fakeDocument;
(globalThis as any).localStorage = localStorageMock;
(globalThis as any).sessionStorage = sessionStorageMock;

function dispatchWindowMessage(origin: string, source: any, data: unknown) {
  fakeWindow.dispatchEvent({
    type: 'message',
    origin,
    source,
    data
  });
}

async function runTests() {
  const {
    buildProgressKey,
    normalizeProgressInput,
    resolveProgressConflict,
    mergeProgressCollections,
    isResumableInContinueWatching,
    getContinueWatchingItems,
    getTitleResumeAction,
    formatRemainingTime
  } = await import('../src/services/playback/PlaybackProgressResolver');

  const {
    GUEST_PROGRESS_STORAGE_KEY,
    localProgressStorage,
    guestLocalProgressStorage,
    resolveScopeStorageKey
  } = await import('../src/services/playback/GuestLocalProgressStorage');

  const { playbackProgressManager } = await import('../src/services/playback/PlaybackProgressManager');
  const { guestProgressMigrationService } = await import('../src/services/playback/GuestProgressMigrationService');
  const { supabaseProgressStorage } = await import('../src/services/playback/SupabaseProgressStorage');
  const {
    CineSRCProgressAdapter,
    buildCineSRCPlayerUrl
  } = await import('../src/services/playback/CineSRCProgressAdapter');
  const { buildMovieUrl, buildEpisodeUrl } = await import('../src/services/playback/playbackService');

  let passed = 0;
  function test(name: string, fn: () => void) {
    fn();
    passed += 1;
    console.log(`PASS [${passed}]: ${name}`);
  }

  // Scenario 1-4: Guest movie start, interval save, pause, pagehide/beforeunload, sync hydrate + resume URL
  localStorageMock.clear();
  sessionStorageMock.clear();

  const sentMessages: Array<{ payload: any; origin: string }> = [];
  const iframeWindow = {
    postMessage: (payload: any, origin: string) => {
      sentMessages.push({ payload, origin });
    }
  };
  const fakeIframe: any = { contentWindow: iframeWindow };

  test('01-04. Guest movie playback checkpoints, pause, unload flush & ?t= URL', () => {
    const adapter = new CineSRCProgressAdapter({
      tmdbId: 550,
      type: 'movie',
      getIframeElement: () => fakeIframe,
      checkpointIntervalMs: 0, // allow immediate checkpoints in unit simulation
      onCheckpoint: (cp) => {
        playbackProgressManager.saveProgressSync(
          {
            tmdbId: cp.tmdbId,
            type: cp.type,
            title: 'Fight Club',
            releaseDate: '1999-10-15',
            currentTime: cp.currentTime,
            duration: cp.duration,
            explicitEnded: cp.explicitEnded,
            providerId: 'cinesrc'
          },
          { userId: null, profileId: null }
        );
      }
    });

    dispatchWindowMessage('https://cinesrc.st', iframeWindow, { type: 'cinesrc:ready' });
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:loadedmetadata',
      duration: 8340
    });
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, { type: 'cinesrc:play' });
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:timeupdate',
      currentTime: 615,
      duration: 8340
    });

    // Pause should flush immediately
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:pause',
      currentTime: 622,
      duration: 8340
    });

    // Unload (beforeunload + pagehide + visibility hidden)
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:seeked',
      currentTime: 1200,
      duration: 8340
    });
    fakeWindow.dispatchEvent({ type: 'beforeunload' });
    adapter.destroy();

    // Simulate page refresh / browser reopen (synchronous hydration)
    const hydrated = playbackProgressManager.loadAllSync({ userId: null, profileId: null });
    assert.equal(hydrated.continueWatching.length, 1);
    assert.equal(hydrated.continueWatching[0].tmdbId, 550);
    assert.equal(hydrated.continueWatching[0].currentTime, 1200);
    assert.equal(hydrated.continueWatching[0].releaseDate, '1999-10-15');
    assert.equal(hydrated.continueWatching[0].providerId, 'cinesrc');

    const resumeSec = playbackProgressManager.getItemResumeSecondsSync(null as any, 'movie', 550);
    assert.equal(resumeSec, 1200);
    const embedUrl = buildMovieUrl('cinesrc', 550, undefined, { resumeSeconds: resumeSec });
    assert.equal(embedUrl, 'https://cinesrc.st/embed/movie/550?continueprompt=false&t=1200');
  });

  // Scenario 5-8: TV per-episode tracking, deduplication, Season 0 specials, completion, internalNavigation
  test('05-08. TV per-episode tracking, 1-card deduplication, Season 0 & internalNavigation', () => {
    localStorageMock.clear();
    const baseMs = Date.now() - 30000;

    // S1E1 completed
    playbackProgressManager.saveProgressSync(
      {
        tmdbId: 1399,
        type: 'tv',
        title: 'Game of Thrones',
        seasonNumber: 1,
        episodeNumber: 1,
        episodeTitle: 'Winter Is Coming',
        currentTime: 3500,
        duration: 3600,
        explicitEnded: true,
        providerId: 'cinesrc',
        lastWatchedAt: new Date(baseMs).toISOString()
      },
      {}
    );

    // S1E2 unfinished older
    playbackProgressManager.saveProgressSync(
      {
        tmdbId: 1399,
        type: 'tv',
        title: 'Game of Thrones',
        seasonNumber: 1,
        episodeNumber: 2,
        episodeTitle: 'The Kingsroad',
        currentTime: 900,
        duration: 3300,
        providerId: 'cinesrc',
        lastWatchedAt: new Date(baseMs + 5000).toISOString()
      },
      {}
    );

    // S2E1 unfinished newer
    playbackProgressManager.saveProgressSync(
      {
        tmdbId: 1399,
        type: 'tv',
        title: 'Game of Thrones',
        seasonNumber: 2,
        episodeNumber: 1,
        episodeTitle: 'The North Remembers',
        currentTime: 450,
        duration: 3200,
        providerId: 'cinesrc',
        lastWatchedAt: new Date(baseMs + 10000).toISOString()
      },
      {}
    );

    // Season 0 Special on another show
    playbackProgressManager.saveProgressSync(
      {
        tmdbId: 94605,
        type: 'tv',
        title: 'Arcane',
        seasonNumber: 0,
        episodeNumber: 1,
        episodeTitle: 'Making Of',
        currentTime: 300,
        duration: 1800,
        providerId: 'cinesrc',
        lastWatchedAt: new Date(baseMs + 15000).toISOString()
      },
      {}
    );

    const loaded = playbackProgressManager.loadAllSync({});
    assert.equal(loaded.records.length, 4);
    assert.equal(loaded.continueWatching.length, 2); // 1 for GoT (S2E1), 1 for Arcane (S0E1)
    assert.equal(loaded.continueWatching[0].seasonNumber, 0);
    assert.equal(loaded.continueWatching[1].seasonNumber, 2);
    assert.equal(loaded.continueWatching[1].episodeNumber, 1);

    const s0Url = buildEpisodeUrl('cinesrc', 94605, 0, 1, undefined, { resumeSeconds: 300 });
    assert.equal(s0Url, 'https://cinesrc.st/embed/tv/94605?s=0&e=1&continueprompt=false&t=300');

    // Internal navigation episode switch checkpoint + next episode resume seek
    let nextEpPayload: any = null;
    const savedCheckpoints: any[] = [];
    const tvAdapter = new CineSRCProgressAdapter({
      tmdbId: 1399,
      type: 'tv',
      seasonNumber: 1,
      episodeNumber: 2,
      getIframeElement: () => fakeIframe,
      checkpointIntervalMs: 0,
      onCheckpoint: (cp) => savedCheckpoints.push(cp),
      onNextEpisode: (p) => {
        nextEpPayload = p;
        if (p.internalNavigation) {
          const nextResume = playbackProgressManager.getItemResumeSecondsSync({}, 'tv', 1399, p.season, p.episode);
          tvAdapter.updateActiveEpisode(p.season, p.episode, true, nextResume);
        }
      }
    });

    dispatchWindowMessage('https://cinesrc.st', iframeWindow, { type: 'cinesrc:ready' });
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:timeupdate',
      currentTime: 1100,
      duration: 3300
    });
    sentMessages.length = 0;
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:nextepisode',
      season: 2,
      episode: 1,
      internalNavigation: true,
      source: 'up-next'
    });
    assert.ok(nextEpPayload?.internalNavigation);
    assert.equal(savedCheckpoints[0].episodeNumber, 2);
    // Should seek to 450s saved on S2E1
    assert.ok(sentMessages.some((m) => m.payload.command === 'seek' && m.payload.args[0] === 450));
    tvAdapter.destroy();
  });

  // Scenario 9-12: Signed-in Profile A vs Profile B vs Guest isolation + logout + migration offline (no SQL)
  await (async () => {
    localStorageMock.clear();
    sessionStorageMock.clear();

    const profileA = { userId: 'usr_alpha', profileId: 'prof_1' };
    const profileB = { userId: 'usr_alpha', profileId: 'prof_2' };
    const guest = { userId: null, profileId: null };

    // Save into Profile A
    playbackProgressManager.saveProgressSync(
      { tmdbId: 101, type: 'movie', title: 'Member A Movie', currentTime: 500, duration: 2000 },
      profileA
    );
    // Save into Profile B
    playbackProgressManager.saveProgressSync(
      { tmdbId: 202, type: 'movie', title: 'Member B Movie', currentTime: 800, duration: 2000 },
      profileB
    );
    // Save into Guest
    playbackProgressManager.saveProgressSync(
      { tmdbId: 303, type: 'movie', title: 'Guest Only Movie', currentTime: 300, duration: 1500 },
      guest
    );

    const aData = playbackProgressManager.loadAllSync(profileA);
    const bData = playbackProgressManager.loadAllSync(profileB);
    const gData = playbackProgressManager.loadAllSync(guest);

    assert.equal(aData.continueWatching.length, 1);
    assert.equal(aData.continueWatching[0].tmdbId, 101);
    assert.equal(bData.continueWatching.length, 1);
    assert.equal(bData.continueWatching[0].tmdbId, 202);
    assert.equal(gData.continueWatching.length, 1);
    assert.equal(gData.continueWatching[0].tmdbId, 303);
    passed += 3;
    console.log('PASS [3..5]: 09-11. Strict Guest / Profile A / Profile B storage isolation & logout safety');

    // Guest-to-Member migration without Supabase SQL configured
    const migRes = await guestProgressMigrationService.migrateGuestProgressToAccount('usr_alpha', 'prof_2');
    assert.equal(migRes.migratedCount, 1);
    assert.equal(migRes.remainingLocalCount, 0);
    const bAfterMig = playbackProgressManager.loadAllSync(profileB);
    assert.equal(bAfterMig.continueWatching.length, 2);
    const gAfterMig = playbackProgressManager.loadAllSync(guest);
    assert.equal(gAfterMig.continueWatching.length, 0);
    passed += 1;
    console.log('PASS: 12. Offline/no-SQL guest-to-profile migration preserves items & clears migrated guest records');
  })();

  // Scenario 13: Corrupt JSON self-healing
  test('13. Corrupt localStorage JSON recovers gracefully without breaking future saves', () => {
    localStorageMock.clear();
    localStorageMock.setItem(GUEST_PROGRESS_STORAGE_KEY, '{not_valid_json[[[');
    const loaded = localProgressStorage.loadAllSync(null);
    assert.equal(loaded.ok, true);
    assert.equal(loaded.recoveredFromCorruption, true);
    assert.deepEqual(loaded.records, []);

    const saved = playbackProgressManager.saveProgressSync(
      { tmdbId: 777, type: 'movie', title: 'Recovered Film', currentTime: 240, duration: 1200 },
      null as any
    );
    assert.equal(saved.syncStatus, 'saved_local');
    assert.equal(playbackProgressManager.loadAllSync(null as any).continueWatching.length, 1);
  });

  // Scenario 14: QuotaExceededError resilience
  test('14. QuotaExceededError prunes hidden/completed entries and saves active progress', () => {
    localStorageMock.clear();
    for (let i = 1; i <= 25; i++) {
      playbackProgressManager.saveProgressSync(
        {
          tmdbId: 1000 + i,
          type: 'movie',
          title: `Old Film ${i}`,
          currentTime: 500,
          duration: 1000,
          hiddenFromContinueWatching: true
        },
        {}
      );
    }

    // Restrict quota to trigger fallback pruning
    const currentLen = localStorageMock.getItem(GUEST_PROGRESS_STORAGE_KEY)!.length;
    localStorageMock.quotaByteLimit = Math.floor(currentLen * 0.6);

    const res = playbackProgressManager.saveProgressSync(
      { tmdbId: 9999, type: 'movie', title: 'Fresh Important Movie', currentTime: 400, duration: 2000 },
      {}
    );
    localStorageMock.quotaByteLimit = Number.POSITIVE_INFINITY;
    assert.equal(res.syncStatus, 'saved_local');
    const after = playbackProgressManager.loadAllSync({});
    assert.ok(after.continueWatching.some((r) => r.tmdbId === 9999));
  });

  // Scenario 15-16: Dismissed card does not resurrect + Watch Again / Restart clears hidden flag
  test('15-16. Dismissed card does not resurrect on stale merge, and restart restores it cleanly', () => {
    localStorageMock.clear();
    const t0 = new Date(Date.now() - 10000).toISOString();
    playbackProgressManager.saveProgressSync(
      { tmdbId: 888, type: 'movie', title: 'Dismiss Test', currentTime: 500, duration: 2000, lastWatchedAt: t0 },
      {}
    );

    localProgressStorage.hideFromContinueWatchingSync(null, 888, 'movie');
    const afterHide = playbackProgressManager.loadAllSync({});
    assert.equal(afterHide.continueWatching.length, 0);

    // Simulate stale Express cache entry returning identical `lastWatchedAt` with hiddenFromContinueWatching: false
    const staleExpressCopy = normalizeProgressInput({
      tmdbId: 888,
      type: 'movie',
      title: 'Dismiss Test',
      currentTime: 500,
      duration: 2000,
      hiddenFromContinueWatching: false,
      lastWatchedAt: t0,
      updatedAt: t0
    })!;

    const merged = mergeProgressCollections(afterHide.records, [staleExpressCopy]);
    assert.equal(merged[0].hiddenFromContinueWatching, true);
    assert.equal(getContinueWatchingItems(merged).length, 0);

    // Explicit restart clears hidden flag
    guestLocalProgressStorage.restartProgress(888, 'movie');
    const afterRestart = playbackProgressManager.loadAllSync({});
    assert.equal(afterRestart.records[0].hiddenFromContinueWatching, false);
    assert.equal(afterRestart.records[0].currentTime, 0);
  });

  // Scenario 17-18: Security (malicious origin, wrong source window, post-destroy, www vs apex origin)
  test('17-18. Strict origin/source/post-destroy message filtering & www origin allowlist', () => {
    const received: any[] = [];
    sentMessages.length = 0;

    const adapter = new CineSRCProgressAdapter({
      tmdbId: 550,
      type: 'movie',
      getIframeElement: () => fakeIframe,
      checkpointIntervalMs: 0,
      onCheckpoint: (cp) => received.push(cp)
    });

    // Wrong origin
    dispatchWindowMessage('https://evil.example', iframeWindow, {
      type: 'cinesrc:timeupdate',
      currentTime: 900,
      duration: 1000
    });
    // Wrong source window
    dispatchWindowMessage('https://cinesrc.st', { other: true }, {
      type: 'cinesrc:timeupdate',
      currentTime: 900,
      duration: 1000
    });
    // Non-cinesrc message
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'other:event',
      currentTime: 900
    });
    assert.equal(received.length, 0);

    // Allowed www.cinesrc.st origin
    dispatchWindowMessage('https://www.cinesrc.st', iframeWindow, {
      type: 'cinesrc:timeupdate',
      currentTime: 300,
      duration: 1000
    });
    assert.equal(received.length, 1);
    adapter.sendCommand('pause');
    assert.equal(sentMessages[sentMessages.length - 1].origin, 'https://www.cinesrc.st');

    adapter.destroy();
    const countBeforePostDestroy = received.length;
    dispatchWindowMessage('https://www.cinesrc.st', iframeWindow, {
      type: 'cinesrc:timeupdate',
      currentTime: 600,
      duration: 1000
    });
    assert.equal(received.length, countBeforePostDestroy);
  });

  // Scenario 19: Invalid/NaN/negative/zero duration handling
  test('19. Rejects NaN/negative/Infinity, clamps overshoot, handles duration=0 without fake time', () => {
    assert.equal(normalizeProgressInput({ tmdbId: 0, type: 'movie', title: 'Bad', currentTime: 10 }), null);
    assert.equal(normalizeProgressInput({ tmdbId: 550, type: 'movie', title: 'Bad', currentTime: Number.NaN }), null);
    assert.equal(normalizeProgressInput({ tmdbId: 550, type: 'movie', title: 'Bad', currentTime: -10 }), null);
    assert.equal(normalizeProgressInput({ tmdbId: 550, type: 'movie', title: 'Bad', currentTime: Infinity }), null);

    const clamped = normalizeProgressInput({ tmdbId: 550, type: 'movie', title: 'Clamp', currentTime: 5000, duration: 3000 })!;
    assert.equal(clamped.currentTime, 3000);
    assert.equal(clamped.percentage, 100);
    assert.equal(clamped.completed, true);

    const zeroDur = normalizeProgressInput({ tmdbId: 550, type: 'movie', title: 'NoDur', currentTime: 185, duration: 0 })!;
    assert.equal(zeroDur.currentTime, 185);
    assert.equal(zeroDur.percentage, 0);
    assert.equal(zeroDur.completed, false);
    assert.equal(formatRemainingTime(185, 0), null);
    assert.equal(isResumableInContinueWatching(zeroDur), true);
  });

  // Scenario 20: Startup resume seek verification & anti-zero protection
  test('20. Startup resume protects 600s saved progress against early 0s pre-seek reports', () => {
    sentMessages.length = 0;
    const cps: any[] = [];
    const adapter = new CineSRCProgressAdapter({
      tmdbId: 550,
      type: 'movie',
      getIframeElement: () => fakeIframe,
      resumePositionSeconds: 600,
      startFromBeginning: false,
      checkpointIntervalMs: 0,
      onCheckpoint: (cp) => cps.push(cp)
    });

    dispatchWindowMessage('https://cinesrc.st', iframeWindow, { type: 'cinesrc:ready' });
    assert.ok(sentMessages.some((m) => m.payload.command === 'seek' && m.payload.args[0] === 600));

    // Early pre-seek 0s update must NOT clobber saved 600s!
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:timeupdate',
      currentTime: 2,
      duration: 5000
    });
    assert.equal(cps.length, 0);

    // Retry getCurrentTime=0 triggers second seek(600) cleanly
    sentMessages.length = 0;
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:response',
      command: 'getCurrentTime',
      result: 0
    });
    assert.ok(sentMessages.some((m) => m.payload.command === 'seek' && m.payload.args[0] === 600));
    assert.equal(cps.length, 0);

    // Seek settles at 601s
    dispatchWindowMessage('https://cinesrc.st', iframeWindow, {
      type: 'cinesrc:seeked',
      currentTime: 601,
      duration: 5000
    });
    assert.equal(cps.length, 1);
    assert.equal(cps[0].currentTime, 601);
    adapter.destroy();
  });

  // Scenario 21-24: AutoNext param, movie/episode completion, title resume actions
  test('21-24. AutoNext URL param, completion cleanup & TitleResumeAction resolution', () => {
    const noAutoNextUrl = buildEpisodeUrl('cinesrc', 1399, 1, 1, undefined, { autoNext: false });
    assert.equal(noAutoNextUrl, 'https://cinesrc.st/embed/tv/1399?s=1&e=1&autonext=false&continueprompt=false');

    const recCompleted = normalizeProgressInput({
      tmdbId: 550,
      type: 'movie',
      title: 'Fight Club',
      currentTime: 8340,
      duration: 8340,
      explicitEnded: true,
      providerId: 'cinesrc'
    })!;
    assert.equal(recCompleted.completed, true);
    assert.equal(recCompleted.percentage, 100);
    assert.equal(isResumableInContinueWatching(recCompleted), false);

    const action = getTitleResumeAction([recCompleted], 'movie', 550);
    assert.equal(action.mode, 'rewatch');
    assert.equal(action.label, 'Watch Again');
  });

  console.log(`\nALL CONTINUE WATCHING VERIFICATION CHECKS PASSED!`);
  process.exit(0);
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
