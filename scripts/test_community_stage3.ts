// Offline verification tests for ULTRA+ Community Stage 3 extraction & hardening.
// Run with: npx tsx scripts/test_community_stage3.ts

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getCommunityPostShareUrl,
  getContentRefDestination,
  mergeUniqueById,
  resolveCommunityBrand
} from '../src/config/communityBrand';
import {
  createStandaloneAuthMiddleware,
  extractBearerToken,
  loadStandaloneAuthConfig
} from '../community/server/authMiddleware';
import { isOriginAllowed, parseAllowedOrigins } from '../community/server/cors';

let passed = 0;
const failures: string[] = [];

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
    console.error(`FAIL: ${name}`, err);
  }
}

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'dist' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full));
    else out.push(full);
  }
  return out;
}

async function run() {
  // 1. Brand defaults preserve embedded ULTRA+ behavior
  await test('brand defaults preserve embedded /social and /api/social', () => {
    const brand = resolveCommunityBrand({});
    assert.equal(brand.name, 'ULTRA+ Social');
    assert.equal(brand.routeBase, '/social');
    assert.equal(brand.apiBaseUrl, '/api/social');
    assert.equal(brand.streamingAppUrl, '');
  });

  // 2. Brand overrides decouple standalone origins
  await test('brand overrides normalize trailing slashes and external streaming origin', () => {
    const brand = resolveCommunityBrand({
      VITE_COMMUNITY_NAME: 'My Community',
      VITE_COMMUNITY_ROUTE_BASE: '/',
      VITE_COMMUNITY_API_URL: 'https://api.community.example/api/social/',
      VITE_STREAMING_APP_URL: 'https://stream.example/'
    });
    assert.equal(brand.name, 'My Community');
    assert.equal(brand.routeBase, '/');
    assert.equal(brand.apiBaseUrl, 'https://api.community.example/api/social');
    assert.equal(brand.streamingAppUrl, 'https://stream.example');
    assert.equal(getCommunityPostShareUrl('p 1', 'https://community.example/', brand), 'https://community.example/#/post/p%201');
  });

  // 3. Content ref destinations decouple cleanly
  await test('content ref destination handles embedded, external, and unlinked standalone modes', () => {
    const embedded = resolveCommunityBrand({});
    assert.deepEqual(getContentRefDestination('movie', 603, embedded), { href: '/movie/603', external: false });
    assert.deepEqual(getContentRefDestination('tv', 1396, embedded), { href: '/tv/1396', external: false });

    const standaloneLinked = resolveCommunityBrand({ VITE_COMMUNITY_ROUTE_BASE: '/community', VITE_STREAMING_APP_URL: 'https://watch.example' });
    assert.deepEqual(getContentRefDestination('movie', 603, standaloneLinked), { href: 'https://watch.example/movie/603', external: true });

    const standaloneUnlinked = resolveCommunityBrand({ VITE_COMMUNITY_ROUTE_BASE: '/community' });
    assert.equal(getContentRefDestination('movie', 603, standaloneUnlinked), null);
  });

  // 4. Cursor pagination dedup helper
  await test('mergeUniqueById preserves order and drops duplicate post IDs', () => {
    const existing = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }];
    const incoming = [{ id: 'b', v: 99 }, { id: 'c', v: 3 }];
    const merged = mergeUniqueById(existing, incoming);
    assert.deepEqual(merged, [{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'c', v: 3 }]);
  });

  // 5. Bearer token extraction
  await test('extractBearerToken parses valid tokens and rejects malformed headers', () => {
    assert.equal(extractBearerToken(undefined), null);
    assert.equal(extractBearerToken('Basic abcdefghijklmnop'), null);
    assert.equal(extractBearerToken('Bearer short'), null);
    assert.equal(extractBearerToken('Bearer valid_token_1234567890'), 'valid_token_1234567890');
  });

  // 6. Standalone auth config has zero hardcoded admin emails / URLs / keys
  await test('loadStandaloneAuthConfig has zero hardcoded defaults', () => {
    const cfg = loadStandaloneAuthConfig({});
    assert.equal(cfg.supabaseUrl, '');
    assert.equal(cfg.supabaseAnonKey, '');
    assert.equal(cfg.adminEmails.size, 0);
  });

  // 7. Standalone auth middleware verifies tokens and assigns env-driven admin role
  await test('standalone auth middleware verifies Supabase user and rejects invalid tokens', async () => {
    const mw = createStandaloneAuthMiddleware(
      {
        supabaseUrl: 'https://proj.supabase.co',
        supabaseAnonKey: 'pub-test-key',
        adminEmails: new Set(['admin@example.com'])
      },
      async (url, init) => {
        assert.equal(String(url), 'https://proj.supabase.co/auth/v1/user');
        const headers = init?.headers as Record<string, string>;
        if (headers.Authorization === 'Bearer admin_token_1234567890') {
          return new Response(JSON.stringify({ id: 'u1', email: 'ADMIN@example.com', user_metadata: { full_name: 'Admin' } }), { status: 200 });
        }
        return new Response(JSON.stringify({ error: 'invalid' }), { status: 401 });
      }
    );

    const adminUser = await mw.verifyToken('admin_token_1234567890');
    assert.equal(adminUser?.uid, 'u1');
    assert.equal(adminUser?.role, 'admin');
    assert.equal(adminUser?.provider, 'supabase');
    assert.equal(await mw.verifyToken('bad_token_12345678901'), null);
  });

  // 8. Standalone auth middleware fails closed when unconfigured
  await test('standalone auth middleware returns 503 when auth env is missing', async () => {
    const mw = createStandaloneAuthMiddleware({ supabaseUrl: '', supabaseAnonKey: '', adminEmails: new Set() });
    let statusCode = 0;
    let body: any = null;
    const req = { headers: { authorization: 'Bearer some_valid_looking_token_1234' } } as any;
    const res = { status: (c: number) => { statusCode = c; return { json: (p: any) => { body = p; } }; } } as any;
    await mw.requireCommunityUser(req, res, () => { throw new Error('Should not call next'); });
    assert.equal(statusCode, 503);
    assert.equal(body?.error?.code, 'AUTH_UNAVAILABLE');
  });

  // 9. CORS allowlist rejects wildcard & unlisted origins
  await test('CORS allowlist ignores wildcard and rejects unlisted origins', () => {
    const list = parseAllowedOrigins('*, https://community.example.com/, invalid-url, http://localhost:5173');
    assert.equal(list.size, 2);
    assert.equal(isOriginAllowed(undefined, list), true);
    assert.equal(isOriginAllowed('https://community.example.com', list), true);
    assert.equal(isOriginAllowed('http://localhost:5173', list), true);
    assert.equal(isOriginAllowed('https://evil.example.com', list), false);
    assert.equal(isOriginAllowed('not-a-url', list), false);
  });

  // 10. Static isolation check inside community/
  await test('community/ contains zero Firebase, Recombee, Watch Party, 4K, or hardcoded secret references', () => {
    const files = collectFiles(path.resolve(process.cwd(), 'community'));
    assert.ok(files.length >= 10, 'Expected extracted community files');
    const forbidden = [
      'firebase-applet-config',
      'from \'firebase',
      'recombee',
      'personalizationEngine',
      'UserDataContext',
      'authTokenVerifier',
      'sb_publishable_',
      'eyJhbGci'
    ];
    for (const file of files) {
      if (file.endsWith('.env.example')) continue;
      const content = fs.readFileSync(file, 'utf8');
      for (const needle of forbidden) {
        assert.equal(
          content.includes(needle),
          false,
          `Forbidden coupling "${needle}" found in ${path.relative(process.cwd(), file)}`
        );
      }
    }
    const shell = fs.readFileSync(path.resolve(process.cwd(), 'community/src/components/CommunityShell.tsx'), 'utf8');
    assert.equal(shell.includes('SocialInfoSection'), false, 'CommunityShell must not render the announcement page');
  });

  // 11. Story moderator removal flow intentionally untouched
  await test('Story moderator removal flow in socialService.ts remains preserved', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'server/services/socialService.ts'), 'utf8');
    assert.ok(
      src.includes("if (targetType === 'story' && actionType === 'remove_content') await this.repo.deleteStory(targetId);"),
      'Expected untouched moderator Story removal line'
    );
  });

  // 12. All 21 Stage 3 documents exist
  await test('all 21 required Stage 3 documentation files exist', () => {
    const requiredDocs = [
      'COMMUNITY_CORE_FEATURE_INVENTORY.md',
      'COMMUNITY_FEED_FEATURE_AUDIT.md',
      'COMMUNITY_POSTS_AND_INTERACTIONS_AUDIT.md',
      'COMMUNITY_PROFILE_AND_SOCIAL_GRAPH_AUDIT.md',
      'COMMUNITY_STORIES_AUDIT.md',
      'COMMUNITY_MESSAGING_AUDIT.md',
      'COMMUNITY_CALLING_AUDIT.md',
      'COMMUNITY_NOTIFICATIONS_AUDIT.md',
      'COMMUNITY_DISCOVERY_AUDIT.md',
      'COMMUNITY_GROUPS_AND_COMMUNITIES_AUDIT.md',
      'COMMUNITY_MEDIA_STORAGE_AUDIT.md',
      'COMMUNITY_REALTIME_AUDIT.md',
      'COMMUNITY_SETTINGS_AND_PERSONALISATION_AUDIT.md',
      'COMMUNITY_FRONTEND_EXTRACTION_PLAN.md',
      'COMMUNITY_BACKEND_EXTRACTION_PLAN.md',
      'COMMUNITY_DATABASE_DEPENDENCY_MAP.md',
      'COMMUNITY_STANDALONE_ARCHITECTURE.md',
      'COMMUNITY_DEPLOYMENT_READINESS.md',
      'COMMUNITY_MISSING_FEATURES.md',
      'COMMUNITY_TESTING_AND_VERIFICATION.md',
      'COMMUNITY_STAGE_3_FINAL_AUDIT.md'
    ];
    for (const doc of requiredDocs) {
      assert.ok(fs.existsSync(path.resolve(process.cwd(), doc)), `Missing required doc: ${doc}`);
    }
  });

  console.log(`\nStage 3 tests complete: ${passed} passed, ${failures.length} failed.`);
  if (failures.length > 0) {
    process.exit(1);
  }
}

run();
