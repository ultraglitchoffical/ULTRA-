// ULTRA+ Playback Providers Regression Test Suite
import {
  PLAYBACK_PROVIDERS,
  getProviderById,
  getDefaultProvider,
  isApprovedProviderOrigin,
  getNextFallbackProvider,
  getProvidersListForUI,
  SECURE_SANDBOX_TOKENS
} from '../src/services/playback/providerRegistry';
import {
  buildMovieUrl,
  buildEpisodeUrl,
  getProviderSandboxPolicy
} from '../src/services/playback/playbackService';

console.log('=== ULTRA+ PLAYBACK PROVIDER VERIFICATION SUITE ===\n');

const testTmdbMovieId = 550; // Fight Club
const testTmdbTvId = 1399;   // Game of Thrones
const testSeason = 1;
const testEpisode = 1;
const testImdbId = 'tt0137523';

let passed = 0;
let total = 0;

function assert(condition: boolean, description: string) {
  total++;
  if (condition) {
    console.log(`[PASS] ${description}`);
    passed++;
  } else {
    console.error(`[FAIL] ${description}`);
    process.exitCode = 1;
  }
}

// 1. Hierarchy & Default
const defaultProvider = getDefaultProvider();
assert(defaultProvider.id === 'cinesrc', '1. Cinesrc is registered as the default primary provider');
assert(defaultProvider.tier === 'primary', 'VidZen tier is primary');

const cinezoDef = getProviderById('cinezo');
assert(cinezoDef.id === 'cinezo', '2. Cinezo is available as second primary provider');
assert(cinezoDef.tier === 'primary', 'Cinezo tier is primary');

const uiList = getProvidersListForUI();
assert(uiList[0].id === 'cinesrc', 'UI list index 0 is Cinesrc');
assert(uiList[1].id === 'cinezo', 'UI list index 1 is Cinezo');
assert(uiList[2].id === 'vidzen', 'UI list index 2 is VidZen');
assert(uiList[3].id === 'apiplayer', 'UI list index 3 is APIPlayer');
assert(uiList[4].id === 'yapgrid', 'UI list index 4 is Yapgrid');
assert(uiList[5].id === 'moviesapi', 'UI list index 5 is MoviesAPI.to');

// 2. Exact URL Verification
// Provider A: VidZen
const vidzenMovie = buildMovieUrl('vidzen', testTmdbMovieId);
assert(
  vidzenMovie === `https://vidzen.fun/movie/${testTmdbMovieId}?autoPlay=true`,
  `VidZen Movie URL: ${vidzenMovie}`
);
const vidzenTv = buildEpisodeUrl('vidzen', testTmdbTvId, testSeason, testEpisode);
assert(
  vidzenTv === `https://vidzen.fun/tv/${testTmdbTvId}/${testSeason}/${testEpisode}?autoPlay=true`,
  `VidZen TV URL: ${vidzenTv}`
);

// Provider B: Cinezo
const cinezoMovie = buildMovieUrl('cinezo', testTmdbMovieId);
assert(
  cinezoMovie.startsWith(`https://player.cinezo.live/embed/movie/${testTmdbMovieId}`),
  `Cinezo Movie URL: ${cinezoMovie}`
);
const cinezoTv = buildEpisodeUrl('cinezo', testTmdbTvId, testSeason, testEpisode);
assert(
  cinezoTv.startsWith(`https://player.cinezo.live/embed/tv/${testTmdbTvId}/${testSeason}/${testEpisode}`),
  `Cinezo TV URL: ${cinezoTv}`
);

// Provider C: Cinesrc
const cinesrcMovie = buildMovieUrl('cinesrc', testTmdbMovieId);
assert(
  cinesrcMovie === `https://cinesrc.st/embed/movie/${testTmdbMovieId}`,
  `Cinesrc Movie URL: ${cinesrcMovie}`
);
const cinesrcTv = buildEpisodeUrl('cinesrc', testTmdbTvId, testSeason, testEpisode);
assert(
  cinesrcTv === `https://cinesrc.st/embed/tv/${testTmdbTvId}?s=${testSeason}&e=${testEpisode}`,
  `Cinesrc TV URL: ${cinesrcTv}`
);

// Provider D: APIPlayer
const apiPlayerMovie = buildMovieUrl('apiplayer', testTmdbMovieId);
assert(
  apiPlayerMovie === `https://apiplayer.ru/embed/movie/${testTmdbMovieId}`,
  `APIPlayer Movie (TMDB) URL: ${apiPlayerMovie}`
);
const apiPlayerTv = buildEpisodeUrl('apiplayer', testTmdbTvId, testSeason, testEpisode);
assert(
  apiPlayerTv === `https://apiplayer.ru/embed/tv/${testTmdbTvId}/${testSeason}/${testEpisode}`,
  `APIPlayer TV (TMDB) URL: ${apiPlayerTv}`
);
const apiPlayerImdbMovie = buildMovieUrl('apiplayer', testTmdbMovieId, testImdbId, { preferImdb: true });
assert(
  apiPlayerImdbMovie === `https://apiplayer.ru/embed/movie/${testImdbId}`,
  `APIPlayer Movie (IMDb route): ${apiPlayerImdbMovie}`
);

// Provider E: Yapgrid
const yapgridMovie = buildMovieUrl('yapgrid', testTmdbMovieId);
assert(
  yapgridMovie === `https://yapgrid.com/embed/movie/${testTmdbMovieId}?autoplay=1`,
  `Yapgrid Movie URL: ${yapgridMovie}`
);
const yapgridTv = buildEpisodeUrl('yapgrid', testTmdbTvId, testSeason, testEpisode);
assert(
  yapgridTv === `https://yapgrid.com/embed/tv/${testTmdbTvId}/${testSeason}/${testEpisode}?autoplay=1`,
  `Yapgrid TV URL: ${yapgridTv}`
);

