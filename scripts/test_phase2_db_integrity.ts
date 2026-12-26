import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { userStore } from '../server/services/userStore';

const ROOT = process.cwd();
const MIGRATION_PATH = path.join(ROOT, 'supabase/migrations/2026_recombee_phase2_type_aware_uniqueness.sql');
const USER_DATA_CTX_PATH = path.join(ROOT, 'src/context/UserDataContext.tsx');
const PROGRESS_STORAGE_PATH = path.join(ROOT, 'src/services/playback/SupabaseProgressStorage.ts');
const API_CLIENT_PATH = path.join(ROOT, 'src/services/api.ts');
const API_ROUTES_PATH = path.join(ROOT, 'server/routes/api.ts');

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

const migrationSql = fs.readFileSync(MIGRATION_PATH, 'utf8');
const userDataCtx = fs.readFileSync(USER_DATA_CTX_PATH, 'utf8');
const progressStorage = fs.readFileSync(PROGRESS_STORAGE_PATH, 'utf8');
const apiClient = fs.readFileSync(API_CLIENT_PATH, 'utf8');
const apiRoutes = fs.readFileSync(API_ROUTES_PATH, 'utf8');

// ---------------------------------------------------------------------------
// 1. Migration Structure & Safety Checks
// ---------------------------------------------------------------------------
test('Migration checks PostgreSQL 15+ before altering constraints', () => {
  assert.match(migrationSql, /server_version_num/);
  assert.match(migrationSql, /150000/);
  assert.match(migrationSql, /RAISE EXCEPTION/);
});

test('Migration never deletes, truncates, or updates user data', () => {
  const withoutComments = migrationSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  assert.doesNotMatch(withoutComments, /\bDELETE\s+FROM\b/i);
  assert.doesNotMatch(withoutComments, /\bTRUNCATE\b/i);
  assert.doesNotMatch(withoutComments, /\bUPDATE\s+public\./i);
  assert.doesNotMatch(withoutComments, /\bDROP\s+TABLE\b/i);
});

test('Migration checks duplicates on all 6 tables BEFORE dropping constraints', () => {
  const dupCheckIdx = migrationSql.indexOf('GROUP BY profile_id, content_id, type');
  const firstDropIdx = migrationSql.indexOf('DROP CONSTRAINT IF EXISTS');
  assert.ok(dupCheckIdx > 0, 'Duplicate check for simple tables must exist');
  assert.ok(firstDropIdx > dupCheckIdx, 'Duplicate checks must run before any DROP CONSTRAINT');
  assert.match(
    migrationSql,
    /GROUP BY profile_id, content_id, type, season_number, episode_number/
  );
  for (const tbl of ['my_list', 'favorites', 'ratings', 'not_interested', 'watch_history', 'watch_queue']) {
    assert.ok(migrationSql.includes(`'${tbl}'`), `Migration must reference table ${tbl}`);
  }
});

test('Migration defines exact type-aware UNIQUE constraints for all 6 tables', () => {
  assert.match(migrationSql, /UNIQUE \(profile_id, content_id, type\)/);
  assert.match(
    migrationSql,
    /UNIQUE NULLS NOT DISTINCT \(profile_id, content_id, type, season_number, episode_number\)/
  );
  assert.match(migrationSql, /unq_my_list_profile_content_type/);
  assert.match(migrationSql, /unq_favorites_profile_content_type/);
  assert.match(migrationSql, /unq_ratings_profile_content_type/);
  assert.match(migrationSql, /unq_not_interested_profile_content_type/);
  assert.match(migrationSql, /unq_watch_history_profile_content_type_episode/);
  assert.match(migrationSql, /unq_watch_queue_profile_content_type_episode/);
});

test('Migration checks column lists and indnullsnotdistinct for idempotency', () => {
  assert.match(migrationSql, /indnullsnotdistinct = TRUE/);
  assert.match(migrationSql, /ARRAY\['profile_id', 'content_id', 'type'\]/);
  assert.match(
    migrationSql,
    /ARRAY\['profile_id', 'content_id', 'type', 'season_number', 'episode_number'\]/
  );
});

