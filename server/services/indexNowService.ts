// ULTRA+ IndexNow Search Engine Instant-Indexing Engine
// Protocol compliant with IndexNow.org, Microsoft Bing, Yandex, Seznam & Naver

import { SITEMAP_ROUTES } from './sitemapService';

export const DEFAULT_INDEXNOW_KEY = '3733e5afc42344ecbd9fed3046bf6c0a';
export const DEFAULT_INDEXNOW_HOST = 'ultraplus.ai.studio';

export interface IndexNowSubmissionLog {
  id: string;
  timestamp: string;
  urlCount: number;
  urls: string[];
  host: string;
  keyLocation: string;
  results: {
    endpoint: string;
    status: number;
    statusText: string;
    success: boolean;
    responseBody?: string;
  }[];
  overallSuccess: boolean;
}

export interface IndexNowStatusReport {
  key: string;
  host: string;
  keyLocation: string;
  activeEndpoints: string[];
  totalSubmissions: number;
  totalUrlsSubmitted: number;
  lastSubmissionTimestamp: string | null;
  history: IndexNowSubmissionLog[];
}

// In-memory submission telemetry log
const submissionHistory: IndexNowSubmissionLog[] = [];
let totalSubmittedUrlsCount = 0;

export const INDEXNOW_ENDPOINTS = [
  'https://api.indexnow.org/indexnow',
  'https://www.bing.com/indexnow',
  'https://yandex.com/indexnow',
  'https://search.seznam.cz/indexnow'
];

class IndexNowService {
  private key: string;
  private defaultHost: string;

  constructor() {
    this.key = process.env.INDEXNOW_KEY || DEFAULT_INDEXNOW_KEY;
    this.defaultHost = process.env.INDEXNOW_HOST || DEFAULT_INDEXNOW_HOST;
  }

  public getKey(): string {
    return this.key;
  }

  public getHost(): string {
    return this.defaultHost;
  }

  public getKeyLocation(host?: string): string {
    const targetHost = host || this.defaultHost;
    return `https://${targetHost}/${this.key}.txt`;
  }

  /**
   * Submits a single URL via the IndexNow HTTP GET format:
   * https://<searchengine>/indexnow?url=url-changed&key=your-key&keyLocation=your-key-location
   */
  public async submitSingleUrlViaGet(url: string, hostOverride?: string): Promise<IndexNowSubmissionLog> {
    const targetHost = hostOverride || this.defaultHost;
    const keyLocation = this.getKeyLocation(targetHost);

    let fullUrl = url.trim();
    if (!fullUrl.startsWith('http://') && !fullUrl.startsWith('https://')) {
      const cleanPath = fullUrl.startsWith('/') ? fullUrl : `/${fullUrl}`;
      fullUrl = `https://${targetHost}${cleanPath}`;
    }

    const results: IndexNowSubmissionLog['results'] = [];

    for (const endpoint of INDEXNOW_ENDPOINTS) {
      const baseApiUrl = endpoint;
      const getUrl = `${baseApiUrl}?url=${encodeURIComponent(fullUrl)}&key=${encodeURIComponent(this.key)}&keyLocation=${encodeURIComponent(keyLocation)}`;

      try {
        const response = await fetch(getUrl, {
          method: 'GET',
          headers: {
            'User-Agent': 'ULTRA-Plus-IndexNow-Enterprise/2.0'
          }
        });

        const status = response.status;
        const statusText = response.statusText;
        let responseBody = '';
        try {
          responseBody = await response.text();
        } catch {
          // ignore
        }

        const success = status >= 200 && status < 300;
        results.push({
          endpoint: getUrl,
          status,
          statusText,
          success,
          responseBody: responseBody.slice(0, 300)
        });
      } catch (err: any) {
        results.push({
          endpoint: getUrl,
          status: 0,
          statusText: err.message || 'Network Error',
          success: false,
          responseBody: err.message
        });
      }
    }

    const overallSuccess = results.some((r) => r.success);
    const logEntry: IndexNowSubmissionLog = {
      id: `idx_get_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      urlCount: 1,
      urls: [fullUrl],
      host: targetHost,
      keyLocation,
      results,
      overallSuccess
    };

    submissionHistory.unshift(logEntry);
    if (submissionHistory.length > 50) {
      submissionHistory.pop();
    }
    if (overallSuccess) {
      totalSubmittedUrlsCount += 1;
    }

    return logEntry;
  }

  /**
   * Submits a list of absolute or relative URLs to IndexNow endpoints via HTTP POST JSON.
   */
  public async submitUrls(
    urls: string[],
    hostOverride?: string
  ): Promise<IndexNowSubmissionLog> {
    const targetHost = hostOverride || this.defaultHost;
    const keyLocation = this.getKeyLocation(targetHost);

    // Normalize URLs to full absolute URLs matching the target host
    const normalizedUrls = urls
      .map((u) => u.trim())
      .filter((u) => u.length > 0)
      .map((u) => {
        if (u.startsWith('http://') || u.startsWith('https://')) {
          return u;
        }
        const cleanPath = u.startsWith('/') ? u : `/${u}`;
        return `https://${targetHost}${cleanPath}`;
      });