// Provider F: MoviesAPI.to
const moviesApiMovie = buildMovieUrl('moviesapi', testTmdbMovieId);
assert(
  moviesApiMovie === `https://moviesapi.to/movie/${testTmdbMovieId}`,
  `MoviesAPI Movie (TMDB) URL: ${moviesApiMovie}`
);
const moviesApiTv = buildEpisodeUrl('moviesapi', testTmdbTvId, testSeason, testEpisode);
assert(
  moviesApiTv === `https://moviesapi.to/tv/${testTmdbTvId}/${testSeason}/${testEpisode}`,
  `MoviesAPI TV (Standard) URL: ${moviesApiTv}`
);
const moviesApiTvHyphen = buildEpisodeUrl('moviesapi', testTmdbTvId, testSeason, testEpisode, undefined, { useHyphenRoute: true });
assert(
  moviesApiTvHyphen === `https://moviesapi.to/tv/${testTmdbTvId}-${testSeason}-${testEpisode}`,
  `MoviesAPI TV (Hyphen Variant) URL: ${moviesApiTvHyphen}`
);

// 3. Existing providers preserved
const nxshaMovie = buildMovieUrl('nxsha', testTmdbMovieId);
assert(nxshaMovie === `https://nxsha.space/embed/movie/${testTmdbMovieId}`, 'NXSHA Movie URL preserved');
const vidcoreMovie = buildMovieUrl('vidcore', testTmdbMovieId);
assert(vidcoreMovie.includes('vidcore.org') || vidcoreMovie.includes('vidcore.io'), 'VidCore Movie URL preserved');
const vidfastMovie = buildMovieUrl('vidfast', testTmdbMovieId);
assert(vidfastMovie === `https://vidfast.vc/movie/${testTmdbMovieId}`, 'VidFast Movie URL preserved');
const cinemaosMovie = buildMovieUrl('cinemaos', testTmdbMovieId);
assert(cinemaosMovie === `https://cinemaos.tech/player/${testTmdbMovieId}`, 'CinemaOS Movie URL preserved');

// 4. Sandbox Policy Checks
const sandboxedProviders = ['vidzen', 'cinezo', 'cinesrc', 'apiplayer', 'yapgrid', 'moviesapi', 'nxsha', 'vidcore'];
const unsandboxedProviders = ['vidfast', 'cinemaos', 'vidrock', 'ultraplayer'];

for (const p of sandboxedProviders) {
  const policy = getProviderSandboxPolicy(p);
  assert(policy.sandboxEnabled === true, `${p}: sandboxEnabled is TRUE`);
  assert(
    !policy.sandboxTokens?.includes('allow-popups'),
    `${p}: sandboxTokens does NOT include allow-popups`
  );
  assert(
    !policy.sandboxTokens?.includes('allow-top-navigation'),
    `${p}: sandboxTokens does NOT include allow-top-navigation`
  );
  assert(
    policy.sandboxTokens === SECURE_SANDBOX_TOKENS,
    `${p}: matches strict secure sandbox token policy`
  );
}

for (const p of unsandboxedProviders) {
  const policy = getProviderSandboxPolicy(p);
  assert(policy.sandboxEnabled === false, `${p}: sandboxEnabled is FALSE (retains un-sandboxed configuration)`);
}

// 5. Origin Allowlist Validation
assert(isApprovedProviderOrigin('https://vidzen.fun/movie/550'), 'vidzen.fun is approved origin');
assert(isApprovedProviderOrigin('https://player.cinezo.live/embed/movie/550'), 'player.cinezo.live is approved origin');
assert(isApprovedProviderOrigin('https://cinesrc.st/embed/movie/550'), 'cinesrc.st is approved origin');
assert(isApprovedProviderOrigin('https://apiplayer.ru/embed/movie/550'), 'apiplayer.ru is approved origin');
assert(isApprovedProviderOrigin('https://yapgrid.com/embed/movie/550'), 'yapgrid.com is approved origin');
assert(isApprovedProviderOrigin('https://moviesapi.to/movie/550'), 'moviesapi.to is approved origin');
assert(!isApprovedProviderOrigin('https://malicious-site.com/embed/movie/550'), 'malicious-site.com is REJECTED');
assert(!isApprovedProviderOrigin('javascript:alert(1)'), 'javascript: URLs REJECTED');

// 6. Failover order progression
assert(getNextFallbackProvider('cinesrc') === 'cinezo', 'Cinesrc fails over to Cinezo');
assert(getNextFallbackProvider('cinezo') === 'vidzen', 'Cinezo fails over to VidZen');
assert(getNextFallbackProvider('vidzen') === 'apiplayer', 'VidZen fails over to APIPlayer');
assert(getNextFallbackProvider('apiplayer') === 'yapgrid', 'APIPlayer fails over to Yapgrid');
assert(getNextFallbackProvider('yapgrid') === 'moviesapi', 'Yapgrid fails over to MoviesAPI.to');

console.log(`\n=== RESULTS: ${passed}/${total} TESTS PASSED ===`);
if (passed === total) {
  console.log('ALL PLAYBACK PROVIDER INTEGRATION & REGRESSION TESTS PASSED!');
} else {
  console.error('SOME TESTS FAILED');
  process.exit(1);
}
