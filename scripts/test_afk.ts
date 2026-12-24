// Unit tests for AFK Mode defaults, settings normalization, and untrusted media/URL validation

import assert from 'node:assert/strict';
import {
  AFK_TIMER_OPTIONS,
  DEFAULT_AFK_SETTINGS,
  normalizeAfkSettings
} from '../src/types/afk';
import {
  sanitizePlainText,
  sanitizeTagList,
  validateCommunityMediaUrl,
  validateMediaDimensions
} from '../src/utils/afkValidation';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

check('Default timer is 60 minutes (1 hour) and default screensaver is movie-tv-carousel', () => {
  assert.equal(DEFAULT_AFK_SETTINGS.timerMinutes, 60);
  assert.equal(DEFAULT_AFK_SETTINGS.activeScreensaverId, 'movie-tv-carousel');
  assert.equal(DEFAULT_AFK_SETTINGS.enabled, true);
});

check('Every configured timer option is preserved by normalizeAfkSettings', () => {
  assert.equal(AFK_TIMER_OPTIONS.length, 12);
  for (const opt of AFK_TIMER_OPTIONS) {
    const out = normalizeAfkSettings({ timerMinutes: opt.value });
    assert.equal(out.timerMinutes, opt.value);
  }
});

check('Invalid timer, transition, color, and opacity fall back safely', () => {
  const out = normalizeAfkSettings({
    timerMinutes: 999 as any,
    transitionStyle: 'glitch' as any,
    clockOverlay: {
      ...DEFAULT_AFK_SETTINGS.clockOverlay,
      color: 'javascript:alert(1)',
      opacity: 99
    }
  });
  assert.equal(out.timerMinutes, 60);
  assert.equal(out.transitionStyle, 'cinematic');
  assert.equal(out.clockOverlay.color, '#FFFFFF');
  assert.equal(out.clockOverlay.opacity, 1);

  const lowOpacity = normalizeAfkSettings({
    clockOverlay: { ...DEFAULT_AFK_SETTINGS.clockOverlay, opacity: 0.01 }
  });
  assert.equal(lowOpacity.clockOverlay.opacity, 0.35);
});

check('validateCommunityMediaUrl blocks unsafe schemes, private hosts, and dangerous extensions', () => {
  const blocked = [
    'javascript:alert(1)',
    'data:image/png;base64,abc',
    'http://example.com/photo.jpg',
    'https://localhost/photo.jpg',
    'https://127.0.0.1/photo.jpg',
    'https://169.254.169.254/latest/meta-data.jpg',
    'https://10.0.0.1/photo.jpg',
    'https://192.168.1.10/photo.jpg',
    'https://user:pass@example.com/photo.jpg',
    'https://example.com/vector.svg',
    'https://example.com/page.html',
    'https://example.com/script.js',
    'https://example.com/shell.php'
  ];
  for (const url of blocked) {
    const res = validateCommunityMediaUrl(url, 'image');
    assert.equal(res.valid, false, `Expected blocked URL: ${url}`);
  }
});

check('validateCommunityMediaUrl accepts direct HTTPS image and video files', () => {
  for (const url of [
    'https://images.example.com/a.jpg',
    'https://images.example.com/b.png',
    'https://images.example.com/c.webp?q=85',
    'https://images.example.com/d.avif'
  ]) {
    assert.equal(validateCommunityMediaUrl(url, 'image').valid, true, `Expected valid image URL: ${url}`);
  }
  for (const url of [
    'https://cdn.example.com/loop.mp4',
    'https://cdn.example.com/loop.webm'
  ]) {
    assert.equal(validateCommunityMediaUrl(url, 'video').valid, true, `Expected valid video URL: ${url}`);
  }
  assert.equal(validateCommunityMediaUrl('https://cdn.example.com/loop.mp4', 'image').valid, false);
  assert.equal(validateCommunityMediaUrl('https://cdn.example.com/pic.jpg', 'video').valid, false);
});

check('validateMediaDimensions enforces 640x360 to 7680x4320 bounds', () => {
  assert.equal(validateMediaDimensions(1920, 1080).valid, true);
  assert.equal(validateMediaDimensions(640, 360).valid, true);
  assert.equal(validateMediaDimensions(7680, 4320).valid, true);
  assert.equal(validateMediaDimensions(639, 360).valid, false);
  assert.equal(validateMediaDimensions(1920, 359).valid, false);
  assert.equal(validateMediaDimensions(8000, 4320).valid, false);
  assert.equal(validateMediaDimensions(0, 1080).valid, false);
});

check('sanitizePlainText and sanitizeTagList strip HTML brackets and control characters', () => {
  assert.equal(sanitizePlainText('<b>Hello\u0000World</b>', 40), 'bHello World/b');
  assert.deepEqual(
    sanitizeTagList('Calm, <script>, calm, NIGHT-Sky, ,, alpha, beta, gamma, delta, extra', 6),
    ['calm', 'script', 'night-sky', 'alpha', 'beta', 'gamma']
  );
});

console.log(`\nALL ${passed} AFK CHECKS PASSED`);