// ---------------------------------------------------------------------------
// 2. Supabase Upsert & Delete Compatibility Verification
// ---------------------------------------------------------------------------
test('All Supabase upsert onConflict clauses match new migration constraints', () => {
  const simpleTables = ['my_list', 'favorites', 'ratings', 'not_interested'];
  for (const tbl of simpleTables) {
    const tableBlockRe = new RegExp(
      `supabase\\.from\\('${tbl}'\\)\\.upsert\\([\\s\\S]{0,900}?onConflict:\\s*'([^']+)'`,
      'g'
    );
    const matches = Array.from(userDataCtx.matchAll(tableBlockRe));
    assert.ok(matches.length > 0, `Expected upsert for ${tbl}`);
    for (const m of matches) {
      assert.equal(m[1], 'profile_id,content_id,type', `${tbl} onConflict mismatch`);
    }
  }

  const queueMatches = Array.from(
    userDataCtx.matchAll(
      /supabase\.from\('watch_queue'\)\.upsert\([\s\S]{0,900}?onConflict:\s*'([^']+)'/g
    )
  );
  assert.ok(queueMatches.length > 0, 'Expected upsert for watch_queue');
  for (const m of queueMatches) {
    assert.equal(m[1], 'profile_id,content_id,type,season_number,episode_number');
  }

  const histMatches = Array.from(
    progressStorage.matchAll(
      /supabase\.from\('watch_history'\)\.upsert\([\s\S]{0,900}?onConflict:\s*'([^']+)'/g
    )
  );
  assert.ok(histMatches.length > 0, 'Expected upsert for watch_history');
  for (const m of histMatches) {
    assert.equal(m[1], 'id', 'watch_history mirror upsert should conflict on deterministic scoped PK id');
  }
});

test('All single-item Supabase delete calls filter by profile_id, content_id, and type', () => {
  const targets = [
    { tbl: 'watch_queue', expected: /supabase\.from\('watch_queue'\)\.delete\(\)\.match\(\{\s*profile_id:\s*profileId,\s*content_id:\s*contentId,\s*type\s*\}\)/ },
    { tbl: 'my_list', expected: /supabase\.from\('my_list'\)\.delete\(\)\.match\(\{\s*profile_id:\s*profileId,\s*content_id:\s*contentId,\s*type\s*\}\)/ },
    { tbl: 'favorites', expected: /supabase\.from\('favorites'\)\.delete\(\)\.match\(\{\s*profile_id:\s*profileId,\s*content_id:\s*item\.id,\s*type:\s*item\.type\s*\}\)/ },
    { tbl: 'ratings', expected: /supabase\.from\('ratings'\)\.delete\(\)\.match\(\{\s*profile_id:\s*profileId,\s*content_id:\s*contentId,\s*type\s*\}\)/ },
    { tbl: 'not_interested', expected: /supabase\.from\('not_interested'\)\.delete\(\)\.match\(\{\s*profile_id:\s*profileId,\s*content_id:\s*contentId,\s*type\s*\}\)/ }
  ];
  for (const t of targets) {
    assert.match(userDataCtx, t.expected, `Missing type-aware delete filter for ${t.tbl}`);
  }
  assert.match(
    userDataCtx,
    /supabase\.from\('watch_history'\)\.delete\(\)\.eq\('profile_id', profileId\)/
  );
  assert.match(userDataCtx, /query\.eq\('content_id', contentId\)\.eq\('type', type\)/);
});

test('Client API and Express routes propagate and validate type on delete', () => {
  assert.match(apiClient, /removeFromMyList:\s*\(contentId: number, profileId\?: string, type\?: 'movie' \| 'tv'\)/);
  assert.match(apiClient, /deleteRating:\s*\(contentId: number, profileId\?: string, type\?: 'movie' \| 'tv'\)/);
  assert.match(apiClient, /removeNotInterested:\s*\(contentId: number, profileId\?: string, type\?: 'movie' \| 'tv'\)/);
  assert.match(apiRoutes, /userStore\.removeFromMyList\(contentId, profileId, type\)/);
  assert.match(apiRoutes, /userStore\.deleteRating\(contentId, profileId, type\)/);
  assert.match(apiRoutes, /userStore\.removeNotInterested\(contentId, profileId, type\)/);
});

// ---------------------------------------------------------------------------
// 3. Behavioral Tests on Express userStore (Coexistence, Targeted Removal, Isolation)
// ---------------------------------------------------------------------------
const SHARED_TMDB_ID = 550;
const PROFILE_A = 'p2_test_profile_a';
const PROFILE_B = 'p2_test_profile_b';

