// ULTRA+ Social — Sliding-Window Server-Side Rate Limiter
// Uses hashed IP keys to avoid retaining raw client IP addresses in logs or memory.

import crypto from 'crypto';

interface RateLimitRule {
  max: number;
  windowMs: number;
}

const DEFAULT_RULES: Record<string, RateLimitRule> = {
  profile_write: { max: 10, windowMs: 60_000 },
  post_create: { max: 12, windowMs: 60_000 },
  post_edit: { max: 20, windowMs: 60_000 },
  comment_create: { max: 30, windowMs: 60_000 },
  reaction_toggle: { max: 60, windowMs: 60_000 },
  follow_action: { max: 30, windowMs: 60_000 },
  story_create: { max: 8, windowMs: 60_000 },
  story_reply: { max: 20, windowMs: 60_000 },
  message_send: { max: 40, windowMs: 60_000 },
  call_create: { max: 10, windowMs: 60_000 },
  call_signal: { max: 120, windowMs: 60_000 },
  report_create: { max: 8, windowMs: 300_000 },
  feedback_vote: { max: 10, windowMs: 60_000 },
  search: { max: 45, windowMs: 60_000 },
  media_upload: { max: 15, windowMs: 60_000 },
  admin_action: { max: 60, windowMs: 60_000 }
};

export function hashClientIp(rawIp: string | undefined): string {
  const input = String(rawIp || 'unknown');
  return crypto.createHash('sha256').update(`ultra-social-ip:${input}`).digest('hex').slice(0, 16);
}

export class SocialRateLimiter {
  private buckets = new Map<string, number[]>();
  private rules: Record<string, RateLimitRule>;

  constructor(customRules?: Record<string, RateLimitRule>) {
    this.rules = { ...DEFAULT_RULES, ...(customRules || {}) };
  }

  check(action: string, actorKey: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const rule = this.rules[action] || { max: 30, windowMs: 60_000 };
    const key = `${action}:${actorKey}`;
    const cutoff = nowMs - rule.windowMs;

    const existing = this.buckets.get(key) || [];
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= rule.max) {
      const oldest = active[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + rule.windowMs - nowMs) / 1000));
      this.buckets.set(key, active);
      return { allowed: false, retryAfterSec };
    }

    active.push(nowMs);
    this.buckets.set(key, active);

    // Opportunistic sweep to prevent unbounded growth
    if (this.buckets.size > 5000) {
      this.sweep(nowMs);
    }

    return { allowed: true, retryAfterSec: 0 };
  }

  reset() {
    this.buckets.clear();
  }

  private sweep(nowMs: number) {
    const maxWindow = 300_000;
    const cutoff = nowMs - maxWindow;
    for (const [key, list] of this.buckets.entries()) {
      const active = list.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, active);
      }
    }
  }
}

export const socialRateLimiter = new SocialRateLimiter();
