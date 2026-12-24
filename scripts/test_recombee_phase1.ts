/**
 * Offline Verification Harness for ULTRA+ Recombee Integration — Phase 1
 *
 * Tests all local logic & HTTP wire contracts without calling live TMDB, Supabase, or Recombee:
 *  1. HMAC-SHA1 signing matches Node crypto reference implementation & never leaks secrets.
 *  2. Region host & database ID validation (SSRF / allowlist protection).
 *  3. Stable item ID validation & strict rejection of negative Jikan IDs.
 *  4. Anime detection parity (anime movie, anime series, western animation, live-action JP).
 *  5. US MPA & TV Parental Guidelines age-band mapping parity.
 *  6. Minimal property schema enforcement (NO overviews, cast, image URLs, or personal user data).
 *  7. Deduplication across 3,000 / 2,000 / 750 / 750 buckets (anime never double-counted).
 *  8. Deterministic SHA-256 sourceHash & change detection.
 *  9. Stratified 50-item test_import sample cap.
 * 10. RecombeeClient retries (429/503), timeout handling, schema ensure, batch upsert, & quota-exceeded stop.
 * 11. Safe error sanitization (privateToken, databaseId, hmac_sign redacted).
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  RecombeeClient,
  RecombeeApiError,
  assertValidCatalogItemId,
  computeRecombeeHmacSha1,
  formatCatalogItemIdForPath,
  isQuotaExceededError,
  validateRecombeeDatabaseId,
  validateRecombeeHost,
} from '../supabase/functions/_shared/recombeeClient.ts';
import {
  DEFAULT_PHASE1_TARGETS,
  RECOMBEE_CATALOG_SCHEMA,
  buildCatalogItemId,
  classifyAnimeAndBucket,
  formatUtcRfc3339Seconds,
  mapTmdbToRecombeeItem,
  mapUsCertificationToAgeBand,
  selectDeduplicatedBuckets,
  selectStratifiedSample,
  validateCatalogValuesAgainstSchema,
  type TmdbRawItem,
} from '../supabase/functions/_shared/tmdbCatalogMapper.ts';

let passed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const FORBIDDEN_FIELDS = [
  'overview',
  'poster_path',
  'posterPath',
  'backdrop_path',
  'backdropPath',
  'cast',
  'credits',
  'userId',
  'user_id',
  'profileId',
  'profile_id',
  'email',
  'watchHistory',
  'rating',
  'favorite',
];

async function run() {
  // 1. HMAC-SHA1 matches Node crypto reference
  await test('HMAC-SHA1 signing matches Node crypto reference', async () => {
    const token = 'test-private-token-not-real';
    const uri = '/ultraplus-test/items/list/?count=10&hmac_timestamp=1700000000';
    const actual = await computeRecombeeHmacSha1(token, uri);
    const expected = crypto.createHmac('sha1', token).update(uri).digest('hex');
    assert.equal(actual, expected);
    assert.match(actual, /^[0-9a-f]{40}$/);
  });

  // 2. Host & DB ID validation
  await test('Region host allowlist rejects arbitrary hosts and accepts EU-West', () => {
    assert.equal(validateRecombeeHost('rapi-eu-west.recombee.com'), 'rapi-eu-west.recombee.com');
    assert.equal(validateRecombeeHost('https://RAPI-EU-WEST.recombee.com/'), 'rapi-eu-west.recombee.com');
    assert.throws(() => validateRecombeeHost('evil.example.com'));
    assert.throws(() => validateRecombeeHost('169.254.169.254'));
    assert.equal(validateRecombeeDatabaseId('ultra-plus-prod'), 'ultra-plus-prod');
    assert.throws(() => validateRecombeeDatabaseId('../admin'));
    assert.throws(() => validateRecombeeDatabaseId('db with spaces'));
  });

  // 3. Item ID validation & negative Jikan rejection
  await test('Item IDs validate tmdb:{movie|tv}:{id} and reject negative Jikan IDs', () => {
    assert.equal(buildCatalogItemId('movie', 550), 'tmdb:movie:550');
    assert.equal(buildCatalogItemId('tv', 1399), 'tmdb:tv:1399');
    assert.equal(assertValidCatalogItemId('tmdb:movie:12345'), 'tmdb:movie:12345');
    assert.throws(() => buildCatalogItemId('movie', -12345));
    assert.throws(() => buildCatalogItemId('tv', 0));
    assert.throws(() => buildCatalogItemId('movie', 12.5));
    assert.throws(() => assertValidCatalogItemId('jikan:anime:1'));
    assert.throws(() => assertValidCatalogItemId('tmdb:movie:-5'));
    assert.throws(() => assertValidCatalogItemId('tmdb:movie:0'));
  });

  // 4. Anime detection parity
  await test('Anime detection classifies anime, western animation, and live-action JP accurately', () => {
    const animeMovie: TmdbRawItem = {
      id: 129,
      title: 'Spirited Away',
      genre_ids: [16, 10751, 14],
      original_language: 'ja',
      production_countries: [{ iso_3166_1: 'JP' }],
      production_companies: [{ name: 'Studio Ghibli', origin_country: 'JP' }],
    };
    assert.deepEqual(
      {
        isAnime: classifyAnimeAndBucket(animeMovie, 'movie').isAnime,
        bucket: classifyAnimeAndBucket(animeMovie, 'movie').formatBucket,
      },
      { isAnime: true, bucket: 'anime_movie' },
    );

    const animeSeries: TmdbRawItem = {
      id: 1429,
      name: 'Attack on Titan',
      genre_ids: [16, 10765, 10759],
      original_language: 'ja',
      origin_country: ['JP'],
      production_companies: [{ name: 'WIT STUDIO', origin_country: 'JP' }],
    };
    assert.deepEqual(
      {
        isAnime: classifyAnimeAndBucket(animeSeries, 'tv').isAnime,
        bucket: classifyAnimeAndBucket(animeSeries, 'tv').formatBucket,
      },
      { isAnime: true, bucket: 'anime_series' },
    );

    const westernAnim: TmdbRawItem = {
      id: 862,
      title: 'Toy Story',
      genre_ids: [16, 10751, 35],
      original_language: 'en',
      production_countries: [{ iso_3166_1: 'US' }],
      production_companies: [{ name: 'Pixar', origin_country: 'US' }],
    };
    assert.deepEqual(
      {
        isAnime: classifyAnimeAndBucket(westernAnim, 'movie').isAnime,
        bucket: classifyAnimeAndBucket(westernAnim, 'movie').formatBucket,
      },
      { isAnime: false, bucket: 'western_animation' },
    );

    const liveActionJp: TmdbRawItem = {
      id: 940721,
      title: 'Godzilla Minus One',
      genre_ids: [878, 27, 28],
      original_language: 'ja',
      production_countries: [{ iso_3166_1: 'JP' }],
    };
    assert.deepEqual(
      {
        isAnime: classifyAnimeAndBucket(liveActionJp, 'movie').isAnime,
        bucket: classifyAnimeAndBucket(liveActionJp, 'movie').formatBucket,
      },
      { isAnime: false, bucket: 'live_action_movie' },
    );
  });

  // 5. US age-band mapping parity
  await test('US MPA and TV Parental Guidelines map identically to regionMappings.ts', () => {
    assert.equal(mapUsCertificationToAgeBand('movie', 'G'), 'All');
    assert.equal(mapUsCertificationToAgeBand('movie', 'PG'), '7+');
    assert.equal(mapUsCertificationToAgeBand('movie', 'PG-13'), '13+');
    assert.equal(mapUsCertificationToAgeBand('movie', 'R'), '18+');
    assert.equal(mapUsCertificationToAgeBand('movie', 'NC-17'), '18+');
    assert.equal(mapUsCertificationToAgeBand('movie', 'NR'), 'unknown');
    assert.equal(mapUsCertificationToAgeBand('movie', ''), 'unknown');

    assert.equal(mapUsCertificationToAgeBand('tv', 'TV-Y'), 'All');
    assert.equal(mapUsCertificationToAgeBand('tv', 'TV-G'), 'All');
    assert.equal(mapUsCertificationToAgeBand('tv', 'TV-Y7-FV'), '7+');
    assert.equal(mapUsCertificationToAgeBand('tv', 'TV-PG'), '7+');
    assert.equal(mapUsCertificationToAgeBand('tv', 'TV-14'), '16+');
    assert.equal(mapUsCertificationToAgeBand('tv', 'TV-MA'), '18+');
    assert.equal(mapUsCertificationToAgeBand('tv', 'UNRATED'), 'unknown');
  });

  // 6. Minimal schema + zero forbidden fields + deterministic SHA-256 hash
  await test('Mapped item contains only agreed minimal metadata and deterministic sourceHash', async () => {
    const raw: TmdbRawItem & Record<string, unknown> = {
      id: 550,
      title: 'Fight Club',
      original_title: 'Fight Club',
      overview: 'Should never be sent',
      poster_path: '/should_never_be_sent.jpg',
      backdrop_path: '/should_never_be_sent.jpg',
      genre_ids: [18, 53],
      release_date: '1999-10-15',
      original_language: 'en',
      production_countries: [{ iso_3166_1: 'US' }],
      vote_average: 8.433,
      vote_count: 29000,
      popularity: 120.4567,
      adult: false,
      release_dates: {
        results: [{ iso_3166_1: 'US', release_dates: [{ certification: 'R', type: 3 }] }],
      },
    };

    const m1 = await mapTmdbToRecombeeItem(raw, 'movie', '2026-12-23T00:00:00.000Z');
    const m2 = await mapTmdbToRecombeeItem(raw, 'movie', '2026-12-24T00:00:00.000Z');
    assert.equal(m1.sourceHash, m2.sourceHash, 'sourceHash must ignore syncedAt timestamp');
    assert.equal(m1.usAgeBand, '18+');
    assert.equal(m1.values.certification, 'R');

    const schemaKeys = new Set(RECOMBEE_CATALOG_SCHEMA.map((s) => s.name));
    for (const key of Object.keys(m1.values)) {
      assert.ok(schemaKeys.has(key), `Unexpected mapped property: ${key}`);
      assert.ok(!FORBIDDEN_FIELDS.includes(key), `Forbidden field leaked: ${key}`);
    }

    const mChanged = await mapTmdbToRecombeeItem({ ...raw, vote_count: 29001 }, 'movie', '2026-12-24T00:00:00.000Z');
    assert.notEqual(m1.sourceHash, mChanged.sourceHash, 'sourceHash must change when metadata changes');
  });

  // 7. Deduplication across 6,500 target buckets + 50-item stratified sample
  await test('Deduplication keeps anime out of general movie/tv buckets and enforces 50-item cap', async () => {
    assert.equal(DEFAULT_PHASE1_TARGETS.total, 6500);
    assert.equal(
      DEFAULT_PHASE1_TARGETS.movies +
        DEFAULT_PHASE1_TARGETS.tv +
        DEFAULT_PHASE1_TARGETS.animeMovies +
        DEFAULT_PHASE1_TARGETS.animeSeries,
      6500,
    );

    const candidates = [];
    // 10 anime movies (duplicated twice)
    for (let i = 1; i <= 10; i++) {
      const item = await mapTmdbToRecombeeItem(
        { id: 1000 + i, title: `Anime Movie ${i}`, genre_ids: [16], original_language: 'ja', production_countries: [{ iso_3166_1: 'JP' }] },
        'movie',
      );
      candidates.push(item, item);
    }
    // 10 anime series
    for (let i = 1; i <= 10; i++) {
      candidates.push(
        await mapTmdbToRecombeeItem(
          { id: 2000 + i, name: `Anime Series ${i}`, genre_ids: [16], original_language: 'ja', origin_country: ['JP'] },
          'tv',
        ),
      );
    }
    // 30 live-action movies
    for (let i = 1; i <= 30; i++) {
      candidates.push(
        await mapTmdbToRecombeeItem(
          { id: 3000 + i, title: `Movie ${i}`, genre_ids: [18], original_language: 'en' },
          'movie',
        ),
      );
    }
    // 25 live-action TV
    for (let i = 1; i <= 25; i++) {
      candidates.push(
        await mapTmdbToRecombeeItem(
          { id: 4000 + i, name: `TV ${i}`, genre_ids: [18], original_language: 'en' },
          'tv',
        ),
      );
    }

    const sel = selectDeduplicatedBuckets(candidates, DEFAULT_PHASE1_TARGETS);
    assert.equal(sel.duplicatesSkipped, 10);
    assert.equal(sel.counts.animeMovies, 10);
    assert.equal(sel.counts.animeSeries, 10);
    assert.equal(sel.counts.movies, 30);
    assert.equal(sel.counts.tv, 25);
    assert.equal(sel.counts.total, 75);

    const sample = selectStratifiedSample(sel, 50);
    assert.equal(sample.length, 50);
    assert.equal(new Set(sample.map((s) => s.itemId)).size, 50);
    assert.equal(sample.filter((s) => s.formatBucket === 'anime_movie').length, 6);
    assert.equal(sample.filter((s) => s.formatBucket === 'anime_series').length, 6);
    assert.equal(sample.filter((s) => s.formatBucket === 'live_action_movie').length, 23);
    assert.equal(sample.filter((s) => s.formatBucket === 'live_action_tv').length, 15);
  });

  // 8. RecombeeClient retries, signing, batch upsert, schema ensure & secret redaction
  await test('RecombeeClient retries 429/503, signs requests, and redacts secrets on error', async () => {
    const fakeToken = 'super-secret-token-xyz-999';
    const fakeDb = 'ultra-test-db';
    const seenUrls: string[] = [];
    let attemptCount = 0;

    const client = new RecombeeClient({
      databaseId: fakeDb,
      privateToken: fakeToken,
      regionHost: 'rapi-eu-west.recombee.com',
      retryBaseDelayMs: 5,
      nowSeconds: () => 1700000000,
      fetchImpl: async (url) => {
        const u = String(url);
        seenUrls.push(u);
        attemptCount++;
        if (attemptCount === 1) {
          return new Response('Rate limited', { status: 429, headers: { 'Retry-After': '0' } });
        }
        if (u.includes('/items/properties/list/')) {
          return new Response(JSON.stringify([{ name: 'title', type: 'string' }]), { status: 200 });
        }
        if (u.includes('/batch/')) {
          return new Response(JSON.stringify([{ code: 200, json: 'ok' }, { code: 200, json: 'ok' }]), { status: 200 });
        }
        return new Response('ok', { status: 200 });
      },
    });

    const props = await client.listItemProperties();
    assert.equal(props.length, 1);
    assert.equal(attemptCount, 2, 'Should retry once after 429');
    assert.ok(seenUrls[0].includes('hmac_timestamp=1700000000'));
    assert.ok(seenUrls[0].includes('hmac_sign='));

    const batchRes = await client.setItemValuesBatch([
      { itemId: 'tmdb:movie:550', values: { title: 'Fight Club' } },
      { itemId: 'tmdb:tv:1399', values: { title: 'Game of Thrones' } },
    ]);
    assert.equal(batchRes.succeeded.length, 2);
    assert.equal(batchRes.failed.length, 0);
    assert.equal(batchRes.quotaExceeded, false);

    // Secret redaction check on failing response
    const leakingClient = new RecombeeClient({
      databaseId: fakeDb,
      privateToken: fakeToken,
      regionHost: 'rapi-eu-west.recombee.com',
      maxRetries: 0,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ message: `Bad request for ${fakeDb} token=${fakeToken} hmac_sign=abcdef1234` }),
          { status: 400 },
        ),
    });

    await assert.rejects(
      () => leakingClient.listItemProperties(),
      (err: unknown) => {
        assert.ok(err instanceof RecombeeApiError);
        assert.ok(!err.message.includes(fakeToken), 'privateToken must be redacted');
        assert.ok(!err.message.includes(fakeDb), 'databaseId must be redacted');
        assert.ok(!err.message.includes('abcdef1234'), 'hmac_sign must be redacted');
        return true;
      },
    );
  });

  // 9. Quota-exceeded stops batch cleanly
  await test('RecombeeClient stops immediately when quota/plan limit is exceeded', async () => {
    const client = new RecombeeClient({
      databaseId: 'ultra-test-db',
      privateToken: 'tok-123',
      regionHost: 'rapi-eu-west.recombee.com',
      maxRetries: 0,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ message: 'Database item limit exceeded. Please upgrade your plan.' }),
          { status: 402 },
        ),
    });

    const res = await client.setItemValuesBatch([
      { itemId: 'tmdb:movie:1', values: { title: 'A' } },
      { itemId: 'tmdb:movie:2', values: { title: 'B' } },
    ]);
    assert.equal(res.quotaExceeded, true);
    assert.ok(res.quotaErrorMessage?.toLowerCase().includes('limit exceeded'));
    assert.equal(isQuotaExceededError(402, 'limit exceeded'), true);
    assert.equal(isQuotaExceededError(403, 'Maximum number of items reached'), true);
    assert.equal(isQuotaExceededError(400, 'Bad property type'), false);
  });

  // 10. Migration schema compatibility check
  await test('Migration SQL covers all recombee_* columns and atomic lease RPCs', () => {
    const infraSql = fs.readFileSync(
      path.resolve('supabase/migrations/2026_recombee_sync_infrastructure.sql'),
      'utf8',
    );
    const leaseSql = fs.readFileSync(
      path.resolve('supabase/migrations/2026_recombee_sync_atomic_lease.sql'),
      'utf8',
    );

    const requiredInfraColumns = [
      'item_id', 'media_type', 'tmdb_id', 'is_anime', 'format_bucket', 'us_age_band',
      'source_hash', 'last_tmdb_update', 'last_synced_at', 'sync_status', 'retry_count',
      'last_error', 'created_at', 'updated_at',
      'job_name', 'cursor_date', 'cursor_page', 'last_completed_at', 'locked_until',
      'lock_owner', 'max_items_limit', 'seeded_counts', 'config',
      'id', 'mode', 'status', 'dry_run', 'target_counts', 'items_scanned',
      'items_upserted', 'items_skipped', 'items_deleted', 'items_failed',
      'error_summary', 'metadata', 'started_at', 'finished_at',
    ];
    for (const col of requiredInfraColumns) {
      assert.ok(infraSql.includes(col), `Missing column in infra migration: ${col}`);
    }
    assert.ok(leaseSql.includes('CREATE OR REPLACE FUNCTION public.acquire_recombee_sync_lease'));
    assert.ok(leaseSql.includes('CREATE OR REPLACE FUNCTION public.release_recombee_sync_lease'));
    assert.ok(leaseSql.includes('REVOKE ALL ON FUNCTION public.acquire_recombee_sync_lease'));
    assert.ok(leaseSql.includes('GRANT EXECUTE ON FUNCTION public.acquire_recombee_sync_lease'));
    assert.ok(leaseSql.includes('SECURITY INVOKER'));
    assert.ok(leaseSql.includes('SET search_path = public'));
  });

  // Load actual edge function handlers with jsr: and Deno.serve stubbed into a temporary file
  const os = await import('node:os');
  const { pathToFileURL } = await import('node:url');
  const tmpFile = path.join(os.tmpdir(), `recombee_edge_test_${Date.now()}_${Math.random().toString(16).slice(2)}.ts`);

  try {
    const rc = fs.readFileSync(path.resolve('supabase/functions/_shared/recombeeClient.ts'), 'utf8');
    const tm = fs
      .readFileSync(path.resolve('supabase/functions/_shared/tmdbCatalogMapper.ts'), 'utf8')
      .replace(/^import type \{ RecombeePropertyDefinition \} from '\.\/recombeeClient\.ts';\n/m, '');
    const idx = fs.readFileSync(path.resolve('supabase/functions/recombee-sync/index.ts'), 'utf8');
    const bodyStart = idx.indexOf('type SyncAction =');
    assert.ok(bodyStart > 0, 'Could not locate SyncAction in index.ts');

    const bundle = [
      "let __mockSupabaseFactory: (url: string, key: string, opts?: unknown) => any = () => { throw new Error('No mock Supabase set'); };",
      'export function __setMockSupabaseFactory(fn: (url: string, key: string, opts?: unknown) => any) { __mockSupabaseFactory = fn; }',
      'const createClient = (url: string, key: string, opts?: unknown) => __mockSupabaseFactory(url, key, opts);',
      'type SupabaseClient = any;',
      rc,
      tm,
      idx
        .slice(bodyStart)
        .replace(
          /Deno\.serve\(handleRequest\);/,
          'export { handleRequest, acquireLease, releaseLease, computeIndexCounts, summarizeSeededCounts, resolveTargets, getEffectiveMaxItems, ConfigurationError };',
        ),
    ].join('\n\n');

    fs.writeFileSync(tmpFile, bundle, 'utf8');
    const mod = await import(pathToFileURL(tmpFile).href);

    // 11. Paginated computeIndexCounts + consistent summarizeSeededCounts (including western_animation)
    await test('computeIndexCounts paginates past 1,000 rows, rejects partial counts, and summarizes Western animation consistently', async () => {
      const makeRows = () => {
        const rows: Array<{ item_id: string; media_type: string; sync_status: string; format_bucket: string }> = [];
        for (let i = 1; i <= 1000; i++) {
          rows.push({ item_id: `tmdb:movie:${i}`, media_type: 'movie', sync_status: 'synced', format_bucket: 'live_action_movie' });
        }
        for (let i = 1001; i <= 1150; i++) {
          rows.push({ item_id: `tmdb:movie:${i}`, media_type: 'movie', sync_status: 'synced', format_bucket: 'western_animation' });
        }
        for (let i = 1; i <= 800; i++) {
          rows.push({ item_id: `tmdb:tv:${i}`, media_type: 'tv', sync_status: 'synced', format_bucket: 'live_action_tv' });
        }
        for (let i = 801; i <= 850; i++) {
          rows.push({ item_id: `tmdb:tv:${i}`, media_type: 'tv', sync_status: 'synced', format_bucket: 'western_animation' });
        }
        for (let i = 2001; i <= 2300; i++) {
          rows.push({ item_id: `tmdb:movie:${i}`, media_type: 'movie', sync_status: 'synced', format_bucket: 'anime_movie' });
        }
        for (let i = 2001; i <= 2200; i++) {
          rows.push({ item_id: `tmdb:tv:${i}`, media_type: 'tv', sync_status: 'synced', format_bucket: 'anime_series' });
        }
        // Failed rows must NOT inflate seeded_counts
        for (let i = 9001; i <= 9050; i++) {
          rows.push({ item_id: `tmdb:movie:${i}`, media_type: 'movie', sync_status: 'failed', format_bucket: 'live_action_movie' });
        }
        rows.sort((a, b) => a.item_id.localeCompare(b.item_id));
        return rows;
      };

      const allRows = makeRows();
      assert.equal(allRows.length, 2550);

      const createPagedSupabase = (serverMaxPageSize: number, truncateAfterFirstPage = false) => ({
        from() {
          let wantCount = false;
          const builder = {
            select(_cols?: string, opts?: { count?: string }) {
              if (opts?.count === 'exact') wantCount = true;
              return builder;
            },
            order() {
              return builder;
            },
            async range(from: number, to: number) {
              if (truncateAfterFirstPage && from > 0) {
                return { data: [], error: null, count: undefined };
              }
              const end = Math.min(to + 1, from + serverMaxPageSize);
              return {
                data: allRows.slice(from, end),
                error: null,
                count: wantCount ? allRows.length : undefined,
              };
            },
          };
          return builder;
        },
      });

      // Even if PostgREST caps pages at 400 rows (<1000), pagination finishes all 2,550 rows!
      const counts = await mod.computeIndexCounts(createPagedSupabase(400));
      assert.equal(counts.total, 2550);
      assert.equal(counts.syncedTotal, 2500);
      assert.equal(counts.expectedTotal, 2550);
      assert.equal(counts.complete, true);
      assert.equal(counts.pagesFetched, 7);

      const seeded = mod.summarizeSeededCounts(counts);
      assert.equal(seeded.movies, 1150);
      assert.equal(seeded.tv, 850);
      assert.equal(seeded.animeMovies, 300);
      assert.equal(seeded.animeSeries, 200);
      assert.equal(seeded.westernAnimationMovies, 150);
      assert.equal(seeded.westernAnimationTv, 50);
      assert.equal(seeded.total, 2500);
      assert.equal(seeded.movies + seeded.tv + seeded.animeMovies + seeded.animeSeries, seeded.total);

      // Truncated read MUST throw instead of reporting partial counts as complete
      await assert.rejects(
        () => mod.computeIndexCounts(createPagedSupabase(1000, true)),
        /Incomplete recombee_catalog_index count/,
      );
    });

    // 12. Atomic lease locking prevents two concurrent jobs from owning the lock
    await test('acquireLease and releaseLease enforce atomic single-owner locking via RPC', async () => {
      let lockedUntil: string | null = null;
      let lockOwner: string | null = null;
      let jobExists = true;

      const atomicSupabase = {
        async rpc(fn: string, params: Record<string, unknown>) {
          if (fn === 'acquire_recombee_sync_lease') {
            if (!jobExists) {
              return { data: [{ job_exists: false, acquired: false, locked_until: null, lock_owner: null }], error: null };
            }
            const now = Date.now();
            const expired = !lockedUntil || Date.parse(lockedUntil) < now;
            if (expired || lockOwner === params.p_owner) {
              lockedUntil = new Date(now + Number(params.p_lease_seconds) * 1000).toISOString();
              lockOwner = String(params.p_owner);
              return { data: [{ job_exists: true, acquired: true, locked_until: lockedUntil, lock_owner: lockOwner }], error: null };
            }
            return { data: [{ job_exists: true, acquired: false, locked_until: lockedUntil, lock_owner: lockOwner }], error: null };
          }
          if (fn === 'release_recombee_sync_lease') {
            if (lockOwner === params.p_owner) {
              lockedUntil = null;
              lockOwner = null;
              return { data: true, error: null };
            }
            return { data: false, error: null };
          }
          throw new Error(`Unexpected RPC: ${fn}`);
        },
      };

      const [r1, r2] = await Promise.all([
        mod.acquireLease(atomicSupabase, 'job-A'),
        mod.acquireLease(atomicSupabase, 'job-B'),
      ]);
      assert.equal(Number(r1.acquired) + Number(r2.acquired), 1, 'Exactly one concurrent job must win the lease');
      const winner = r1.acquired ? 'job-A' : 'job-B';
      const loser = r1.acquired ? 'job-B' : 'job-A';

      // Non-owner cannot release
      await mod.releaseLease(atomicSupabase, loser);
      assert.equal(lockOwner, winner);

      // Owner releases and next job can acquire
      await mod.releaseLease(atomicSupabase, winner);
      assert.equal(lockOwner, null);
      const r3 = await mod.acquireLease(atomicSupabase, loser);
      assert.equal(r3.acquired, true);

      // Spoofed owner mismatch must be rejected even if acquired=true
      const mismatchedRpcSupabase = {
        async rpc() {
          return {
            data: [{ job_exists: true, acquired: true, locked_until: new Date(Date.now() + 60_000).toISOString(), lock_owner: 'other-job' }],
            error: null,
          };
        },
      };
      const spoofed = await mod.acquireLease(mismatchedRpcSupabase, 'my-job');
      assert.equal(spoofed.acquired, false);

      // Missing state row throws explicit error
      jobExists = false;
      lockedUntil = null;
      lockOwner = null;
      await assert.rejects(
        () => mod.acquireLease(atomicSupabase, 'job-C'),
        /Missing recombee_sync_state row/,
      );
    });

    // 13. 50-item test_import strict sourceHash read-back verification
    await test('test_import marks items synced only on exact sourceHash read-back match and fails run on mismatch/missing/404', async () => {
      const indexTable = new Map<string, Record<string, unknown>>();
      const runRecords = new Map<string, Record<string, unknown>>();
      let storedLockOwner: string | null = null;
      let storedLockUntil: string | null = null;
      let stateSeededCounts: Record<string, unknown> = { movies: 0, tv: 0, animeMovies: 0, animeSeries: 0, total: 0 };

      const mockSupabase = {
        async rpc(fn: string, params: Record<string, unknown>) {
          if (fn === 'acquire_recombee_sync_lease') {
            if (!storedLockOwner || storedLockOwner === params.p_owner) {
              storedLockOwner = String(params.p_owner);
              storedLockUntil = new Date(Date.now() + 240_000).toISOString();
              return { data: [{ job_exists: true, acquired: true, locked_until: storedLockUntil, lock_owner: storedLockOwner }], error: null };
            }
            return { data: [{ job_exists: true, acquired: false, locked_until: storedLockUntil, lock_owner: storedLockOwner }], error: null };
          }
          if (fn === 'release_recombee_sync_lease') {
            if (storedLockOwner === params.p_owner) {
              storedLockOwner = null;
              storedLockUntil = null;
              return { data: true, error: null };
            }
            return { data: false, error: null };
          }
          throw new Error(`Unexpected RPC: ${fn}`);
        },
        from(table: string) {
          if (table === 'recombee_sync_state') {
            return {
              select() {
                return {
                  eq() {
                    return {
                      async maybeSingle() {
                        return {
                          data: {
                            job_name: 'catalog_phase1',
                            cursor_date: null,
                            cursor_page: 1,
                            last_completed_at: null,
                            locked_until: storedLockUntil,
                            lock_owner: storedLockOwner,
                            max_items_limit: 1000,
                            seeded_counts: stateSeededCounts,
                            config: {
                              targets: { movies: 3000, tv: 2000, animeMovies: 750, animeSeries: 750, total: 6500 },
                              testImportSize: 50,
                              batchSize: 250,
                              fullSeedApproved: false,
                            },
                            updated_at: new Date().toISOString(),
                          },
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
              update(patch: Record<string, unknown>) {
                return {
                  async eq() {
                    if (patch.seeded_counts) stateSeededCounts = patch.seeded_counts as Record<string, unknown>;
                    return { data: null, error: null };
                  },
                };
              },
            };
          }

          if (table === 'recombee_sync_runs') {
            return {
              async insert(row: Record<string, unknown>) {
                runRecords.set(String(row.id), { ...row });
                return { data: null, error: null };
              },
              update(patch: Record<string, unknown>) {
                return {
                  async eq(_col: string, val: string) {
                    const existing = runRecords.get(val) ?? {};
                    runRecords.set(val, { ...existing, ...patch });
                    return { data: null, error: null };
                  },
                };
              },
            };
          }

          if (table === 'recombee_catalog_index') {
            let wantCount = false;
            return {
              select(_cols?: string, opts?: { count?: string }) {
                if (opts?.count === 'exact') wantCount = true;
                return {
                  in: async (_c: string, ids: string[]) => ({
                    data: ids.map((id) => indexTable.get(id)).filter(Boolean),
                    error: null,
                  }),
                  order: () => ({
                    range: async (from: number, to: number) => {
                      const sorted = Array.from(indexTable.values()).sort((a, b) =>
                        String(a.item_id).localeCompare(String(b.item_id)),
                      );
                      return {
                        data: sorted.slice(from, to + 1),
                        error: null,
                        count: wantCount ? sorted.length : undefined,
                      };
                    },
                  }),
                };
              },
              async upsert(rows: Array<Record<string, unknown>>) {
                for (const r of rows) {
                  indexTable.set(String(r.item_id), { ...r });
                }
                return { data: null, error: null };
              },
            };
          }

          throw new Error(`Unexpected table: ${table}`);
        },
      };

      mod.__setMockSupabaseFactory(() => mockSupabase);

      // Build deterministic TMDB discover payloads (6 anime movies, 6 anime series, 23 movies, 15 tv = 50 items)
      const recombeeStore = new Map<string, Record<string, unknown>>();
      const origFetch = globalThis.fetch;
      const origDeno = (globalThis as Record<string, unknown>).Deno;

      (globalThis as Record<string, unknown>).Deno = {
        env: {
          get: (k: string) => {
            const env: Record<string, string> = {
              SYNC_JOB_SECRET: 'test-sync-secret',
              SUPABASE_URL: 'https://test.supabase.co',
              SUPABASE_SERVICE_ROLE_KEY: 'test-service-role',
              RECOMBEE_DATABASE_ID: 'ultra-test-db',
              RECOMBEE_PRIVATE_TOKEN: 'ultra-test-token',
              RECOMBEE_REGION_HOST: 'rapi-eu-west.recombee.com',
              TMDB_READ_ACCESS_TOKEN: 'test-tmdb-token',
            };
            return env[k];
          },
        },
      };

      const makeTmdbDiscover = (mediaType: 'movie' | 'tv', isAnime: boolean) => {
        const list = [];
        const base = mediaType === 'movie' ? (isAnime ? 100 : 200) : (isAnime ? 300 : 400);
        const count = mediaType === 'movie' ? (isAnime ? 6 : 23) : (isAnime ? 6 : 15);
        for (let i = 1; i <= count; i++) {
          list.push(
            mediaType === 'movie'
              ? {
                  id: base + i,
                  title: `${isAnime ? 'AnimeM' : 'Movie'} ${i}`,
                  genre_ids: isAnime ? [16] : [18],
                  original_language: isAnime ? 'ja' : 'en',
                  production_countries: [{ iso_3166_1: isAnime ? 'JP' : 'US' }],
                  release_date: '2024-01-10',
                }
              : {
                  id: base + i,
                  name: `${isAnime ? 'AnimeS' : 'TV'} ${i}`,
                  genre_ids: isAnime ? [16] : [18],
                  original_language: isAnime ? 'ja' : 'en',
                  origin_country: [isAnime ? 'JP' : 'US'],
                  first_air_date: '2024-01-10',
                },
          );
        }
        return { results: list, total_pages: 1, total_results: list.length };
      };

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));

        // TMDB mock
        if (url.hostname === 'api.themoviedb.org') {
          if (url.pathname === '/3/discover/movie') {
            const isAnime = url.searchParams.get('with_genres') === '16';
            return new Response(JSON.stringify(makeTmdbDiscover('movie', isAnime)), { status: 200 });
          }
          if (url.pathname === '/3/discover/tv') {
            const isAnime = url.searchParams.get('with_genres') === '16';
            return new Response(JSON.stringify(makeTmdbDiscover('tv', isAnime)), { status: 200 });
          }
          const detailMatch = url.pathname.match(/^\/3\/(movie|tv)\/(\d+)$/);
          if (detailMatch) {
            const mediaType = detailMatch[1] as 'movie' | 'tv';
            const id = Number(detailMatch[2]);
            const isAnime = id < 200 || (id >= 300 && id < 400);
            const item =
              mediaType === 'movie'
                ? {
                    id,
                    title: `${isAnime ? 'AnimeM' : 'Movie'} ${id}`,
                    genre_ids: isAnime ? [16] : [18],
                    original_language: isAnime ? 'ja' : 'en',
                    production_countries: [{ iso_3166_1: isAnime ? 'JP' : 'US' }],
                    release_date: '2024-01-10',
                    release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ certification: 'PG-13', type: 3 }] }] },
                  }
                : {
                    id,
                    name: `${isAnime ? 'AnimeS' : 'TV'} ${id}`,
                    genre_ids: isAnime ? [16] : [18],
                    original_language: isAnime ? 'ja' : 'en',
                    origin_country: [isAnime ? 'JP' : 'US'],
                    first_air_date: '2024-01-10',
                    content_ratings: { results: [{ iso_3166_1: 'US', rating: 'TV-14' }] },
                  };
            return new Response(JSON.stringify(item), { status: 200 });
          }
        }

        // Recombee mock
        if (url.hostname === 'rapi-eu-west.recombee.com') {
          const p = url.pathname.replace(/^\/ultra-test-db/, '');
          if (p === '/items/properties/list/') {
            return new Response(JSON.stringify(RECOMBEE_CATALOG_SCHEMA), { status: 200 });
          }
          if (p === '/items/list/') {
            return new Response(JSON.stringify([]), { status: 200 });
          }
          if (p === '/batch/' && init?.method === 'POST') {
            const parsed = JSON.parse(String(init.body)) as {
              requests: Array<{ method: string; path: string; params: Record<string, unknown> }>;
            };
            const out = parsed.requests.map((r) => {
              const id = decodeURIComponent(r.path.replace(/^\/items\//, ''));
              const copy = { ...r.params };
              delete copy['!cascadeCreate'];
              recombeeStore.set(id, copy);
              return { code: 200, json: 'ok' };
            });
            return new Response(JSON.stringify(out), { status: 200 });
          }
          if (p.startsWith('/items/') && (!init?.method || init.method === 'GET')) {
            const id = decodeURIComponent(p.replace(/^\/items\//, ''));
            // Inject 3 distinct read-back verification failures:
            // - tmdb:movie:201 -> 404 not found
            // - tmdb:movie:202 -> missing sourceHash
            // - tmdb:movie:203 -> mismatched sourceHash
            if (id === 'tmdb:movie:201') {
              return new Response(JSON.stringify({ message: 'Item not found' }), { status: 404 });
            }
            const stored = recombeeStore.get(id);
            if (!stored) return new Response('not found', { status: 404 });
            if (id === 'tmdb:movie:202') {
              const stripped = { ...stored };
              delete stripped.sourceHash;
              return new Response(JSON.stringify(stripped), { status: 200 });
            }
            if (id === 'tmdb:movie:203') {
              return new Response(JSON.stringify({ ...stored, sourceHash: 'deadbeef'.repeat(8) }), { status: 200 });
            }
            return new Response(JSON.stringify(stored), { status: 200 });
          }
        }

        throw new Error(`Unexpected fetch URL in mock: ${url.toString()}`);
      }) as typeof fetch;

      try {
        const res = await mod.handleRequest(
          new Request('https://test.supabase.co/functions/v1/recombee-sync', {
            method: 'POST',
            headers: { 'x-sync-secret': 'test-sync-secret', 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'test_import' }),
          }),
        );
        const body = (await res.json()) as Record<string, any>;
        assert.equal(res.status, 200);
        assert.equal(body.ok, false, 'Run must NOT report ok=true when verification failures exist');
        assert.equal(body.batchAcceptedCount, 50);
        assert.equal(body.verifiedReadBackCount, 47);
        assert.equal(body.importedCount, 47);
        assert.equal(body.failedCount, 3);
        assert.equal(body.verificationFailures.length, 3);
        assert.equal(body.fullSeedTriggered, false);

        assert.equal(indexTable.get('tmdb:movie:201')?.sync_status, 'failed');
        assert.equal(indexTable.get('tmdb:movie:202')?.sync_status, 'failed');
        assert.equal(indexTable.get('tmdb:movie:203')?.sync_status, 'failed');
        assert.match(String(indexTable.get('tmdb:movie:203')?.last_error), /sourceHash mismatch/);
        assert.equal(indexTable.get('tmdb:movie:204')?.sync_status, 'synced');
        assert.equal(storedLockOwner, null, 'Lease must be released after test_import');
        assert.equal(stateSeededCounts.total, 47, 'seeded_counts must only count verified synced items');

        const recordedRun = runRecords.get(String(body.runId));
        assert.equal(recordedRun?.status, 'partial');
        assert.equal(recordedRun?.items_upserted, 47);
        assert.equal(recordedRun?.items_failed, 3);

        // Full seed must remain blocked (403) without both DB approval & confirmFullSeed
        const seedRes = await mod.handleRequest(
          new Request('https://test.supabase.co/functions/v1/recombee-sync', {
            method: 'POST',
            headers: { 'x-sync-secret': 'test-sync-secret', 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'seed', confirmFullSeed: true }),
          }),
        );
        assert.equal(seedRes.status, 403);
      } finally {
        globalThis.fetch = origFetch;
        (globalThis as Record<string, unknown>).Deno = origDeno;
      }
    });

    // Helper to build a fresh mock environment for handler safety tests (Tests 14-16)
    const runWithMockedEdgeEnv = async (
      opts: {
        fullSeedApproved: boolean;
        stateMaxItemsLimit: number | null;
        envMaxItems?: string;
        truncateRecombeeCount: boolean;
        targetsOverride?: unknown;
        hasTargetsOverride?: boolean;
      },
      fn: (ctx: {
        call: (payload: Record<string, unknown>) => Promise<Response>;
        recombeeWrites: Array<{ method: string; path: string }>;
        recombeeCalls: Array<{ method: string; path: string }>;
        runRecords: Map<string, Record<string, unknown>>;
        getLockOwner: () => string | null;
        indexTable: Map<string, Record<string, unknown>>;
        recombeeStore: Map<string, Record<string, unknown>>;
      }) => Promise<void>,
    ) => {
      let storedLockOwner: string | null = null;
      let storedLockedUntil: string | null = null;
      let stateSeededCounts: Record<string, unknown> = { movies: 0, tv: 0, animeMovies: 0, animeSeries: 0, total: 0 };
      const indexTable = new Map<string, Record<string, unknown>>();
      const runRecords = new Map<string, Record<string, unknown>>();
      const recombeeStore = new Map<string, Record<string, unknown>>();
      const recombeeCalls: Array<{ method: string; path: string }> = [];
      const recombeeWrites: Array<{ method: string; path: string }> = [];

      const mockSupabase = {
        async rpc(name: string, args: Record<string, unknown>) {
          if (name === 'acquire_recombee_sync_lease') {
            const owner = String(args.p_owner);
            const nowMs = Date.now();
            const isExpired = !storedLockedUntil || Date.parse(storedLockedUntil) <= nowMs;
            if (isExpired || storedLockOwner === owner) {
              storedLockOwner = owner;
              storedLockedUntil = new Date(nowMs + Number(args.p_lease_seconds) * 1000).toISOString();
              return { data: [{ job_exists: true, acquired: true, locked_until: storedLockedUntil, lock_owner: owner }], error: null };
            }
            return { data: [{ job_exists: true, acquired: false, locked_until: storedLockedUntil, lock_owner: storedLockOwner }], error: null };
          }
          if (name === 'release_recombee_sync_lease') {
            if (storedLockOwner === String(args.p_owner)) {
              storedLockOwner = null;
              storedLockedUntil = null;
            }
            return { data: [{ released: true }], error: null };
          }
          throw new Error(`Unexpected RPC: ${name}`);
        },
        from(table: string) {
          if (table === 'recombee_sync_state') {
            return {
              select() {
                return {
                  eq() {
                    return {
                      async maybeSingle() {
                        return {
                          data: {
                            job_name: 'catalog_phase1',
                            cursor_date: null,
                            cursor_page: 1,
                            last_completed_at: null,
                            locked_until: storedLockedUntil,
                            lock_owner: storedLockOwner,
                            max_items_limit: opts.stateMaxItemsLimit,
                            seeded_counts: stateSeededCounts,
                            config: {
                              targets: opts.hasTargetsOverride
                                ? opts.targetsOverride
                                : { movies: 23, tv: 15, animeMovies: 6, animeSeries: 6, total: 50 },
                              batchSize: 50,
                              fullSeedApproved: opts.fullSeedApproved,
                            },
                            updated_at: '2026-12-23T00:00:00.000Z',
                          },
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
              update(patch: Record<string, unknown>) {
                return {
                  async eq() {
                    if (patch.seeded_counts) stateSeededCounts = patch.seeded_counts as Record<string, unknown>;
                    return { data: null, error: null };
                  },
                };
              },
            };
          }
          if (table === 'recombee_sync_runs') {
            return {
              async insert(row: Record<string, unknown>) {
                runRecords.set(String(row.id), { ...row });
                return { data: null, error: null };
              },
              update(patch: Record<string, unknown>) {
                return {
                  async eq(_col: string, val: string) {
                    const existing = runRecords.get(val) ?? {};
                    runRecords.set(val, { ...existing, ...patch });
                    return { data: null, error: null };
                  },
                };
              },
            };
          }
          if (table === 'recombee_catalog_index') {
            let wantCount = false;
            return {
              select(_cols?: string, sOpts?: { count?: string }) {
                if (sOpts?.count === 'exact') wantCount = true;
                return {
                  in: async (_c: string, ids: string[]) => ({
                    data: ids.map((id) => indexTable.get(id)).filter(Boolean),
                    error: null,
                  }),
                  order: () => ({
                    range: async (from: number, to: number) => {
                      const sorted = Array.from(indexTable.values()).sort((a, b) =>
                        String(a.item_id).localeCompare(String(b.item_id)),
                      );
                      return {
                        data: sorted.slice(from, to + 1),
                        error: null,
                        count: wantCount ? sorted.length : undefined,
                      };
                    },
                  }),
                };
              },
              async upsert(rows: Array<Record<string, unknown>>) {
                for (const r of rows) {
                  indexTable.set(String(r.item_id), { ...r });
                }
                return { data: null, error: null };
              },
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        },
      };

      mod.__setMockSupabaseFactory(() => mockSupabase);

      const origFetch = globalThis.fetch;
      const origDeno = (globalThis as Record<string, unknown>).Deno;
      const env: Record<string, string> = {
        SYNC_JOB_SECRET: 'test-sync-secret',
        SUPABASE_URL: 'https://test.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-role',
        RECOMBEE_DATABASE_ID: 'ultra-test-db',
        RECOMBEE_PRIVATE_TOKEN: 'ultra-test-token',
        RECOMBEE_REGION_HOST: 'rapi-eu-west.recombee.com',
        TMDB_READ_ACCESS_TOKEN: 'test-tmdb-token',
      };
      if (opts.envMaxItems !== undefined) {
        env.RECOMBEE_MAX_ITEMS = opts.envMaxItems;
      }
      (globalThis as Record<string, unknown>).Deno = {
        env: { get: (k: string) => env[k] },
      };

      const makeTmdbDiscover = (mediaType: 'movie' | 'tv', isAnime: boolean) => {
        const list = [];
        const base = mediaType === 'movie' ? (isAnime ? 100 : 200) : (isAnime ? 300 : 400);
        const count = mediaType === 'movie' ? (isAnime ? 6 : 23) : (isAnime ? 6 : 15);
        for (let i = 1; i <= count; i++) {
          list.push(
            mediaType === 'movie'
              ? {
                  id: base + i,
                  title: `${isAnime ? 'AnimeM' : 'Movie'} ${i}`,
                  genre_ids: isAnime ? [16] : [18],
                  original_language: isAnime ? 'ja' : 'en',
                  production_countries: [{ iso_3166_1: isAnime ? 'JP' : 'US' }],
                  release_date: '2024-01-10',
                }
              : {
                  id: base + i,
                  name: `${isAnime ? 'AnimeS' : 'TV'} ${i}`,
                  genre_ids: isAnime ? [16] : [18],
                  original_language: isAnime ? 'ja' : 'en',
                  origin_country: [isAnime ? 'JP' : 'US'],
                  first_air_date: '2024-01-10',
                },
          );
        }
        return { results: list, total_pages: 1, total_results: list.length };
      };

      const makeSyntheticPage = (offset: number, count: number) =>
        Array.from({ length: count }, (_, i) => `synthetic:${offset + i}`);

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        const method = (init?.method ?? 'GET').toUpperCase();

        if (url.hostname === 'api.themoviedb.org') {
          if (url.pathname === '/3/discover/movie') {
            return new Response(JSON.stringify(makeTmdbDiscover('movie', url.searchParams.get('with_genres') === '16')), { status: 200 });
          }
          if (url.pathname === '/3/discover/tv') {
            return new Response(JSON.stringify(makeTmdbDiscover('tv', url.searchParams.get('with_genres') === '16')), { status: 200 });
          }
          const detailMatch = url.pathname.match(/^\/3\/(movie|tv)\/(\d+)$/);
          if (detailMatch) {
            const mediaType = detailMatch[1] as 'movie' | 'tv';
            const id = Number(detailMatch[2]);
            const isAnime = id < 200 || (id >= 300 && id < 400);
            const item =
              mediaType === 'movie'
                ? {
                    id,
                    title: `${isAnime ? 'AnimeM' : 'Movie'} ${id}`,
                    genre_ids: isAnime ? [16] : [18],
                    original_language: isAnime ? 'ja' : 'en',
                    production_countries: [{ iso_3166_1: isAnime ? 'JP' : 'US' }],
                    release_date: '2024-01-10',
                    release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ certification: 'PG-13', type: 3 }] }] },
                  }
                : {
                    id,
                    name: `${isAnime ? 'AnimeS' : 'TV'} ${id}`,
                    genre_ids: isAnime ? [16] : [18],
                    original_language: isAnime ? 'ja' : 'en',
                    origin_country: [isAnime ? 'JP' : 'US'],
                    first_air_date: '2024-01-10',
                    content_ratings: { results: [{ iso_3166_1: 'US', rating: 'TV-14' }] },
                  };
            return new Response(JSON.stringify(item), { status: 200 });
          }
        }

        if (url.hostname === 'rapi-eu-west.recombee.com') {
          const p = url.pathname.replace(/^\/ultra-test-db/, '');
          recombeeCalls.push({ method, path: p });
          if (method !== 'GET') {
            recombeeWrites.push({ method, path: p });
          }
          if (p === '/items/properties/list/') {
            return new Response(JSON.stringify(RECOMBEE_CATALOG_SCHEMA), { status: 200 });
          }
          if (p === '/items/list/') {
            if (opts.truncateRecombeeCount) {
              const offset = Number(url.searchParams.get('offset') ?? '0');
              const count = Number(url.searchParams.get('count') ?? '500');
              return new Response(JSON.stringify(makeSyntheticPage(offset, count)), { status: 200 });
            }
            return new Response(JSON.stringify(Array.from(recombeeStore.keys())), { status: 200 });
          }
          if (p === '/batch/' && method === 'POST') {
            const parsed = JSON.parse(String(init?.body)) as {
              requests: Array<{ method: string; path: string; params: Record<string, unknown> }>;
            };
            const out = parsed.requests.map((r) => {
              const id = decodeURIComponent(r.path.replace(/^\/items\//, ''));
              const copy = { ...r.params };
              delete copy['!cascadeCreate'];
              recombeeStore.set(id, copy);
              return { code: 200, json: 'ok' };
            });
            return new Response(JSON.stringify(out), { status: 200 });
          }
          if (p.startsWith('/items/') && method === 'GET') {
            const id = decodeURIComponent(p.replace(/^\/items\//, ''));
            const stored = recombeeStore.get(id);
            if (!stored) return new Response('not found', { status: 404 });
            return new Response(JSON.stringify(stored), { status: 200 });
          }
        }

        throw new Error(`Unexpected fetch URL in mock: ${url.toString()}`);
      }) as typeof fetch;

      try {
        await fn({
          call: (payload) =>
            mod.handleRequest(
              new Request('https://test.supabase.co/functions/v1/recombee-sync', {
                method: 'POST',
                headers: { 'x-sync-secret': 'test-sync-secret', 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              }),
            ),
          recombeeWrites,
          recombeeCalls,
          runRecords,
          getLockOwner: () => storedLockOwner,
          indexTable,
          recombeeStore,
        });
      } finally {
        globalThis.fetch = origFetch;
        (globalThis as Record<string, unknown>).Deno = origDeno;
      }
    };

    await test('14. Truncated countItems() fails closed across ping, dry_run, test_import, and seed with zero writes', async () => {
      await runWithMockedEdgeEnv(
        { fullSeedApproved: true, stateMaxItemsLimit: 50_000, truncateRecombeeCount: true },
        async ({ call, recombeeWrites, runRecords, getLockOwner }) => {
          // ping
          const pingRes = await call({ action: 'ping' });
          const pingBody = (await pingRes.json()) as Record<string, any>;
          assert.equal(pingRes.status, 200);
          assert.equal(pingBody.itemCountTruncated, true);
          assert.equal(pingBody.itemCountComplete, false);
          assert.equal(pingBody.quotaCleared, false);
          assert.match(String(pingBody.quotaNote), /incomplete/i);
          assert.match(String(pingBody.quotaNote), /cannot be confirmed/i);

          // dry_run (strictly read-only: zero Supabase run rows, zero Recombee writes)
          const dryRes = await call({ action: 'dry_run' });
          const dryBody = (await dryRes.json()) as Record<string, any>;
          assert.equal(dryRes.status, 200);
          assert.equal(dryBody.ok, false);
          assert.equal(dryBody.readOnly, true);
          assert.equal(dryBody.auditRowWritten, false);
          assert.equal(dryBody.itemCountComplete, false);
          assert.equal(dryBody.quotaCleared, false);
          assert.equal(dryBody.overlappingExistingCount, null);
          assert.equal(dryBody.netNewItemsCount, null);
          assert.equal(dryBody.projectedFinalCount, null);
          assert.equal(dryBody.exceedsConfiguredQuota, null);
          assert.match(String(dryBody.quotaWarning), /incomplete/i);
          assert.equal(runRecords.has(String(dryBody.runId)), false, 'dry_run must NOT write to recombee_sync_runs');

          // test_import
          const testRes = await call({ action: 'test_import' });
          const testBody = (await testRes.json()) as Record<string, any>;
          assert.equal(testRes.status, 409);
          assert.equal(testBody.ok, false);
          assert.equal(testBody.itemCountComplete, false);
          assert.equal(testBody.writesPerformed, 0);
          assert.equal(runRecords.get(String(testBody.runId))?.status, 'stopped_quota');
          assert.equal(getLockOwner(), null, 'Lease must be released when test_import stops on incomplete count');

          // seed
          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          const seedBody = (await seedRes.json()) as Record<string, any>;
          assert.equal(seedRes.status, 409);
          assert.equal(seedBody.ok, false);
          assert.equal(seedBody.itemCountComplete, false);
          assert.equal(seedBody.writesPerformed, 0);
          assert.equal(runRecords.get(String(seedBody.runId))?.status, 'stopped_quota');
          assert.equal(getLockOwner(), null, 'Lease must be released when seed stops on incomplete count');

          assert.equal(recombeeWrites.length, 0, 'Zero Recombee write calls allowed when item count is truncated');
        },
      );
    });

    await test('15. Unset maxItemsLimit blocks approved seed (HTTP 409) without blocking 50-item test_import', async () => {
      await runWithMockedEdgeEnv(
        { fullSeedApproved: true, stateMaxItemsLimit: null, truncateRecombeeCount: false },
        async ({ call, recombeeCalls, runRecords, getLockOwner }) => {
          // seed must be rejected before ANY Recombee call
          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          const seedBody = (await seedRes.json()) as Record<string, any>;
          assert.equal(seedRes.status, 409);
          assert.equal(seedBody.ok, false);
          assert.equal(seedBody.writesPerformed, 0);
          assert.match(String(seedBody.error), /limit/i);
          assert.equal(runRecords.get(String(seedBody.runId))?.status, 'rejected');
          assert.equal(recombeeCalls.length, 0, 'seed without maxItemsLimit must not call Recombee at all');
          assert.equal(getLockOwner(), null);

          // test_import must STILL succeed when count is complete and limit is unset
          const testRes = await call({ action: 'test_import' });
          const testBody = (await testRes.json()) as Record<string, any>;
          assert.equal(testRes.status, 200);
          assert.equal(testBody.ok, true);
          assert.equal(testBody.importedCount, 50);
          assert.equal(testBody.verifiedReadBackCount, 50);
          assert.equal(getLockOwner(), null);
        },
      );
    });

    await test('16. Complete count + configured maxItemsLimit permits normal guarded ping, dry_run, and approved seed', async () => {
      await runWithMockedEdgeEnv(
        { fullSeedApproved: true, stateMaxItemsLimit: null, envMaxItems: '100', truncateRecombeeCount: false },
        async ({ call, recombeeStore, getLockOwner }) => {
          const pingRes = await call({ action: 'ping' });
          const pingBody = (await pingRes.json()) as Record<string, any>;
          assert.equal(pingRes.status, 200);
          assert.equal(pingBody.itemCountComplete, true);
          assert.equal(pingBody.maxItemsLimit, 100);
          assert.equal(pingBody.quotaCleared, true);

          const dryRes = await call({ action: 'dry_run' });
          const dryBody = (await dryRes.json()) as Record<string, any>;
          assert.equal(dryRes.status, 200);
          assert.equal(dryBody.ok, true);
          assert.equal(dryBody.itemCountComplete, true);
          assert.equal(dryBody.quotaCleared, true);
          assert.equal(dryBody.exceedsConfiguredQuota, false);

          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          const seedBody = (await seedRes.json()) as Record<string, any>;
          assert.equal(seedRes.status, 200);
          assert.equal(seedBody.ok, true);
          assert.equal(seedBody.upserted, 50);
          assert.equal(recombeeStore.size, 50);
          assert.equal(getLockOwner(), null);
        },
      );
    });

    await test('17. Dry payload validation matches all 20 registered Recombee types and catches malformed values', async () => {
      const mapped = await mapTmdbToRecombeeItem(
        {
          id: 550,
          title: 'Fight Club',
          original_title: 'Fight Club',
          genre_ids: [18, 53],
          release_date: '1999-10-15',
          original_language: 'en',
          production_countries: [{ iso_3166_1: 'US' }],
          vote_average: 8.44,
          vote_count: 29000,
          popularity: 95.123,
          adult: false,
          release_dates: {
            results: [{ iso_3166_1: 'US', release_dates: [{ certification: 'R', type: 3 }] }],
          },
        },
        'movie',
        '2026-12-23T10:42:43.987Z',
      );

      assert.equal(mapped.values.releaseDate, '1999-10-15T00:00:00Z');
      assert.equal(mapped.values.syncedAt, '2026-12-23T10:42:43Z');
      assert.equal(formatUtcRfc3339Seconds('2026-12-23T10:42:43.123Z'), '2026-12-23T10:42:43Z');
      assert.deepEqual(mapped.values.genres, ['Drama', 'Thriller']);
      assert.deepEqual(mapped.values.genreIds, ['18', '53']);
      assert.deepEqual(mapped.values.originCountries, ['US']);
      assert.equal(typeof mapped.values.releaseYear, 'number');
      assert.equal(Number.isInteger(mapped.values.releaseYear), true);
      assert.equal(typeof mapped.values.voteCount, 'number');
      assert.equal(Number.isInteger(mapped.values.voteCount), true);
      assert.equal(typeof mapped.values.adult, 'boolean');
      assert.equal(typeof mapped.values.isAnime, 'boolean');

      const validCheck = validateCatalogValuesAgainstSchema(
        mapped.values as unknown as Record<string, unknown>,
        RECOMBEE_CATALOG_SCHEMA,
      );
      assert.equal(validCheck.valid, true, JSON.stringify(validCheck.issues));

      // Reject null on set, float on int, invalid timestamp, unknown key
      const badCheck = validateCatalogValuesAgainstSchema(
        {
          ...mapped.values,
          genres: null,
          releaseYear: 1999.5,
          syncedAt: '2026-12-23',
          unexpectedProp: 'nope',
        } as unknown as Record<string, unknown>,
        RECOMBEE_CATALOG_SCHEMA,
      );
      assert.equal(badCheck.valid, false);
      assert.equal(badCheck.issues.length, 4);
      assert.ok(badCheck.issues.some((i) => i.property === 'genres'));
      assert.ok(badCheck.issues.some((i) => i.property === 'releaseYear'));
      assert.ok(badCheck.issues.some((i) => i.property === 'syncedAt'));
      assert.ok(badCheck.issues.some((i) => i.property === 'unexpectedProp'));
    });

    await test('18. formatCatalogItemIdForPath preserves colons and batch errors preserve sanitized responseJson', async () => {
      assert.equal(formatCatalogItemIdForPath('tmdb:movie:550'), 'tmdb:movie:550');
      assert.equal(formatCatalogItemIdForPath('tmdb:tv:1399'), 'tmdb:tv:1399');
      assert.throws(() => formatCatalogItemIdForPath('tmdb:movie:-5'));
      assert.throws(() => formatCatalogItemIdForPath('tmdb:movie:1/../../evil'));

      let capturedBatchBody: Record<string, any> | null = null;
      const client = new RecombeeClient({
        databaseId: 'ultra-prod-db-secret',
        privateToken: 'super-private-token-xyz',
        regionHost: 'rapi-eu-west.recombee.com',
        fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(String(input));
          assert.equal(url.pathname, '/ultra-prod-db-secret/batch/');
          capturedBatchBody = JSON.parse(String(init?.body)) as Record<string, any>;
          return new Response(
            JSON.stringify([
              {
                code: 400,
                json: {
                  message: 'Bad Request',
                  details: 'Invalid value for property releaseDate using super-private-token-xyz',
                  authorization: 'Bearer leak-me',
                },
              },
            ]),
            { status: 200 },
          );
        }) as typeof fetch,
      });

      const res = await client.setItemValuesBatch(
        [{ itemId: 'tmdb:movie:550', values: { title: 'Fight Club', releaseDate: '1999-10-15T00:00:00Z' } }],
        { batchSize: 1, cascadeCreate: true },
      );

      assert.equal(capturedBatchBody?.requests?.[0]?.method, 'POST');
      assert.equal(capturedBatchBody?.requests?.[0]?.path, '/items/tmdb:movie:550');
      assert.equal(capturedBatchBody?.requests?.[0]?.params?.['!cascadeCreate'], true);

      assert.equal(res.succeeded.length, 0);
      assert.equal(res.failed.length, 1);
      const failure = res.failed[0];
      assert.equal(failure.code, 400);
      assert.equal(failure.method, 'POST');
      assert.equal(failure.path, '/items/tmdb:movie:550');
      assert.match(failure.error, /Invalid value for property releaseDate/);
      assert.ok(!failure.error.includes('super-private-token-xyz'));
      assert.ok(!failure.error.includes('leak-me'));
      assert.equal((failure.responseJson as Record<string, unknown>).authorization, '[REDACTED]');
      assert.equal((failure.responseJson as Record<string, unknown>).details, 'Invalid value for property releaseDate using [REDACTED]');
    });

    await test('19. Controlled test_import supports dryValidateOnly, 1-item, 5-item, and keeps hard cap at 50', async () => {
      await runWithMockedEdgeEnv(
        { fullSeedApproved: false, stateMaxItemsLimit: null, truncateRecombeeCount: false },
        async ({ call, recombeeWrites, recombeeStore, getLockOwner }) => {
          // Step A: dry validation only (5 items, zero writes)
          const dryValRes = await call({ action: 'test_import', sampleSize: 5, dryValidateOnly: true });
          const dryValBody = (await dryValRes.json()) as Record<string, any>;
          assert.equal(dryValRes.status, 200);
          assert.equal(dryValBody.ok, true);
          assert.equal(dryValBody.dryValidateOnly, true);
          assert.equal(dryValBody.writesPerformed, 0);
          assert.equal(dryValBody.validatedCount, 5);
          assert.equal(dryValBody.invalidItemCount, 0);
          assert.equal(dryValBody.schemaMismatches.length, 0);
          assert.equal(dryValBody.sampleFieldTypes.syncedAt, 'timestamp-string');
          assert.equal(dryValBody.sampleFieldTypes.genres, 'array<string>');
          assert.equal(dryValBody.batchRequestPreview[0].method, 'POST');
          assert.match(dryValBody.batchRequestPreview[0].path, /^\/items\/tmdb:(movie|tv):\d+$/);
          assert.equal(recombeeWrites.length, 0);

          // Step B: 1 item
          const oneRes = await call({ action: 'test_import', sampleSize: 1 });
          const oneBody = (await oneRes.json()) as Record<string, any>;
          assert.equal(oneRes.status, 200);
          assert.equal(oneBody.ok, true);
          assert.equal(oneBody.attemptedCount, 1);
          assert.equal(oneBody.batchAcceptedCount, 1);
          assert.equal(oneBody.verifiedReadBackCount, 1);
          assert.equal(recombeeStore.size, 1);
          assert.equal(oneBody.fullSeedTriggered, false);

          // Step C: 5 items
          const fiveRes = await call({ action: 'test_import', sampleSize: 5 });
          const fiveBody = (await fiveRes.json()) as Record<string, any>;
          assert.equal(fiveRes.status, 200);
          assert.equal(fiveBody.ok, true);
          assert.equal(fiveBody.attemptedCount, 5);
          assert.equal(fiveBody.verifiedReadBackCount, 5);
          assert.equal(recombeeStore.size, 5);

          // Step D: sampleSize above 50 is clamped to 50
          const clampRes = await call({ action: 'test_import', sampleSize: 999 });
          const clampBody = (await clampRes.json()) as Record<string, any>;
          assert.equal(clampRes.status, 200);
          assert.equal(clampBody.requestedSampleSize, 50);
          assert.equal(clampBody.attemptedCount, 50);
          assert.equal(getLockOwner(), null);

          // Full seed remains blocked
          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          assert.equal(seedRes.status, 403);
        },
      );
    });

    await test('20. Batch 400 failure preserves full sanitized error JSON and records failed item for retry', async () => {
      await runWithMockedEdgeEnv(
        { fullSeedApproved: false, stateMaxItemsLimit: null, truncateRecombeeCount: false },
        async ({ call, runRecords, indexTable }) => {
          const prevFetch = globalThis.fetch;
          globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = new URL(String(input));
            if (url.hostname === 'rapi-eu-west.recombee.com' && url.pathname.endsWith('/batch/')) {
              const parsed = JSON.parse(String(init?.body)) as { requests: Array<unknown> };
              return new Response(
                JSON.stringify(
                  parsed.requests.map(() => ({
                    code: 400,
                    json: {
                      message: 'Bad Request',
                      details: 'Synthetic rejection for retry test',
                      privateToken: 'ultra-test-token',
                    },
                  })),
                ),
                { status: 200 },
              );
            }
            return prevFetch(input, init);
          }) as typeof fetch;

          try {
            const res = await call({ action: 'test_import', sampleSize: 2 });
            const body = (await res.json()) as Record<string, any>;
            assert.equal(res.status, 200);
            assert.equal(body.ok, false);
            assert.equal(body.attemptedCount, 2);
            assert.equal(body.batchAcceptedCount, 0);
            assert.equal(body.failedCount, 2);
            assert.equal(body.batchFailures.length, 2);
            assert.equal(body.batchFailures[0].code, 400);
            assert.match(body.batchFailures[0].error, /Synthetic rejection for retry test/);
            assert.equal(body.batchFailures[0].responseJson.privateToken, '[REDACTED]');

            const runRec = runRecords.get(String(body.runId));
            assert.equal(runRec?.status, 'partial');
            const meta = runRec?.metadata as Record<string, any>;
            assert.equal(meta.batchFailures.length, 2);

            const indexRows = Array.from(indexTable.values());
            assert.equal(indexRows.length, 2);
            for (const row of indexRows) {
              assert.equal(row.sync_status, 'failed');
              assert.equal(row.retry_count, 1);
              assert.match(String(row.last_error), /HTTP 400/);
              assert.match(String(row.last_error), /Synthetic rejection for retry test/);
              assert.ok(!String(row.last_error).includes('ultra-test-token'));
            }
          } finally {
            globalThis.fetch = prevFetch;
          }
        },
      );
    });

    await test('21. dry_run is strictly read-only and quota accounting does not double-count overlapping existing Recombee IDs', async () => {
      // Scenario A: 50 existing items where ALL 50 overlap the 50-item target, limit = 50
      await runWithMockedEdgeEnv(
        { fullSeedApproved: true, stateMaxItemsLimit: 50, truncateRecombeeCount: false },
        async ({ call, recombeeStore, recombeeWrites, runRecords, indexTable, getLockOwner }) => {
          // Seed 50 items into Recombee store matching the mock TMDB IDs (6 animeM, 6 animeS, 23 movie, 15 tv)
          for (let i = 1; i <= 6; i++) recombeeStore.set(`tmdb:movie:${100 + i}`, { sourceHash: 'old-hash' });
          for (let i = 1; i <= 23; i++) recombeeStore.set(`tmdb:movie:${200 + i}`, { sourceHash: 'old-hash' });
          for (let i = 1; i <= 6; i++) recombeeStore.set(`tmdb:tv:${300 + i}`, { sourceHash: 'old-hash' });
          for (let i = 1; i <= 15; i++) recombeeStore.set(`tmdb:tv:${400 + i}`, { sourceHash: 'old-hash' });
          assert.equal(recombeeStore.size, 50);

          const dryRes = await call({ action: 'dry_run' });
          const dryBody = (await dryRes.json()) as Record<string, any>;
          assert.equal(dryRes.status, 200);
          assert.equal(dryBody.ok, true);
          assert.equal(dryBody.readOnly, true);
          assert.equal(dryBody.writesPerformed, 0);
          assert.equal(dryBody.auditRowWritten, false);
          assert.equal(dryBody.currentRecombeeCount.count, 50);
          assert.equal(dryBody.selectedCounts.total, 50);
          assert.equal(dryBody.overlappingExistingCount, 50);
          assert.equal(dryBody.netNewItemsCount, 0);
          assert.equal(dryBody.projectedFinalCount, 50);
          assert.equal(dryBody.exceedsConfiguredQuota, false);
          assert.equal(dryBody.quotaCleared, true);
          assert.equal(recombeeWrites.length, 0, 'dry_run must perform zero Recombee writes');
          assert.equal(runRecords.size, 0, 'dry_run must perform zero recombee_sync_runs writes');
          assert.equal(indexTable.size, 0, 'dry_run must perform zero recombee_catalog_index writes');
          assert.equal(getLockOwner(), null, 'dry_run must not acquire a lease lock');

          // seed with changed hashes (none in indexTable yet, so all 50 are in toUpload)
          // MUST NOT double-count existing overlapping items: 50 existing + 0 net new = 50 <= 50!
          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          const seedBody = (await seedRes.json()) as Record<string, any>;
          assert.equal(seedRes.status, 200);
          assert.equal(seedBody.ok, true);
          assert.equal(seedBody.upserted, 50);
          assert.equal(recombeeStore.size, 50);
        },
      );

      // Scenario B: 50 existing items where 2 are OUTSIDE the 50-item target (48 overlap) and limit = 50
      await runWithMockedEdgeEnv(
        { fullSeedApproved: true, stateMaxItemsLimit: 50, truncateRecombeeCount: false },
        async ({ call, recombeeStore, recombeeWrites, runRecords, indexTable }) => {
          for (let i = 1; i <= 6; i++) recombeeStore.set(`tmdb:movie:${100 + i}`, { sourceHash: 'old' });
          for (let i = 1; i <= 21; i++) recombeeStore.set(`tmdb:movie:${200 + i}`, { sourceHash: 'old' });
          for (let i = 1; i <= 6; i++) recombeeStore.set(`tmdb:tv:${300 + i}`, { sourceHash: 'old' });
          for (let i = 1; i <= 15; i++) recombeeStore.set(`tmdb:tv:${400 + i}`, { sourceHash: 'old' });
          recombeeStore.set('tmdb:movie:999901', { sourceHash: 'external-1' });
          recombeeStore.set('tmdb:tv:999902', { sourceHash: 'external-2' });
          assert.equal(recombeeStore.size, 50);

          const dryRes = await call({ action: 'dry_run' });
          const dryBody = (await dryRes.json()) as Record<string, any>;
          assert.equal(dryRes.status, 200);
          assert.equal(dryBody.ok, false);
          assert.equal(dryBody.readOnly, true);
          assert.equal(dryBody.auditRowWritten, false);
          assert.equal(dryBody.overlappingExistingCount, 48);
          assert.equal(dryBody.netNewItemsCount, 2);
          assert.equal(dryBody.projectedFinalCount, 52);
          assert.equal(dryBody.exceedsConfiguredQuota, true);
          assert.equal(dryBody.quotaCleared, false);
          assert.match(String(dryBody.quotaWarning), /Projected final count \(52\)/);
          assert.equal(recombeeWrites.length, 0);
          assert.equal(runRecords.size, 0);
          assert.equal(indexTable.size, 0);

          // seed must halt with 409 and projectedFinalCount = 52 > 50 (zero writes)
          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          const seedBody = (await seedRes.json()) as Record<string, any>;
          assert.equal(seedRes.status, 409);
          assert.equal(seedBody.ok, false);
          assert.equal(seedBody.quotaExceeded, true);
          assert.equal(seedBody.existingItemCount, 50);
          assert.equal(seedBody.pendingUploadCount, 50);
          assert.equal(seedBody.overlappingExistingUploadCount, 48);
          assert.equal(seedBody.netNewToCreate, 2);
          assert.equal(seedBody.projectedFinalCount, 52);
          assert.equal(seedBody.writesPerformed, 0);
          assert.equal(recombeeWrites.length, 0);
        },
      );
    });

    await test('22. Final safety checks: malformed/duplicate /items/list/ fails closed, exact hardCap truncates, seed reconciles missing Recombee items, and dry_run writes nothing on error', async () => {
      const makeListClient = (handler: (offset: number, count: number) => unknown) =>
        new RecombeeClient({
          databaseId: 'ultra-test-db',
          privateToken: 'ultra-test-token',
          regionHost: 'rapi-eu-west.recombee.com',
          fetchImpl: (async (input: RequestInfo | URL) => {
            const url = new URL(String(input));
            const offset = Number(url.searchParams.get('offset') ?? '0');
            const count = Number(url.searchParams.get('count') ?? '50');
            return new Response(JSON.stringify(handler(offset, count)), { status: 200 });
          }) as typeof fetch,
        });

      // 1a. Non-array response fails closed (never reported as empty catalogue)
      await assert.rejects(
        () => makeListClient(() => ({ items: [] })).listAllItemIds(),
        /not an array/i,
      );

      // 1b. Empty string entry fails closed
      await assert.rejects(
        () => makeListClient(() => ['tmdb:movie:1', '   ']).listAllItemIds(),
        /unexpected entry/i,
      );

      // 1c. Invalid object entry (missing itemId) fails closed
      await assert.rejects(
        () => makeListClient(() => ['tmdb:movie:1', { id: 'tmdb:movie:2' }]).listAllItemIds(),
        /unexpected entry/i,
      );

      // 1d. Over-sized page fails closed
      await assert.rejects(
        () =>
          makeListClient((_o, count) =>
            Array.from({ length: count + 1 }, (_, i) => `tmdb:movie:${i + 1}`),
          ).listAllItemIds({ pageSize: 50, hardCap: 100 }),
        /returned 51 entries/i,
      );

      // 1e. Duplicate ID across pages fails closed
      await assert.rejects(
        () =>
          makeListClient((offset) => {
            if (offset === 0) return Array.from({ length: 50 }, (_, i) => `tmdb:movie:${i + 1}`);
            return ['tmdb:movie:50', 'tmdb:movie:51'];
          }).listAllItemIds({ pageSize: 50, hardCap: 200 }),
        /duplicate item ID/i,
      );

      // 1f. Exact non-multiple hardCap (75 items with pageSize=50, hardCap=75) requests 50 then 25 and returns truncated: true
      const requestedCounts: number[] = [];
      const exactCapClient = new RecombeeClient({
        databaseId: 'ultra-test-db',
        privateToken: 'ultra-test-token',
        regionHost: 'rapi-eu-west.recombee.com',
        fetchImpl: (async (input: RequestInfo | URL) => {
          const url = new URL(String(input));
          const offset = Number(url.searchParams.get('offset') ?? '0');
          const count = Number(url.searchParams.get('count') ?? '50');
          requestedCounts.push(count);
          return new Response(
            JSON.stringify(Array.from({ length: count }, (_, i) => `tmdb:movie:${offset + i + 1}`)),
            { status: 200 },
          );
        }) as typeof fetch,
      });
      const exactCapRes = await exactCapClient.listAllItemIds({ pageSize: 50, hardCap: 75 });
      assert.deepEqual(requestedCounts, [50, 25]);
      assert.equal(exactCapRes.count, 75);
      assert.equal(exactCapRes.truncated, true);

      // 2. dry_run performs zero writes even when /items/list/ throws a malformed response error
      await runWithMockedEdgeEnv(
        { fullSeedApproved: false, stateMaxItemsLimit: 100, truncateRecombeeCount: false },
        async ({ call, recombeeWrites, runRecords, indexTable, getLockOwner }) => {
          const prevFetch = globalThis.fetch;
          globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = new URL(String(input));
            if (url.hostname === 'rapi-eu-west.recombee.com' && url.pathname.endsWith('/items/list/')) {
              return new Response(JSON.stringify({ unexpected: true }), { status: 200 });
            }
            return prevFetch(input, init);
          }) as typeof fetch;

          try {
            const res = await call({ action: 'dry_run' });
            const body = (await res.json()) as Record<string, any>;
            assert.equal(res.status, 502);
            assert.equal(body.ok, false);
            assert.equal(body.writesPerformed, 0);
            assert.equal(body.auditRowWritten, false);
            assert.equal(recombeeWrites.length, 0);
            assert.equal(runRecords.size, 0);
            assert.equal(indexTable.size, 0);
            assert.equal(getLockOwner(), null);
          } finally {
            globalThis.fetch = prevFetch;
          }
        },
      );

      // 3. seed reconciles items marked synced with matching sourceHash in Supabase when missing from Recombee
      await runWithMockedEdgeEnv(
        { fullSeedApproved: true, stateMaxItemsLimit: 50, truncateRecombeeCount: false },
        async ({ call, recombeeStore, indexTable, recombeeWrites }) => {
          // First seed populates all 50 items and records their exact sourceHash in indexTable
          const firstSeedRes = await call({ action: 'seed', confirmFullSeed: true });
          const firstSeedBody = (await firstSeedRes.json()) as Record<string, any>;
          assert.equal(firstSeedRes.status, 200);
          assert.equal(firstSeedBody.upserted, 50);
          assert.equal(firstSeedBody.reconciledMissingCount, 0);
          assert.equal(recombeeStore.size, 50);

          // Simulate drift: delete 2 items directly in Recombee while leaving them marked synced with identical hashes in Supabase
          recombeeStore.delete('tmdb:movie:201');
          recombeeStore.delete('tmdb:tv:401');
          assert.equal(recombeeStore.size, 48);
          assert.equal(indexTable.get('tmdb:movie:201')?.sync_status, 'synced');
          assert.equal(indexTable.get('tmdb:tv:401')?.sync_status, 'synced');

          // Second seed MUST detect both missing items, re-upload them (not skip as unchanged), and restore count to 50 <= 50
          const secondSeedRes = await call({ action: 'seed', confirmFullSeed: true });
          const secondSeedBody = (await secondSeedRes.json()) as Record<string, any>;
          assert.equal(secondSeedRes.status, 200);
          assert.equal(secondSeedBody.ok, true);
          assert.equal(secondSeedBody.reconciledMissingCount, 2);
          assert.equal(secondSeedBody.upserted, 2);
          assert.equal(secondSeedBody.skippedUnchanged, 48);
          assert.equal(recombeeStore.has('tmdb:movie:201'), true);
          assert.equal(recombeeStore.has('tmdb:tv:401'), true);
          assert.equal(recombeeStore.size, 50);

          // Now verify quota halt when missing item reconciliation pushes projected count above maxItemsLimit
          recombeeStore.delete('tmdb:movie:202');
          recombeeStore.set('tmdb:movie:999999', { sourceHash: 'extra' }); // total still 50 in Recombee, but 1 extra unrelated item
          const writesBefore = recombeeWrites.length;
          const haltedRes = await call({ action: 'seed', confirmFullSeed: true });
          const haltedBody = (await haltedRes.json()) as Record<string, any>;
          assert.equal(haltedRes.status, 409);
          assert.equal(haltedBody.ok, false);
          assert.equal(haltedBody.quotaExceeded, true);
          assert.equal(haltedBody.reconciledMissingCount, 1);
          assert.equal(haltedBody.netNewToCreate, 1);
          assert.equal(haltedBody.projectedFinalCount, 51);
          assert.equal(haltedBody.writesPerformed, 0);
          assert.equal(recombeeWrites.length, writesBefore, 'Halted seed must perform zero Recombee writes');
        },
      );
    });

    await test('23. dry_run returns ok=false whenever quotaCleared is not true (including unknown maxItemsLimit)', async () => {
      await runWithMockedEdgeEnv(
        { fullSeedApproved: false, stateMaxItemsLimit: null, truncateRecombeeCount: false },
        async ({ call, recombeeWrites, runRecords, indexTable, getLockOwner }) => {
          const dryRes = await call({ action: 'dry_run' });
          const dryBody = (await dryRes.json()) as Record<string, any>;
          assert.equal(dryRes.status, 200);
          assert.equal(dryBody.itemCountComplete, true);
          assert.equal(dryBody.maxItemsLimit, null);
          assert.equal(dryBody.quotaCleared, false);
          assert.equal(dryBody.ok, false, 'dry_run must NOT return ok=true when quotaCleared is false');
          assert.equal(dryBody.readOnly, true);
          assert.equal(dryBody.writesPerformed, 0);
          assert.equal(dryBody.auditRowWritten, false);
          assert.match(String(dryBody.quotaWarning), /cannot be confirmed/i);
          assert.equal(recombeeWrites.length, 0);
          assert.equal(runRecords.size, 0);
          assert.equal(indexTable.size, 0);
          assert.equal(getLockOwner(), null);
        },
      );
    });

    await test('24. Phase 1 target hard cap (3000/2000/750/750, max 6500) rejects invalid/oversized configs without clamping', async () => {
      // Valid exact maximum and omitted defaults
      const makeState = (targets: unknown) => ({ config: { targets } });
      assert.deepEqual(mod.resolveTargets(null), {
        movies: 3000,
        tv: 2000,
        animeMovies: 750,
        animeSeries: 750,
        total: 6500,
      });
      assert.deepEqual(
        mod.resolveTargets(makeState({ movies: 3000, tv: 2000, animeMovies: 750, animeSeries: 750, total: 6500 })),
        { movies: 3000, tv: 2000, animeMovies: 750, animeSeries: 750, total: 6500 },
      );

      const invalidConfigs: unknown[] = [
        { movies: 3001, tv: 2000, animeMovies: 750, animeSeries: 750 },
        { movies: 3000, tv: 2001, animeMovies: 750, animeSeries: 750 },
        { movies: 3000, tv: 2000, animeMovies: 751, animeSeries: 750 },
        { movies: 3000, tv: 2000, animeMovies: 750, animeSeries: 751 },
        { movies: -1, tv: 100, animeMovies: 10, animeSeries: 10 },
        { movies: 100.5, tv: 100, animeMovies: 10, animeSeries: 10 },
        { movies: '100', tv: 100, animeMovies: 10, animeSeries: 10 },
        { movies: null, tv: 100, animeMovies: 10, animeSeries: 10 },
        { movies: 20, tv: 20, animeMovies: 5, animeSeries: 5, total: 60 },
        { movies: 20, tv: 20, animeMovies: 5, animeSeries: 5, total: 6501 },
        { movies: 20, tv: 20, animeMovies: 5, animeSeries: 5, total: 50.5 },
        [],
        null,
        'invalid',
      ];
      for (const badTargets of invalidConfigs) {
        assert.throws(
          () => mod.resolveTargets(makeState(badTargets)),
          (err: unknown) => err instanceof mod.ConfigurationError && err.status === 409,
          `Expected ConfigurationError(409) for targets=${JSON.stringify(badTargets)}`,
        );
      }

      // End-to-end handler rejection across dry_run, seed, ping, init_schema with zero writes
      await runWithMockedEdgeEnv(
        {
          fullSeedApproved: true,
          stateMaxItemsLimit: 10000,
          truncateRecombeeCount: false,
          hasTargetsOverride: true,
          targetsOverride: { movies: 3500, tv: 2000, animeMovies: 750, animeSeries: 750, total: 7000 },
        },
        async ({ call, recombeeWrites, runRecords, getLockOwner }) => {
          const dryRes = await call({ action: 'dry_run' });
          const dryBody = (await dryRes.json()) as Record<string, any>;
          assert.equal(dryRes.status, 409);
          assert.equal(dryBody.ok, false);
          assert.equal(dryBody.readOnly, true);
          assert.equal(dryBody.writesPerformed, 0);
          assert.equal(dryBody.auditRowWritten, false);
          assert.match(String(dryBody.error), /hard cap/i);

          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          const seedBody = (await seedRes.json()) as Record<string, any>;
          assert.equal(seedRes.status, 409);
          assert.equal(seedBody.ok, false);
          assert.equal(seedBody.writesPerformed, 0);

          const pingRes = await call({ action: 'ping' });
          const pingBody = (await pingRes.json()) as Record<string, any>;
          assert.equal(pingRes.status, 409);
          assert.equal(pingBody.ok, false);
          assert.equal(pingBody.quotaCleared, false);

          const initRes = await call({ action: 'init_schema' });
          const initBody = (await initRes.json()) as Record<string, any>;
          assert.equal(initRes.status, 409);
          assert.equal(initBody.ok, false);
          assert.equal(initBody.writesPerformed, 0);

          assert.equal(recombeeWrites.length, 0);
          assert.equal(runRecords.size, 0);
          assert.equal(getLockOwner(), null);
        },
      );
    });

    await test('25. Invalid explicitly-set RECOMBEE_MAX_ITEMS fails closed without falling back to DB limit', async () => {
      const dbState = { max_items_limit: 6500 };

      // Valid env overrides & unset fallback
      assert.equal(mod.getEffectiveMaxItems(dbState, () => undefined), 6500);
      assert.equal(mod.getEffectiveMaxItems({ max_items_limit: null }, () => undefined), null);
      assert.equal(mod.getEffectiveMaxItems(null, () => undefined), null);
      assert.equal(mod.getEffectiveMaxItems(dbState, () => ' 1200 '), 1200);

      // Invalid explicit env strings (including 0) must throw instead of falling back to 6500
      const invalidEnvValues = [
        '',
        '   ',
        '0',
        '00',
        '-1',
        '6500.5',
        'abc',
        '1e4',
        '0x10',
        '100items',
        'secret-token-like-value',
        '99999999999999999999999',
      ];
      for (const badEnv of invalidEnvValues) {
        assert.throws(
          () => mod.getEffectiveMaxItems(dbState, () => badEnv),
          (err: unknown) => {
            if (!(err instanceof mod.ConfigurationError) || err.status !== 409) return false;
            if (!/positive/i.test(err.message)) return false;
            if (badEnv.trim().length > 0 && err.message.includes(badEnv.trim())) return false;
            return true;
          },
          `Expected sanitized ConfigurationError(409) for RECOMBEE_MAX_ITEMS=${JSON.stringify(badEnv)}`,
        );
      }

      // Invalid DB limit (including 0) when env is unset must also fail closed
      assert.throws(
        () => mod.getEffectiveMaxItems({ max_items_limit: 0 }, () => undefined),
        (err: unknown) => err instanceof mod.ConfigurationError && err.status === 409 && /positive/i.test(err.message),
      );
      assert.throws(
        () => mod.getEffectiveMaxItems({ max_items_limit: -5 }, () => undefined),
        (err: unknown) => err instanceof mod.ConfigurationError && err.status === 409 && /positive/i.test(err.message),
      );
      assert.throws(
        () => mod.getEffectiveMaxItems({ max_items_limit: 12.5 }, () => undefined),
        (err: unknown) => err instanceof mod.ConfigurationError && err.status === 409 && /positive/i.test(err.message),
      );

      // End-to-end handler check: invalid RECOMBEE_MAX_ITEMS blocks ping, dry_run, test_import, and seed despite valid DB limit
      await runWithMockedEdgeEnv(
        { fullSeedApproved: true, stateMaxItemsLimit: 6500, envMaxItems: 'invalid-limit', truncateRecombeeCount: false },
        async ({ call, recombeeWrites, recombeeCalls, runRecords, getLockOwner }) => {
          const pingRes = await call({ action: 'ping' });
          const pingBody = (await pingRes.json()) as Record<string, any>;
          assert.equal(pingRes.status, 409);
          assert.equal(pingBody.ok, false);
          assert.equal(pingBody.quotaCleared, false);
          assert.ok(!String(pingBody.error).includes('invalid-limit'));

          const dryRes = await call({ action: 'dry_run' });
          const dryBody = (await dryRes.json()) as Record<string, any>;
          assert.equal(dryRes.status, 409);
          assert.equal(dryBody.ok, false);
          assert.equal(dryBody.readOnly, true);
          assert.equal(dryBody.writesPerformed, 0);
          assert.equal(dryBody.auditRowWritten, false);

          const testRes = await call({ action: 'test_import' });
          const testBody = (await testRes.json()) as Record<string, any>;
          assert.equal(testRes.status, 409);
          assert.equal(testBody.ok, false);
          assert.equal(testBody.writesPerformed, 0);

          const seedRes = await call({ action: 'seed', confirmFullSeed: true });
          const seedBody = (await seedRes.json()) as Record<string, any>;
          assert.equal(seedRes.status, 409);
          assert.equal(seedBody.ok, false);
          assert.equal(seedBody.writesPerformed, 0);

          assert.equal(recombeeCalls.length, 0);
          assert.equal(recombeeWrites.length, 0);
          assert.equal(runRecords.size, 0);
          assert.equal(getLockOwner(), null);
        },
      );
    });
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }

  console.log(`\nALL ${passed} PHASE 1 TESTS PASSED.`);
}

run().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