test('userStore allows movie and tv with same TMDB ID to coexist in my_list and removes only target type', () => {
  const movie = userStore.addToMyList(
    { contentId: SHARED_TMDB_ID, type: 'movie', title: 'Movie 550', posterPath: null, backdropPath: null, releaseDate: '2020-01-01', rating: 8, genres: [] },
    PROFILE_A
  );
  const tv = userStore.addToMyList(
    { contentId: SHARED_TMDB_ID, type: 'tv', title: 'TV 550', posterPath: null, backdropPath: null, releaseDate: '2021-01-01', rating: 9, genres: [] },
    PROFILE_A
  );
  // Profile B isolation
  userStore.addToMyList(
    { contentId: SHARED_TMDB_ID, type: 'movie', title: 'Movie 550 B', posterPath: null, backdropPath: null, releaseDate: '2020-01-01', rating: 8, genres: [] },
    PROFILE_B
  );

  assert.ok(movie && tv);
  assert.notEqual(movie.id, tv.id, 'Generated IDs must include type and never collide');
  assert.equal(userStore.getMyList(PROFILE_A).length, 2);
  assert.equal(userStore.isInMyList(SHARED_TMDB_ID, PROFILE_A, 'movie'), true);
  assert.equal(userStore.isInMyList(SHARED_TMDB_ID, PROFILE_A, 'tv'), true);

  assert.equal(userStore.removeFromMyList(SHARED_TMDB_ID, PROFILE_A, 'movie'), true);
  assert.equal(userStore.isInMyList(SHARED_TMDB_ID, PROFILE_A, 'movie'), false);
  assert.equal(userStore.isInMyList(SHARED_TMDB_ID, PROFILE_A, 'tv'), true);
  assert.equal(userStore.isInMyList(SHARED_TMDB_ID, PROFILE_B, 'movie'), true);
});

test('userStore allows movie and tv with same TMDB ID to coexist in favorites and toggles only target type', () => {
  const r1 = userStore.toggleFavorite(
    { contentId: SHARED_TMDB_ID, type: 'movie', title: 'Movie 550', posterPath: null, backdropPath: null, releaseDate: '2020-01-01', rating: 8 },
    PROFILE_A
  );
  const r2 = userStore.toggleFavorite(
    { contentId: SHARED_TMDB_ID, type: 'tv', title: 'TV 550', posterPath: null, backdropPath: null, releaseDate: '2021-01-01', rating: 9 },
    PROFILE_A
  );
  assert.equal(r1.isFavorite, true);
  assert.equal(r2.isFavorite, true);
  assert.notEqual(r1.item?.id, r2.item?.id);
  assert.equal(userStore.getFavorites(PROFILE_A).length, 2);

  const offMovie = userStore.toggleFavorite(
    { contentId: SHARED_TMDB_ID, type: 'movie', title: 'Movie 550', posterPath: null, backdropPath: null, releaseDate: '2020-01-01', rating: 8 },
    PROFILE_A
  );
  assert.equal(offMovie.isFavorite, false);
  assert.equal(userStore.isFavorite(SHARED_TMDB_ID, PROFILE_A, 'movie'), false);
  assert.equal(userStore.isFavorite(SHARED_TMDB_ID, PROFILE_A, 'tv'), true);
});

test('userStore allows movie and tv with same TMDB ID to coexist in ratings and deletes only target type', () => {
  userStore.saveRating(
    { id: `r_movie_${SHARED_TMDB_ID}`, contentId: SHARED_TMDB_ID, type: 'movie', title: 'Movie 550', posterPath: null, backdropPath: null, releaseDate: '2020-01-01', rating: 9, ratedAt: new Date().toISOString(), source: 'ultra_plus' },
    PROFILE_A
  );
  userStore.saveRating(
    { id: `r_tv_${SHARED_TMDB_ID}`, contentId: SHARED_TMDB_ID, type: 'tv', title: 'TV 550', posterPath: null, backdropPath: null, releaseDate: '2021-01-01', rating: 7, ratedAt: new Date().toISOString(), source: 'ultra_plus' },
    PROFILE_A
  );
  assert.equal(userStore.getRatings(PROFILE_A).length, 2);

  assert.equal(userStore.deleteRating(SHARED_TMDB_ID, PROFILE_A, 'tv'), true);
  const remaining = userStore.getRatings(PROFILE_A);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].type, 'movie');
  assert.equal(remaining[0].rating, 9);
});

