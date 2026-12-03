// ULTRA+ Flexible IMDb CSV Personal Data Parser & Matcher
// Handles schema-agnostic IMDb CSV files, external ID resolution, and confidence scoring

import { ImdbImportItem, ImdbImportSummary, ContentItem, UserRating } from '../types/index';
import { api } from './api';

// Parse raw CSV string into array of object records
export function parseCSV(rawText: string): Record<string, string>[] {
  const lines = rawText.split(/\r\n|\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  // Parse header
  const headers = parseCSVLine(lines[0]).map((h) => h.trim().toLowerCase());
  const records: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.length === 0) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] !== undefined ? values[idx].trim() : '';
    });
    records.push(row);
  }

  return records;
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let inQuotes = false;
  let current = '';

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' || char === "'") {
      if (inQuotes && line[i + 1] === char) {
        current += char;
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

// Convert raw records into normalized IMDb items
export function normalizeImdbRecords(records: Record<string, string>[]): ImdbImportItem[] {
  return records.map((row) => {
    // Find IMDb ID ('const', 'imdb id', 'id', 'imdb_id', 'url')
    let imdbId = row['const'] || row['imdb id'] || row['id'] || row['imdb_id'] || '';
    if (!imdbId && row['url']) {
      const match = row['url'].match(/tt\d+/);
      if (match) imdbId = match[0];
    }

    // Title
    const title = row['title'] || row['name'] || row['original title'] || 'Untitled';

    // Year
    let year: number | undefined;
    const rawYear = row['year'] || row['release date'] || row['year of release'];
    if (rawYear) {
      const parsed = parseInt(rawYear.substring(0, 4), 10);
      if (!isNaN(parsed) && parsed > 1880 && parsed < 2035) {
        year = parsed;
      }
    }

    // User Rating ('your rating', 'rating', 'user rating', 'my rating')
    let userRating: number | undefined;
    const rawRating = row['your rating'] || row['rating'] || row['user rating'] || row['my rating'];
    if (rawRating) {
      const parsed = parseFloat(rawRating);
      if (!isNaN(parsed)) {
        userRating = Math.min(10, Math.max(1, Math.round(parsed)));
      }
    }

    // Date Rated
    const dateRated = row['date rated'] || row['date'] || row['created'] || new Date().toISOString();

    // Type ('title type', 'type')
    const rawType = (row['title type'] || row['type'] || '').toLowerCase();
    const itemType: 'movie' | 'tv' = rawType.includes('tv') || rawType.includes('series') || rawType.includes('episode') ? 'tv' : 'movie';

    return {
      imdbId,
      title,
      year,
      userRating,
      dateRated,
      itemType,
      status: 'unmatched',
      confidence: 'low'
    };
  });
}

// Match parsed IMDb items against TMDB Catalog
export async function matchImdbItemsWithTMDB(
  items: ImdbImportItem[],
  onProgress?: (processed: number, total: number) => void
): Promise<ImdbImportSummary> {
  const matchedItems: ImdbImportItem[] = [];
  let matchedCount = 0;
  let reviewCount = 0;
  let unmatchedCount = 0;

  // Process in small parallel batches to avoid throttling
  const batchSize = 5;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (item) => {
        try {
          // Search TMDB by title
          const searchResults = await api.searchContent(item.title, 1);
          if (searchResults && searchResults.length > 0) {
            // Check for exact title + year match
            const exactMatch = searchResults.find((res) => {
              const titleMatch = res.title.toLowerCase() === item.title.toLowerCase();
              const yearMatch =
                !item.year ||
                !res.year ||
                res.year === item.year ||
                Math.abs(res.year - item.year) <= 1;
              return titleMatch && yearMatch;
            });

            if (exactMatch) {
              item.status = 'matched';
              item.confidence = 'high';
              item.matchedTmdbItem = exactMatch;
              matchedCount++;
            } else {
              // Close match
              const closeMatch = searchResults[0];
              item.status = 'needs_review';
              item.confidence = 'medium';
              item.matchedTmdbItem = closeMatch;
              reviewCount++;
            }
          } else {
            item.status = 'unmatched';
            item.confidence = 'low';
            unmatchedCount++;
          }
        } catch {
          item.status = 'unmatched';
          item.confidence = 'low';
          unmatchedCount++;
        }
        matchedItems.push(item);
      })
    );

    if (onProgress) {
      onProgress(Math.min(i + batchSize, items.length), items.length);
    }
  }

  return {
    totalFound: items.length,
    matchedCount,
    reviewCount,
    unmatchedCount,
    importedAt: new Date().toISOString(),
    items: matchedItems
  };
}

// Convert matched IMDb items to ULTRA+ UserRating objects
export function convertToUserRatings(items: ImdbImportItem[]): UserRating[] {
  return items
    .filter((item) => item.userRating !== undefined && item.matchedTmdbItem)
    .map((item) => {
      const tmdb = item.matchedTmdbItem!;
      return {
        id: `imdb_rate_${item.imdbId || tmdb.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        contentId: tmdb.id,
        type: tmdb.type || 'movie',
        title: tmdb.title,
        posterPath: tmdb.posterPath,
        backdropPath: tmdb.backdropPath,
        releaseDate: tmdb.releaseDate,
        rating: item.userRating!,
        genres: tmdb.genres,
        ratedAt: item.dateRated || new Date().toISOString(),
        source: 'imdb_import'
      };
    });
}