    // Remove duplicates
    const uniqueUrls = Array.from(new Set(normalizedUrls));

    if (uniqueUrls.length === 0) {
      throw new Error('No valid URLs provided for IndexNow submission.');
    }

    const payload = {
      host: targetHost,
      key: this.key,
      keyLocation: keyLocation,
      urlList: uniqueUrls
    };

    const results: IndexNowSubmissionLog['results'] = [];

    // Dispatch to IndexNow endpoints
    for (const endpoint of INDEXNOW_ENDPOINTS) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'User-Agent': 'ULTRA-Plus-IndexNow-Enterprise/2.0'
          },
          body: JSON.stringify(payload)
        });

        const status = response.status;
        const statusText = response.statusText;
        let responseBody = '';
        try {
          responseBody = await response.text();
        } catch {
          // Ignore body read errors
        }

        // IndexNow returns 200 OK or 202 Accepted on success
        const success = status >= 200 && status < 300;

        results.push({
          endpoint,
          status,
          statusText,
          success,
          responseBody: responseBody.slice(0, 300)
        });
      } catch (err: any) {
        results.push({
          endpoint,
          status: 0,
          statusText: err.message || 'Network Error',
          success: false,
          responseBody: err.message
        });
      }
    }

    const overallSuccess = results.some((r) => r.success);
    const logEntry: IndexNowSubmissionLog = {
      id: `idx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      urlCount: uniqueUrls.length,
      urls: uniqueUrls,
      host: targetHost,
      keyLocation,
      results,
      overallSuccess
    };

    submissionHistory.unshift(logEntry);
    if (submissionHistory.length > 50) {
      submissionHistory.pop();
    }

    if (overallSuccess) {
      totalSubmittedUrlsCount += uniqueUrls.length;
    }

    return logEntry;
  }

  /**
   * Submits the entire ULTRA+ sitemap and discovery routes to IndexNow.
   */
  public async submitAllSitemap(hostOverride?: string): Promise<IndexNowSubmissionLog> {
    const targetHost = hostOverride || this.defaultHost;
    
    // Collect all core routes from SITEMAP_ROUTES
    const allUrls = SITEMAP_ROUTES.map((route) => {
      const cleanPath = route.path ? (route.path.startsWith('/') ? route.path : `/${route.path}`) : '';
      return `https://${targetHost}${cleanPath}`;
    });

    // Add explicit media hubs
    const extraHubs = [
      `https://${targetHost}/`,
      `https://${targetHost}/home`,
      `https://${targetHost}/movies`,
      `https://${targetHost}/series`,
      `https://${targetHost}/trending`,
      `https://${targetHost}/discover`,
      `https://${targetHost}/genres`,
      `https://${targetHost}/franchises`,
      `https://${targetHost}/party`,
      `https://${targetHost}/binge-planner`,
      `https://${targetHost}/status`,
      `https://${targetHost}/about`,
      `https://${targetHost}/legal`
    ];

    const combinedUrls = Array.from(new Set([...allUrls, ...extraHubs]));
    return this.submitUrls(combinedUrls, targetHost);
  }

  /**
   * Returns current status report and submission telemetry.
   */
  public getStatusReport(hostOverride?: string): IndexNowStatusReport {
    const targetHost = hostOverride || this.defaultHost;
    return {
      key: this.key,
      host: targetHost,
      keyLocation: this.getKeyLocation(targetHost),
      activeEndpoints: INDEXNOW_ENDPOINTS,
      totalSubmissions: submissionHistory.length,
      totalUrlsSubmitted: totalSubmittedUrlsCount,
      lastSubmissionTimestamp: submissionHistory[0]?.timestamp || null,
      history: submissionHistory
    };
  }
}

export const indexNowService = new IndexNowService();