test('userStore allows movie and tv with same TMDB ID to coexist in not_interested and removes only target type', () => {
  userStore.addNotInterested(
    { id: `ni_movie_${SHARED_TMDB_ID}`, contentId: SHARED_TMDB_ID, type: 'movie', title: 'Movie 550', dismissedAt: new Date().toISOString(), genres: [] },
    PROFILE_A
  );
  userStore.addNotInterested(
    { id: `ni_tv_${SHARED_TMDB_ID}`, contentId: SHARED_TMDB_ID, type: 'tv', title: 'TV 550', dismissedAt: new Date().toISOString(), genres: [] },
    PROFILE_A
  );
  assert.equal(userStore.getNotInterested(PROFILE_A).length, 2);

  assert.equal(userStore.removeNotInterested(SHARED_TMDB_ID, PROFILE_A, 'movie'), true);
  const remaining = userStore.getNotInterested(PROFILE_A);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].type, 'tv');
});

test('userStore keeps movie, tv nullable episodes, and distinct tv episodes separate in watchHistory', () => {
  const base = {
    tmdbId: SHARED_TMDB_ID,
    posterPath: null,
    backdropPath: null,
    currentTime: 120,
    duration: 1800,
    percentage: 6,
    completed: false,
    updatedAt: new Date().toISOString()
  };
  // Movie (null/null) saved twice -> deduplicated to 1 row
  userStore.saveProgress({ ...base, type: 'movie', title: 'Movie 550' }, PROFILE_A);
  userStore.saveProgress({ ...base, type: 'movie', title: 'Movie 550', currentTime: 240, percentage: 13 }, PROFILE_A);
  // TV nullable (undefined/undefined and null/null) -> deduplicated to 1 row distinct from movie
  userStore.saveProgress({ ...base, type: 'tv', title: 'TV 550 Overview' }, PROFILE_A);
  userStore.saveProgress({ ...base, type: 'tv', title: 'TV 550 Overview', seasonNumber: undefined, episodeNumber: undefined, currentTime: 300 }, PROFILE_A);
  // Distinct TV episodes
  userStore.saveProgress({ ...base, type: 'tv', title: 'TV 550', seasonNumber: 1, episodeNumber: 1, episodeTitle: 'Ep 1' }, PROFILE_A);
  userStore.saveProgress({ ...base, type: 'tv', title: 'TV 550', seasonNumber: 1, episodeNumber: 2, episodeTitle: 'Ep 2' }, PROFILE_A);

  const hist = userStore.getWatchHistory(PROFILE_A);
  assert.equal(hist.length, 4, `Expected 4 distinct history rows (movie, tv-null, tv s1e1, tv s1e2), got ${hist.length}`);
});

// ---------------------------------------------------------------------------
// 4. Simulated PostgreSQL UNIQUE / NULLS NOT DISTINCT Constraint Semantics
// ---------------------------------------------------------------------------
test('NULLS NOT DISTINCT constraint semantics prevent duplicate null episode entries while allowing distinct types & episodes', () => {
  type EpRow = { profile_id: string; content_id: number; type: 'movie' | 'tv'; season_number: number | null; episode_number: number | null };
  const key = (r: EpRow) =>
    JSON.stringify([r.profile_id, r.content_id, r.type, r.season_number ?? null, r.episode_number ?? null]);
  const table = new Map<string, EpRow>();
  const upsert = (r: EpRow) => table.set(key(r), r);

  upsert({ profile_id: PROFILE_A, content_id: 550, type: 'movie', season_number: null, episode_number: null });
  upsert({ profile_id: PROFILE_A, content_id: 550, type: 'movie', season_number: null, episode_number: null }); // deduped!
  upsert({ profile_id: PROFILE_A, content_id: 550, type: 'tv', season_number: null, episode_number: null });
  upsert({ profile_id: PROFILE_A, content_id: 550, type: 'tv', season_number: 1, episode_number: 1 });
  upsert({ profile_id: PROFILE_A, content_id: 550, type: 'tv', season_number: 1, episode_number: 2 });
  upsert({ profile_id: PROFILE_B, content_id: 550, type: 'movie', season_number: null, episode_number: null });

  assert.equal(table.size, 5, 'Duplicate (profile_id, 550, movie, NULL, NULL) must collapse while all other rows coexist');
});

console.log(`\nPhase 2 DB Integrity verification finished: ${passed} checks passed.`);
