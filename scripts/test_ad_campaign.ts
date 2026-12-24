// Automated verification for ULTRA+ Temporary Advertising Campaign,
// exact 3 ad units, responsive selection, schedule, exclusions, compliance shutdown & announcement.
import {
  DEFAULT_ENABLED_AD_UNITS,
  TEMPORARY_AD_ANNOUNCEMENT,
  TEMPORARY_AD_HOLIDAY_EXCLUSIONS,
  TEMPORARY_AD_PLACEMENTS,
  TEMPORARY_AD_SCHEDULE,
  TEMPORARY_AD_UNITS,
  evaluateTemporaryAdCampaign,
  getAdUnitById,
  isBlockedAdRoute,
  selectAdUnitForWidth
} from '../src/config/temporaryAdCampaign';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: string) {
  if (cond) {
    console.log(`[PASS] ${label}`);
    passed++;
  } else {
    console.error(`[FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

const activeRuntime = {
  enabled: true,
  enabledUnits: { ...DEFAULT_ENABLED_AD_UNITS },
  providerConfigured: true,
  providerName: 'bancadeltempoidea.org',
  complianceSuspended: false
};

// 0. Exact verification of all 3 supplied ad units
assert(TEMPORARY_AD_UNITS.length === 3, 'Exactly 3 supplied ad units configured');
const u300 = getAdUnitById('rect_300x250');
const u320 = getAdUnitById('mobile_320x50');
const u728 = getAdUnitById('leaderboard_728x90');
assert(
  Boolean(
    u300 &&
      u300.key === '1e34e614be2de8334e594a717e7f6fa9' &&
      u300.width === 300 &&
      u300.height === 250 &&
      u300.format === 'iframe' &&
      u300.scriptUrl === 'https://bancadeltempoidea.org/22/1e34e614be2de8334e594a717e7f6fa9'
  ),
  'Unit 1 (300x250) matches exact key, dimensions, format, and URL'
);
assert(
  Boolean(
    u320 &&
      u320.key === '4622d482c98bbe2b73e3cc64a7d71142' &&
      u320.width === 320 &&
      u320.height === 50 &&
      u320.format === 'iframe' &&
      u320.scriptUrl === 'https://bancadeltempoidea.org/22/4622d482c98bbe2b73e3cc64a7d71142'
  ),
  'Unit 2 (320x50) matches exact key, dimensions, format, and URL'
);
assert(
  Boolean(
    u728 &&
      u728.key === '989fd7bf8d5dbf7a18d1f493a7338c08' &&
      u728.width === 728 &&
      u728.height === 90 &&
      u728.format === 'iframe' &&
      u728.scriptUrl === 'https://bancadeltempoidea.org/22/989fd7bf8d5dbf7a18d1f493a7338c08'
  ),
  'Unit 3 (728x90) matches exact key, dimensions, format, and URL'
);
assert(getAdUnitById('unknown_unit') === null, 'Unknown unit ID returns null safely');

// 0b. Responsive non-distorting unit selection
assert(selectAdUnitForWidth(1200, 'home_between_rails')?.id === 'leaderboard_728x90', 'Wide desktop selects 728x90 for horizontal breaks');
assert(selectAdUnitForWidth(1200, 'genres_after_results')?.id === 'rect_300x250', 'Wide desktop selects 300x250 for end-of-catalog blocks');
assert(selectAdUnitForWidth(640, 'home_between_rails')?.id === 'rect_300x250', 'Tablet/smaller desktop selects 300x250');
assert(selectAdUnitForWidth(375, 'home_between_rails')?.id === 'mobile_320x50', 'Mobile selects 320x50');
assert(selectAdUnitForWidth(320, 'home_between_rails') === null, 'Too-narrow viewport (<344px) hides ad instead of overflowing');
assert(
  selectAdUnitForWidth(1200, 'home_between_rails', {
    leaderboard_728x90: false,
    rect_300x250: true,
    mobile_320x50: true
  })?.id === 'rect_300x250',
  'Disabling 728x90 falls back to 300x250 on desktop'
);
assert(
  selectAdUnitForWidth(1200, 'home_between_rails', {
    leaderboard_728x90: false,
    rect_300x250: false,
    mobile_320x50: false
  }) === null,
  'Disabling all units renders nothing'
);

// Default evaluator state must be safe (compliance hold active, live ads OFF)
{
  const def = evaluateTemporaryAdCampaign('2026-12-22T12:00:00Z');
  assert(
    def.phase === 'compliance_suspended' && !def.canServeLiveUnits && !def.shouldDisplayPublicAds,
    'Default state keeps live advertising DISABLED under compliance hold'
  );
}

// 1. December 21, 2026: internal test mode
{
  const pub = evaluateTemporaryAdCampaign('2026-12-21T12:00:00Z', activeRuntime, { isAdmin: false });
  const adm = evaluateTemporaryAdCampaign('2026-12-21T12:00:00Z', activeRuntime, { isAdmin: true });
  const liveTest = evaluateTemporaryAdCampaign('2026-12-21T12:00:00Z', {
    ...activeRuntime,
    allowLiveDuringInternalTest: true
  });
  const liveTestHeld = evaluateTemporaryAdCampaign('2026-12-21T12:00:00Z', {
    ...activeRuntime,
    allowLiveDuringInternalTest: true,
    complianceSuspended: true
  });
  assert(pub.phase === 'internal_test' && !pub.shouldDisplayPublicAds && !pub.canServeLiveUnits, '1. Dec 21 is internal_test (hidden from public)');
  assert(adm.shouldShowInternalPreview && !adm.canServeLiveUnits, '1b. Dec 21 allows static preview for admin only');
  assert(liveTest.phase === 'internal_test' && liveTest.shouldDisplayPublicAds && liveTest.canServeLiveUnits, '1c. Dec 21 live test override serves units when authorized and enabled');
  assert(liveTestHeld.phase === 'compliance_suspended' && !liveTestHeld.canServeLiveUnits && !liveTestHeld.shouldDisplayPublicAds, '1d. Compliance hold overrides Dec 21 live test override');
}

// 2. December 22, 2026: public rollout when explicitly authorized
{
  const res = evaluateTemporaryAdCampaign('2026-12-22T00:00:00Z', activeRuntime);
  const allOff = evaluateTemporaryAdCampaign('2026-12-22T00:00:00Z', {
    ...activeRuntime,
    enabledUnits: { rect_300x250: false, mobile_320x50: false, leaderboard_728x90: false }
  });
  assert(res.phase === 'active' && res.shouldDisplayPublicAds && res.canServeLiveUnits, '2. Dec 22 public rollout active when authorized');
  assert(!allOff.canServeLiveUnits && !allOff.shouldDisplayPublicAds, '2b. All units disabled prevents live serving even when active');
}

// 3. December 24–26, 2026: holiday ad-free pause
for (const d of ['2026-12-24', '2026-12-25', '2026-12-26']) {
  const res = evaluateTemporaryAdCampaign(`${d}T12:00:00Z`, activeRuntime);
  assert(res.phase === 'holiday_paused' && res.isHolidayPaused && !res.shouldDisplayPublicAds && !res.canServeLiveUnits, `3. ${d} holiday ad-free pause`);
  assert(res.nextEligibleDate === '2026-12-27', `3b. ${d} nextEligibleDate points to 2026-12-27`, `got ${res.nextEligibleDate}`);
}

// 4. December 27, 2026: resumes
assert(evaluateTemporaryAdCampaign('2026-12-27T00:00:00Z', activeRuntime).canServeLiveUnits, '4. Dec 27 resumes advertising');

// 5–6. Dec 31 & Jan 1: holiday pause -> Jan 2
for (const d of ['2026-12-31', '2027-01-01']) {
  const res = evaluateTemporaryAdCampaign(`${d}T12:00:00Z`, activeRuntime);
  assert(res.phase === 'holiday_paused' && !res.canServeLiveUnits && res.nextEligibleDate === '2027-01-02', `5/6. ${d} ad-free pause, next eligible Jan 2`);
}

// 7. Jan 2 resumes
assert(evaluateTemporaryAdCampaign('2027-01-02T00:00:00Z', activeRuntime).canServeLiveUnits, '7. Jan 2 resumes advertising');

// 8. Feb 14 pause -> Feb 15
{
  const res = evaluateTemporaryAdCampaign('2027-02-14T18:00:00Z', activeRuntime);
  assert(res.phase === 'holiday_paused' && !res.canServeLiveUnits && res.nextEligibleDate === '2027-02-15', '8. Feb 14 ad-free pause, next eligible Feb 15');
}

// 9. Feb 15 resumes
assert(evaluateTemporaryAdCampaign('2027-02-15T00:00:00Z', activeRuntime).canServeLiveUnits, '9. Feb 15 resumes advertising');

// 10. March 27, 2027 hard shutdown
for (const d of ['2027-03-27', '2027-03-28', '2028-01-01']) {
  const res = evaluateTemporaryAdCampaign(`${d}T00:00:00Z`, activeRuntime, { isAdmin: true, adminPreviewEnabled: true });
  assert(
    res.phase === 'ended' && res.isEnded && !res.shouldDisplayPublicAds && !res.canServeLiveUnits && !res.shouldShowInternalPreview,
    `10. ${d} hard shutdown overrides stale enabled & preview flags`
  );
}

// 11. Emergency TMDB compliance suspension overrides ALL dates, holidays, enabled, and preview flags
for (const d of ['2026-12-21', '2026-12-22', '2026-12-25', '2026-12-27', '2027-01-02', '2027-02-15', '2027-03-26']) {
  const res = evaluateTemporaryAdCampaign(
    `${d}T12:00:00Z`,
    { ...activeRuntime, complianceSuspended: true, complianceSuspensionReason: 'TMDB compliance review' },
    { isAdmin: true, adminPreviewEnabled: true }
  );
  assert(
    res.phase === 'compliance_suspended' &&
      res.complianceSuspended &&
      !res.enabledByAdmin &&
      !res.shouldDisplayPublicAds &&
      !res.canServeLiveUnits &&
      !res.shouldShowInternalPreview &&
      res.nextEligibleDate === null,
    `11. ${d} compliance suspension overrides schedule, holiday, enabled & preview flags`
  );
}

// Route guard protection
for (const blocked of ['/watch/movie/550', '/watch/tv/1399/1/1', '/watch-party/abc', '/party/xyz', '/4k-watch-test', '/screensaver', '/admin', '/settings', '/profile', '/my-list', '/trending']) {
  assert(isBlockedAdRoute(blocked), `Route blocked: ${blocked}`);
}
for (const allowed of ['/', '/movies', '/tv', '/anime', '/discover', '/genres', '/browse-providers']) {
  assert(!isBlockedAdRoute(allowed), `Route allowed: ${allowed}`);
}
assert(TEMPORARY_AD_PLACEMENTS.length === 7, 'All 7 non-playback placements registered');

// Exact schedule & holiday count
assert(TEMPORARY_AD_SCHEDULE.internalTestDate === '2026-12-21', 'Internal test date is 2026-12-21');
assert(TEMPORARY_AD_SCHEDULE.publicStartDate === '2026-12-22', 'Public start date is 2026-12-22');
assert(TEMPORARY_AD_SCHEDULE.endDate === '2027-03-27', 'End date is 2027-03-27');
assert(TEMPORARY_AD_HOLIDAY_EXCLUSIONS.length === 6, 'Exactly 6 holiday exclusion dates configured');

// Single official announcement integrity
const announcementBody = TEMPORARY_AD_ANNOUNCEMENT.paragraphs.join('\n');
assert(TEMPORARY_AD_ANNOUNCEMENT.title === 'Important Announcement: Temporary Advertising Period', 'Exact official announcement title');
assert(announcementBody.includes('— The ULTRA+ Team'), 'Announcement includes sign-off');
assert(announcementBody.includes('March 27, 2027'), 'Announcement includes end date');
assert(announcementBody.includes('Patreon support'), 'Announcement explains Patreon support difficulties');
assert(announcementBody.includes('non-commercial usage requirements'), 'Announcement notes TMDB non-commercial usage requirements');
assert(announcementBody.includes('may have to temporarily or permanently suspend advertisements'), 'Announcement uses precautionary TMDB suspension wording');
assert(
  !announcementBody.toLowerCase().includes('approved by tmdb') &&
    !announcementBody.toLowerCase().includes('tmdb has contacted'),
  'Announcement does not claim TMDB approval or report an existing dispute'
);

console.log(`\n=== AD CAMPAIGN RESULTS: ${passed}/${passed + failed} TESTS PASSED ===`);
if (failed > 0) process.exit(1);
