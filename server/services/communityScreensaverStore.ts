// ULTRA+ Community Screensaver Store
// Persists moderated community screensaver submissions, ratings, and reports.
// Mirrors the file-backed durability pattern used by community4kStore.ts; never seeds fake submissions or ratings.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AfkOriginalStyle,
  CommunityModerationStatus,
  CommunityScreensaver,
  CommunityScreensaverReport
} from '../../src/types/afk';

interface StoredRating {
  screensaverId: string;
  userId: string;
  rating: number;
  updatedAt: string;
}

interface CommunityScreensaverDb {
  screensavers: CommunityScreensaver[];
  ratings: StoredRating[];
  reports: CommunityScreensaverReport[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'community-screensavers-db.json');

const EMPTY_DB: CommunityScreensaverDb = {
  screensavers: [],
  ratings: [],
  reports: []
};

export const VALID_STYLES: AfkOriginalStyle[] = [
  'cinematic',
  'minimalist',
  'abstract',
  'ambient',
  'nature',
  'space',
  'architecture',
  'atmospheric',
  'seasonal',
  'artistic'
];

class CommunityScreensaverStore {
  private db: CommunityScreensaverDb = { ...EMPTY_DB };
  private loaded = false;

  private ensureLoaded() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (!fs.existsSync(DB_FILE)) {
        this.db = { screensavers: [], ratings: [], reports: [] };
        return;
      }
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<CommunityScreensaverDb>;
      this.db = {
        screensavers: Array.isArray(parsed.screensavers) ? parsed.screensavers : [],
        ratings: Array.isArray(parsed.ratings) ? parsed.ratings : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : []
      };
    } catch {
      this.db = { screensavers: [], ratings: [], reports: [] };
    }
  }

  private persist() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.db, null, 2), 'utf8');
      fs.renameSync(tmpPath, DB_FILE);
    } catch {
      // Non-fatal in read-only environments
    }
  }

  private recomputeRating(screensaverId: string) {
    const item = this.db.screensavers.find((s) => s.id === screensaverId);
    if (!item) return;
    const itemRatings = this.db.ratings.filter((r) => r.screensaverId === screensaverId);
    if (itemRatings.length === 0) {
      item.avgRating = 0;
      item.ratingCount = 0;
      return;
    }
    const sum = itemRatings.reduce((acc, r) => acc + r.rating, 0);
    item.avgRating = Number((sum / itemRatings.length).toFixed(2));
    item.ratingCount = itemRatings.length;
  }

  private toPublicView(item: CommunityScreensaver, viewerUserId?: string): CommunityScreensaver {
    const userRating = viewerUserId
      ? this.db.ratings.find((r) => r.screensaverId === item.id && r.userId === viewerUserId)?.rating
      : undefined;
    return {
      id: item.id,
      title: item.title,
      description: item.description,
      category: item.category,
      tags: item.tags,
      mediaType: item.mediaType,
      mediaUrl: item.mediaUrl,
      thumbnailUrl: item.thumbnailUrl,
      width: item.width,
      height: item.height,
      sizeBytes: item.sizeBytes,
      creatorId: item.creatorId,
      creatorName: item.creatorName,
      moderationStatus: item.moderationStatus,
      moderationNotes: viewerUserId === item.creatorId ? item.moderationNotes : undefined,
      isFeatured: item.isFeatured,
      avgRating: item.avgRating,
      ratingCount: item.ratingCount,
      usageCount: item.usageCount,
      userRating,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    };
  }

  listApproved(options: {
    category?: string;
    tag?: string;
    search?: string;
    sort?: 'popular' | 'recent' | 'rating' | 'featured';
    viewerUserId?: string;
  }): CommunityScreensaver[] {
    this.ensureLoaded();
    let list = this.db.screensavers.filter((s) => s.moderationStatus === 'approved');

    if (options.category && options.category !== 'all') {
      list = list.filter((s) => s.category === options.category);
    }
    if (options.tag) {
      const tagLower = options.tag.toLowerCase();
      list = list.filter((s) => s.tags.some((t) => t.toLowerCase() === tagLower));
    }
    if (options.search) {
      const q = options.search.toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.creatorName.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    const sort = options.sort || 'popular';
    list.sort((a, b) => {
      if (sort === 'featured') {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return b.usageCount - a.usageCount;
      }
      if (sort === 'rating') {
        if (b.avgRating !== a.avgRating) return b.avgRating - a.avgRating;
        return b.ratingCount - a.ratingCount;
      }
      if (sort === 'recent') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return b.usageCount - a.usageCount || b.avgRating - a.avgRating;
    });

    return list.map((s) => this.toPublicView(s, options.viewerUserId));
  }

  listByCreator(creatorId: string): CommunityScreensaver[] {
    this.ensureLoaded();
    return this.db.screensavers
      .filter((s) => s.creatorId === creatorId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((s) => this.toPublicView(s, creatorId));
  }

  submit(input: {
    title: string;
    description: string;
    category: AfkOriginalStyle;
    tags: string[];
    mediaType: 'image' | 'video';
    mediaUrl: string;
    thumbnailUrl?: string;
    width?: number;
    height?: number;
    sizeBytes?: number;
    creatorId: string;
    creatorName: string;
  }): CommunityScreensaver {
    this.ensureLoaded();
    const now = new Date().toISOString();
    const item: CommunityScreensaver = {
      id: `css_${crypto.randomBytes(8).toString('hex')}`,
      title: input.title,
      description: input.description,
      category: input.category,
      tags: input.tags,
      mediaType: input.mediaType,
      mediaUrl: input.mediaUrl,
      thumbnailUrl: input.thumbnailUrl,
      width: input.width,
      height: input.height,
      sizeBytes: input.sizeBytes,
      creatorId: input.creatorId,
      creatorName: input.creatorName,
      moderationStatus: 'pending', // Never auto-publish untrusted community submissions
      moderationNotes: '',
      isFeatured: false,
      avgRating: 0,
      ratingCount: 0,
      usageCount: 0,
      createdAt: now,
      updatedAt: now
    };
    this.db.screensavers.unshift(item);
    this.persist();
    return this.toPublicView(item, input.creatorId);
  }

  rate(screensaverId: string, userId: string, rating: number): CommunityScreensaver | null {
    this.ensureLoaded();
    const item = this.db.screensavers.find(
      (s) => s.id === screensaverId && s.moderationStatus === 'approved'
    );
    if (!item) return null;

    const existing = this.db.ratings.find(
      (r) => r.screensaverId === screensaverId && r.userId === userId
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.rating = rating;
      existing.updatedAt = now;
    } else {
      this.db.ratings.push({ screensaverId, userId, rating, updatedAt: now });
    }
    this.recomputeRating(screensaverId);
    item.updatedAt = now;
    this.persist();
    return this.toPublicView(item, userId);
  }

  report(screensaverId: string, reporterId: string, reason: string, details: string): CommunityScreensaverReport | null {
    this.ensureLoaded();
    const item = this.db.screensavers.find((s) => s.id === screensaverId);
    if (!item) return null;

    const existing = this.db.reports.find(
      (r) => r.screensaverId === screensaverId && r.reporterId === reporterId
    );
    if (existing) return existing;

    const report: CommunityScreensaverReport = {
      id: `csr_${crypto.randomBytes(8).toString('hex')}`,
      screensaverId,
      screensaverTitle: item.title,
      reporterId,
      reason,
      details,
      status: 'open',
      createdAt: new Date().toISOString()
    };
    this.db.reports.unshift(report);
    const openReportsForItem = this.db.reports.filter(
      (r) => r.screensaverId === screensaverId && r.status === 'open'
    ).length;
    if (openReportsForItem >= 3 && item.moderationStatus === 'approved') {
      item.moderationStatus = 'flagged';
      item.updatedAt = new Date().toISOString();
    }
    this.persist();
    return report;
  }

  incrementUsage(screensaverId: string): boolean {
    this.ensureLoaded();
    const item = this.db.screensavers.find(
      (s) => s.id === screensaverId && s.moderationStatus === 'approved'
    );
    if (!item) return false;
    item.usageCount += 1;
    this.persist();
    return true;
  }

  getModerationQueue() {
    this.ensureLoaded();
    return {
      pending: this.db.screensavers.filter((s) => s.moderationStatus === 'pending'),
      flagged: this.db.screensavers.filter((s) => s.moderationStatus === 'flagged'),
      approved: this.db.screensavers.filter((s) => s.moderationStatus === 'approved'),
      openReports: this.db.reports.filter((r) => r.status === 'open')
    };
  }

  moderate(
    screensaverId: string,
    patch: { status?: CommunityModerationStatus; isFeatured?: boolean; notes?: string }
  ): CommunityScreensaver | null {
    this.ensureLoaded();
    const item = this.db.screensavers.find((s) => s.id === screensaverId);
    if (!item) return null;

    if (patch.status) {
      item.moderationStatus = patch.status;
      if (patch.status === 'approved' || patch.status === 'removed' || patch.status === 'rejected') {
        for (const r of this.db.reports) {
          if (r.screensaverId === screensaverId && r.status === 'open') {
            r.status = patch.status === 'approved' ? 'dismissed' : 'resolved';
          }
        }
      }
    }
    if (typeof patch.isFeatured === 'boolean') {
      item.isFeatured = patch.isFeatured;
    }
    if (typeof patch.notes === 'string') {
      item.moderationNotes = patch.notes;
    }
    item.updatedAt = new Date().toISOString();
    this.persist();
    return item;
  }

  delete(screensaverId: string, requesterId: string, isAdmin: boolean): 'deleted' | 'forbidden' | 'not_found' {
    this.ensureLoaded();
    const idx = this.db.screensavers.findIndex((s) => s.id === screensaverId);
    if (idx === -1) return 'not_found';
    const item = this.db.screensavers[idx];
    if (!isAdmin && item.creatorId !== requesterId) return 'forbidden';

    this.db.screensavers.splice(idx, 1);
    this.db.ratings = this.db.ratings.filter((r) => r.screensaverId !== screensaverId);
    this.db.reports = this.db.reports.filter((r) => r.screensaverId !== screensaverId);
    this.persist();
    return 'deleted';
  }
}

export const communityScreensaverStore = new CommunityScreensaverStore();
