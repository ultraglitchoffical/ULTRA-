// Automated Verification Suite for ULTRA+ Age Personalisation & Content Classification System
// Run via: ./node_modules/.bin/tsx scripts/verifyAgeClassification.ts

import assert from 'node:assert/strict';
import express from 'express';
import {
  SUPPORTED_RATING_REGIONS,
  mapOfficialRatingToUltraBand,
  normalizeRegionCode
} from '../src/services/classification/regionMappings';
import {
  DEFAULT_ADULT_POLICY,
  canProfileAccessContent,
  getStrictestWatchPartyPolicy,
  normalizeClassification,
  profileToAgePolicy,
  resolveNonLooseningAgeCeiling
} from '../src/services/classification/classificationEngine';
import { filterCatalogForPolicy } from '../src/services/classification/contentPolicyEnforcer';
import { parentalSecurityService } from '../server/services/parentalSecurityService';
import { apiRouter } from '../server/routes/api';

let passed = 0;

function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed += 1;
      console.log(`PASS: ${name}`);
    });
}

async function main() {
  // 1. Scale separation: Movie vs TV, unrated never defaults to All, TMDB adult flag forces 18+
  await test('Scale separation (Movie PG-13 vs TV-14, Unrated never All, adult flag 18+)', () => {
    const moviePg13 = mapOfficialRatingToUltraBand('movie', 'US', 'PG-13');
    const tv14 = mapOfficialRatingToUltraBand('tv', 'US', 'TV-14');
    assert.equal(moviePg13.ultraBand, '13+');
    assert.equal(tv14.ultraBand, '16+');

    const unratedCls = normalizeClassification({
      tmdbId: 101,
      mediaType: 'movie',
      requestedRegion: 'US',
      officialCode: 'NR'
    });
    assert.equal(unratedCls.ultraBand, null);
    assert.equal(unratedCls.state, 'unknown');

    const adultFlagCls = normalizeClassification({
      tmdbId: 102,
      mediaType: 'movie',
      requestedRegion: 'US',
      officialCode: null,
      adultFlag: true
    });
    assert.equal(adultFlagCls.ultraBand, '18+');

    const teenPolicy = profileToAgePolicy({
      id: 'teen_1',
      name: 'Teen',
      profileType: 'teen',
      ageBand: '16+',
      ratingRegion: 'US'
    });
    const adultDecisionForTeen = canProfileAccessContent(teenPolicy, adultFlagCls);
    assert.equal(adultDecisionForTeen.allowed, false);
    assert.equal(adultDecisionForTeen.blockType, 'adult_flag');
  });

  // 2. Regional mappings & conservative upward rounding across all 17 regions
  await test('Regional mappings & conservative upward rounding across all 17 ISO regions', () => {
    assert.equal(SUPPORTED_RATING_REGIONS.length, 17);
    assert.equal(normalizeRegionCode('UK'), 'GB');

    // NL Kijkwijzer: 9 -> 13+, 14 -> 16+
    assert.equal(mapOfficialRatingToUltraBand('movie', 'NL', '9').ultraBand, '13+');
    assert.equal(mapOfficialRatingToUltraBand('movie', 'NL', '14').ultraBand, '16+');
    assert.equal(mapOfficialRatingToUltraBand('movie', 'NL', 'AL').ultraBand, 'All');

    // GB BBFC: 12A -> 13+, 15 -> 16+, 18 -> 18+
    assert.equal(mapOfficialRatingToUltraBand('movie', 'GB', '12A').ultraBand, '13+');
    assert.equal(mapOfficialRatingToUltraBand('movie', 'GB', '15').ultraBand, '16+');
    assert.equal(mapOfficialRatingToUltraBand('movie', 'GB', '18').ultraBand, '18+');

    // NG NFVCB: 12A -> 13+, 15 -> 16+, 18 -> 18+
    assert.equal(mapOfficialRatingToUltraBand('movie', 'NG', '12A').ultraBand, '13+');
    assert.equal(mapOfficialRatingToUltraBand('movie', 'NG', '15').ultraBand, '16+');
    assert.equal(mapOfficialRatingToUltraBand('movie', 'NG', '18').ultraBand, '18+');

    // Fallback labeling when requested region differs from resolved officialRegion
    const fallbackCls = normalizeClassification({
      tmdbId: 550,
      mediaType: 'movie',
      requestedRegion: 'NG',
      officialRegion: 'GB',
      officialCode: '18'
    });
    assert.equal(fallbackCls.state, 'fallback_used');
    assert.equal(fallbackCls.isFallbackRegion, true);
    assert.equal(fallbackCls.ultraBand, '18+');
  });

  // 3. resolveNonLooseningAgeCeiling never weakens stricter Kids/parental limit
  await test('resolveNonLooseningAgeCeiling never loosens stricter Kids/parental limit', () => {
    const constrained = resolveNonLooseningAgeCeiling({
      existingMaxBand: '7+',
      age: 16,
      isKids: true,
      hasExistingRestriction: true
    });
    assert.equal(constrained.effectiveBand, '7+');

    const parentTeenConstrained = resolveNonLooseningAgeCeiling({
      existingMaxBand: '13+',
      age: 17,
      isKids: false,
      hasExistingRestriction: true
    });
    assert.equal(parentTeenConstrained.suggestedBand, '16+');
    assert.equal(parentTeenConstrained.effectiveBand, '13+');
    assert.equal(parentTeenConstrained.wasConstrainedByExistingStricterLimit, true);
  });

  // 4. Fail-closed pending & failed state for Kids Mode, Child, Teen (<18+), and unknownRatingPolicy: 'block'
  await test('Fail-closed pending & failed states for strict profiles', () => {
    const pendingCls = normalizeClassification({
      tmdbId: 999,
      mediaType: 'tv',
      requestedRegion: 'US',
      stateOverride: 'pending',
      isSeriesLevelForEpisode: true
    });
    const failedCls = normalizeClassification({
      tmdbId: 999,
      mediaType: 'tv',
      requestedRegion: 'US',
      stateOverride: 'failed'
    });

    const kidsPolicy = profileToAgePolicy({ id: 'kid_1', name: 'Kid', isKids: true });
    const teenPolicy = profileToAgePolicy({ id: 'teen_1', name: 'Teen', profileType: 'teen', ageBand: '16+' });
    const strictAdultPolicy = profileToAgePolicy({
      id: 'adult_strict',
      name: 'Strict Adult',
      profileType: 'adult',
      ageBand: '18+',
      unknownRatingPolicy: 'block'
    });

    for (const pol of [kidsPolicy, teenPolicy, strictAdultPolicy]) {
      assert.equal(canProfileAccessContent(pol, pendingCls).allowed, false);
      assert.equal(canProfileAccessContent(pol, failedCls).allowed, false);
    }
    assert.equal(pendingCls.isSeriesLevelForEpisode, true);
  });

  // 5. Non-destructive filterCatalogForPolicy preserves original array items cleanly
  await test('Non-destructive filterCatalogForPolicy leaves original records intact', () => {
    const kidsPolicy = profileToAgePolicy({ id: 'kid_2', name: 'Kids', isKids: true, ageBand: '7+' });
    const originalList = [
      {
        id: 1,
        tmdbId: 1,
        type: 'movie' as const,
        title: 'Family Adventure',
        overview: '',
        posterPath: null,
        backdropPath: null,
        rating: 8.1,
        year: 2024,
        certification: 'PG',
        genres: ['Animation', 'Family'],
        genreIds: [16, 10751],
        classification: normalizeClassification({ tmdbId: 1, mediaType: 'movie', officialCode: 'PG', officialRegion: 'US' })
      },
      {
        id: 2,
        tmdbId: 2,
        type: 'movie' as const,
        title: 'Mature Thriller',
        overview: '',
        posterPath: null,
        backdropPath: null,
        rating: 7.9,
        year: 2023,
        certification: 'R',
        genres: ['Thriller', 'Crime'],
        genreIds: [53, 80],
        classification: normalizeClassification({ tmdbId: 2, mediaType: 'movie', officialCode: 'R', officialRegion: 'US' })
      }
    ];
    const snapshotBefore = JSON.stringify(originalList);
    const filtered = filterCatalogForPolicy(originalList, kidsPolicy);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 1);
    assert.equal(originalList.length, 2);
    assert.equal(JSON.stringify(originalList), snapshotBefore);
  });

  // 6. getStrictestWatchPartyPolicy intersection rule
  await test('Watch Party getStrictestWatchPartyPolicy computes strictest ceiling across participants', () => {
    const adult = { ...DEFAULT_ADULT_POLICY, profileId: 'a1' };
    const teen = profileToAgePolicy({ id: 't1', name: 'Teen', profileType: 'teen', ageBand: '13+', ratingRegion: 'GB' });
    const child = profileToAgePolicy({ id: 'c1', name: 'Child', isKids: true, ageBand: '7+', blockedTmdbIds: [550] });

    const combined = getStrictestWatchPartyPolicy([adult, teen, child]);
    assert.equal(combined.maxAgeBand, '7+');
    assert.equal(combined.isKids, true);
    assert.equal(combined.profileType, 'child');
    assert.equal(combined.unknownRatingPolicy, 'block');
    assert.ok(combined.blockedTmdbIds.includes(550));
  });

  // 7. Salted scryptSync PIN verification, HMAC override token signing/tamper rejection & POST /api/playback/session HTTP 403 gate
  await test('Salted scryptSync PIN, HMAC override token verification & POST /api/playback/session 403 gate', async () => {
    const testUser = 'usr_verify_test';
    const testProfile = 'prof_verify_test';

    const { hasPin } = await parentalSecurityService.setPin({
      userId: testUser,
      profileId: testProfile,
      newPin: '4829',
      allowOverrideWithoutCurrent: true
    });
    assert.equal(hasPin, true);

    const wrongAttempt = await parentalSecurityService.verifyPin({
      userId: testUser,
      profileId: testProfile,
      pin: '0000',
      action: 'playback_override',
      tmdbId: 550
    });
    assert.equal(wrongAttempt.verified, false);

    const validAttempt = await parentalSecurityService.verifyPin({
      userId: testUser,
      profileId: testProfile,
      pin: '4829',
      action: 'playback_override',
      tmdbId: 550
    });
    assert.equal(validAttempt.verified, true);
    assert.ok(validAttempt.token);

    const checkValid = parentalSecurityService.verifyOverrideToken(validAttempt.token, {
      profileId: testProfile,
      action: 'playback_override',
      tmdbId: 550
    });
    assert.equal(checkValid.valid, true);

    // Reject tampered signature & mismatched title ID
    const tampered = `${validAttempt.token!.slice(0, -4)}zzzz`;
    assert.equal(
      parentalSecurityService.verifyOverrideToken(tampered, {
        profileId: testProfile,
        action: 'playback_override',
        tmdbId: 550
      }).valid,
      false
    );
    assert.equal(
      parentalSecurityService.verifyOverrideToken(validAttempt.token, {
        profileId: testProfile,
        action: 'playback_override',
        tmdbId: 999
      }).valid,
      false
    );

    // Live Express server route test for /api/playback/session 403 AGE_RESTRICTED
    const app = express();
    app.use(express.json());
    app.use('/api', apiRouter);

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}/api`;

      // Test /api/classification/mappings
      const mapRes = await fetch(`${baseUrl}/classification/mappings`);
      assert.equal(mapRes.status, 200);
      const mapJson = (await mapRes.json()) as {
        data?: { supportedRegions?: unknown[] };
        supportedRegions?: unknown[];
      };
      const regionsCount =
        mapJson.data?.supportedRegions?.length ?? mapJson.supportedRegions?.length ?? 0;
      assert.ok(regionsCount >= 17);

      // Test /api/playback/session blocks Kids profile for R-rated / 18+ explicitly blocked title
      const blockedRes = await fetch(`${baseUrl}/playback/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tmdbId: 550,
          type: 'movie',
          agePolicy: {
            profileId: testProfile,
            isGuest: false,
            profileType: 'child',
            isKids: true,
            kidsModeLocked: true,
            maxAgeBand: '7+',
            ratingRegion: 'US',
            unknownRatingPolicy: 'block',
            blockedTmdbIds: [550],
            hasPin: true
          }
        })
      });
      assert.equal(blockedRes.status, 403);
      const blockedBody = (await blockedRes.json()) as {
        code?: string;
        error?: { code?: string; message?: string };
      };
      assert.equal(blockedBody.error?.code || blockedBody.code, 'AGE_RESTRICTED');

      // Test override token permits playback session when valid (even for blockedId when action=playback_override matches)
      const unlockedRes = await fetch(`${baseUrl}/playback/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tmdbId: 550,
          type: 'movie',
          overrideToken: validAttempt.token,
          agePolicy: {
            profileId: testProfile,
            isGuest: false,
            profileType: 'teen',
            isKids: false,
            kidsModeLocked: false,
            maxAgeBand: '13+',
            ratingRegion: 'US',
            unknownRatingPolicy: 'block',
            blockedTmdbIds: [550],
            hasPin: true
          }
        })
      });
      assert.equal(unlockedRes.status, 200);
    } finally {
      server.close();
    }
  });

  console.log(`\nALL ${passed} AGE CLASSIFICATION VERIFICATION TESTS PASSED.`);
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
