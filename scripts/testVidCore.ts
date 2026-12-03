// ULTRASTREAM VidCore Provider Verification Script
import { VidCoreProvider } from '../src/services/playback/VidCoreProvider';

function runTests() {
  console.log('--- RUNNING VIDCORE PROVIDER VERIFICATION ---');
  const provider = new VidCoreProvider('https://vidcore.org');
  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName}`);
      process.exit(1);
    }
  }

  // 1. Movie URL Tests
  assert(
    provider.getMovieUrl(550) === 'https://vidcore.org/embed/movie/550',
    'Movie URL format for Fight Club (550)'
  );
  assert(
    provider.getMovieUrl(157336) === 'https://vidcore.org/embed/movie/157336',
    'Movie URL format for Interstellar (157336)'
  );

  // 2. TV Series Episode URL Tests
  assert(
    provider.getEpisodeUrl(1399, 1, 1) === 'https://vidcore.org/embed/tv/1399/1/1',
    'TV Series URL format for Game of Thrones S1E1 (1399/1/1)'
  );
  assert(
    provider.getEpisodeUrl(66732, 4, 9) === 'https://vidcore.org/embed/tv/66732/4/9',
    'TV Series URL format for Stranger Things S4E9 (66732/4/9)'
  );

  // 3. Provider Name
  assert(provider.getProviderName() === 'VidCore', 'Provider name is VidCore');

  // 4. Invalid Movie ID
  let errorCaught = false;
  try {
    provider.getMovieUrl(0);
  } catch {
    errorCaught = true;
  }
  assert(errorCaught, 'Rejects ID 0 for movie');

  // 5. Invalid TV Season/Episode
  let tvErrorCaught = false;
  try {
    provider.getEpisodeUrl(1399, 0, 1);
  } catch {
    tvErrorCaught = true;
  }
  assert(tvErrorCaught, 'Rejects Season 0 for TV');

  // 6. Validation Request
  const validMovie = provider.validatePlaybackRequest({ type: 'movie', tmdbId: 550 });
  assert(validMovie.valid === true, 'Validates movie request');

  const validTv = provider.validatePlaybackRequest({ type: 'tv', tmdbId: 1399, seasonNumber: 1, episodeNumber: 1 });
  assert(validTv.valid === true, 'Validates TV request');

  const invalidTv = provider.validatePlaybackRequest({ type: 'tv', tmdbId: 1399, seasonNumber: 1 });
  assert(invalidTv.valid === false, 'Rejects TV request missing episode');

  console.log(`\n🎉 ALL ${passed}/${total} VIDCORE TESTS PASSED!`);
}

runTests();
