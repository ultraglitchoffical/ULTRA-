// ULTRA+ Provider Registry & URL Builder Test Suite
// Verifies provider priority, secure URL generation, sandbox enforcement, origin allowlists, and failover chains.

import {
  buildMovieUrl,
  buildEpisodeUrl,
  getProviderSandboxPolicy,
  isApprovedProviderOrigin,
  isAvengersDoomsday
} from '../src/services/playback/playbackService';
import {
  getNextFallbackProvider,
  getProviderById,
  PLAYBACK_PROVIDERS,
  SECURE_SANDBOX_TOKENS
} from '../src/services/playback/providerRegistry';

let passed = 0;
let total = 0;

function assert(condition: boolean, message: string) {
  total++;
  if (condition) {
    passed++;
    console.log(`[PASS] ${message}`);
  } else {
    console.error(`[FAIL] ${message}`);
  }
}

console.log('=== RUNNING ULTRA+ PLAYBACK PROVIDER INTEGRATION TESTS ===\n');

const testTmdbMovieId = 550; // Fight Club
const testTmdbTvId = 1399; // Game of Thrones
const testSeason = 1;
const testEpisode = 1;

// 1. Provider A & B: Cinezo & Cinesrc
const cinezoMovie = buildMovieUrl('cinezo', testTmdbMovieId);
assert(cinezoMovie.includes('player.cinezo.live'), 'Cinezo Movie URL domain valid');
const cinesrcTv = buildEpisodeUrl('cinesrc', testTmdbTvId, testSeason, testEpisode);
assert(cinesrcTv.includes('cinesrc.st'), 'Cinesrc TV URL domain valid');

// 2. Provider C, D, E: Vidy, VidZen, APIPlayer, Yapgrid
const vidzenMovie = buildMovieUrl('vidzen', testTmdbMovieId);
assert(vidzenMovie.includes('vidzen.fun'), 'VidZen Movie URL valid');
const apiPlayerMovie = buildMovieUrl('apiplayer', testTmdbMovieId);
assert(apiPlayerMovie.includes('apiplayer.ru'), 'APIPlayer Movie URL valid');

// 3. Existing providers preserved (VidFast new embed format: player.vidfast.vc)
const nxshaMovie = buildMovieUrl('nxsha', testTmdbMovieId);
assert(nxshaMovie === `https://nxsha.space/embed/movie/${testTmdbMovieId}`, 'NXSHA Movie URL preserved');
const vidfastMovie = buildMovieUrl('vidfast', testTmdbMovieId);
assert(vidfastMovie === `https://player.vidfast.vc/movie/${testTmdbMovieId}`, 'VidFast Movie URL updated to player.vidfast.vc');
const cinemaosMovie = buildMovieUrl('cinemaos', testTmdbMovieId);
assert(cinemaosMovie === `https://cinemaos.tech/player/${testTmdbMovieId}`, 'CinemaOS Movie URL preserved');

// 4. Sandbox Policy Checks
const sandboxedProviders = ['vidzen', 'cinezo', 'cinesrc', 'apiplayer', 'yapgrid', 'nxsha'];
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
assert(isApprovedProviderOrigin('https://player.vidfast.vc/movie/550'), 'player.vidfast.vc is approved origin');
assert(!isApprovedProviderOrigin('https://malicious-site.com/embed/movie/550'), 'malicious-site.com is REJECTED');
assert(!isApprovedProviderOrigin('javascript:alert(1)'), 'javascript: URLs REJECTED');

// 6. Failover order progression
assert(getNextFallbackProvider('cinezo') === 'cinesrc', 'Cinezo fails over to Cinesrc');
assert(getNextFallbackProvider('cinesrc') === 'vidy', 'Cinesrc fails over to Vidy');
assert(getNextFallbackProvider('vidzen') === 'apiplayer', 'VidZen fails over to APIPlayer');
assert(getNextFallbackProvider('apiplayer') === 'yapgrid', 'APIPlayer fails over to Yapgrid');
assert(getNextFallbackProvider('nxsha') === 'vidfast', 'NXSHA fails over to VidFast');

const nxshaDef = PLAYBACK_PROVIDERS.find((p) => p.id === 'nxsha');
const vidfastDef = PLAYBACK_PROVIDERS.find((p) => p.id === 'vidfast');
assert(nxshaDef?.priority === 7 && vidfastDef?.priority === 8, 'NXSHA (7) and VidFast (8) priority order normalized');

// 7. VidFast TMDB & IMDb embed URLs
assert(
  buildEpisodeUrl('vidfast', testTmdbTvId, 1, 1) === 'https://player.vidfast.vc/tv/1399/1/1',
  'VidFast TV TMDB URL matches player.vidfast.vc/tv/{tmdbId}/{season}/{episode}'
);
assert(
  buildMovieUrl('vidfast', 'tt0137523') === 'https://player.vidfast.vc/movie/tt0137523',
  'VidFast Movie direct IMDb URL valid'
);
assert(
  buildMovieUrl('vidfast', testTmdbMovieId, 'tt0137523', { preferImdb: true }) === 'https://player.vidfast.vc/movie/tt0137523',
  'VidFast Movie preferImdb URL valid'
);
assert(
  buildEpisodeUrl('vidfast', 'tt0944947', 1, 1) === 'https://player.vidfast.vc/tv/tt0944947/1/1',
  'VidFast TV direct IMDb URL valid'
);
assert(
  buildEpisodeUrl('vidfast', testTmdbTvId, 1, 1, 'tt0944947', { preferImdb: true }) === 'https://player.vidfast.vc/tv/tt0944947/1/1',
  'VidFast TV preferImdb URL valid'
);

// 8. Retired provider fallbacks (vidcore, moviesapi)
assert(getProviderById('vidcore').id === 'cinezo', 'Retired vidcore falls back to cinezo');
assert(getProviderById('moviesapi').id === 'cinezo', 'Retired moviesapi falls back to cinezo');
assert(!PLAYBACK_PROVIDERS.some((p) => p.id === 'vidcore' || p.id === 'moviesapi'), 'Registry excludes vidcore and moviesapi');

// 9. Avengers: Doomsday unlocked
assert(isAvengersDoomsday(1003596, undefined, undefined, 'movie') === false, 'TMDB 1003596 unlocked');
assert(isAvengersDoomsday(undefined, undefined, 'tt21357150', 'movie') === false, 'IMDb tt21357150 unlocked');
assert(isAvengersDoomsday(undefined, 'Avengers: Doomsday', undefined, 'movie') === false, 'Avengers: Doomsday unlocked');

let allowedTmdb = false;
try {
  buildMovieUrl('vidfast', 1003596);
  allowedTmdb = true;
} catch {
  allowedTmdb = false;
}
assert(allowedTmdb, 'buildMovieUrl allows TMDB 1003596');

let allowedImdb = false;
try {
  buildMovieUrl('vidfast', 550, 'tt21357150');
  allowedImdb = true;
} catch {
  allowedImdb = false;
}
assert(allowedImdb, 'buildMovieUrl allows IMDb tt21357150');

console.log(`\n=== RESULTS: ${passed}/${total} TESTS PASSED ===`);
if (passed === total) {
  console.log('ALL PLAYBACK PROVIDER INTEGRATION & REGRESSION TESTS PASSED!');
} else {
  console.error('SOME TESTS FAILED');
  process.exit(1);
}
