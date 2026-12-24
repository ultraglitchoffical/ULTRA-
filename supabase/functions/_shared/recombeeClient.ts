/**
 * ULTRA+ Recombee REST Client (Deno / Web Standard compatible)
 *
 * - Zero Node.js SDK dependencies; uses standard fetch, AbortController, and Web Crypto HMAC-SHA1.
 * - Reads credentials strictly from environment getter (Edge Function secrets).
 * - Never exposes RECOMBEE_PRIVATE_TOKEN, signed URLs, or raw hmac_sign values in logs or errors.
 * - Implements timeouts, exponential backoff retries on transient errors, and strict quota detection.
 */

export type RecombeePropertyType =
  | 'int'
  | 'double'
  | 'string'
  | 'boolean'
  | 'timestamp'
  | 'set'
  | 'image'
  | 'imageList';

export interface RecombeePropertyDefinition {
  name: string;
  type: RecombeePropertyType;
}

export interface RecombeeConfig {
  databaseId: string;
  privateToken: string;
  regionHost: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  fetchImpl?: typeof fetch;
  nowSeconds?: () => number;
}

export interface RecombeeBatchSubRequest {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  params?: Record<string, unknown>;
}

export interface RecombeeBatchSubResponse {
  code: number;
  json: unknown;
}

export interface RecombeeSetItemEntry {
  itemId: string;
  values: Record<string, unknown>;
}

interface RecombeeBatchFailure {
  itemId: string;
  code: number;
  method: 'POST';
  path: string;
  error: string;
  responseJson: unknown;
}

export interface RecombeeBatchUpsertResult {
  succeeded: string[];
  failed: RecombeeBatchFailure[];
  quotaExceeded: boolean;
  quotaErrorMessage?: string;
}

export type { RecombeeBatchFailure };

export const ALLOWED_RECOMBEE_HOSTS = new Set<string>([
  'rapi.recombee.com',
  'rapi-eu-west.recombee.com',
  'rapi-us-west.recombee.com',
  'rapi-ca-east.recombee.com',
  'rapi-ap-se.recombee.com',
]);

export const RECOMBEE_ITEM_ID_REGEX = /^tmdb:(movie|tv):[1-9]\d*$/;
const RECOMBEE_DATABASE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const RECOMBEE_PROPERTY_NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;

export class RecombeeApiError extends Error {
  public readonly status: number;
  public readonly path: string;
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly quotaExceeded: boolean;
  public readonly responseJson?: unknown;

  constructor(params: {
    message: string;
    status: number;
    path: string;
    code?: string;
    retryable?: boolean;
    quotaExceeded?: boolean;
    responseJson?: unknown;
  }) {
    super(params.message);
    this.name = 'RecombeeApiError';
    this.status = params.status;
    this.path = params.path;
    this.code = params.code ?? 'RECOMBEE_API_ERROR';
    this.retryable = Boolean(params.retryable);
    this.quotaExceeded = Boolean(params.quotaExceeded);
    this.responseJson = params.responseJson;
  }
}

export function isQuotaExceededError(errOrStatus: unknown, messageText?: string): boolean {
  if (errOrStatus instanceof RecombeeApiError) {
    if (errOrStatus.quotaExceeded) return true;
    return isQuotaExceededText(errOrStatus.status, errOrStatus.message);
  }
  if (typeof errOrStatus === 'number') {
    return isQuotaExceededText(errOrStatus, messageText ?? '');
  }
  if (errOrStatus instanceof Error) {
    return isQuotaExceededText(0, errOrStatus.message);
  }
  return isQuotaExceededText(0, String(errOrStatus ?? ''));
}

function isQuotaExceededText(status: number, text: string): boolean {
  const lower = text.toLowerCase();
  if (status === 402) return true;
  const quotaKeywords = [
    'quota',
    'limit exceeded',
    'item limit',
    'maximum number of items',
    'max items',
    'plan limit',
    'upgrade your plan',
    'subscription limit',
    'capacity exceeded',
    'insufficient quota',
  ];
  if (quotaKeywords.some((kw) => lower.includes(kw))) {
    return status === 0 || status === 402 || status === 403 || status === 429;
  }
  return false;
}

export function validateRecombeeHost(rawHost: string): string {
  const trimmed = rawHost.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!ALLOWED_RECOMBEE_HOSTS.has(trimmed)) {
    throw new Error(
      `Invalid RECOMBEE_REGION_HOST. Must be one of: ${Array.from(ALLOWED_RECOMBEE_HOSTS).join(', ')}`,
    );
  }
  return trimmed;
}

export function validateRecombeeDatabaseId(rawDbId: string): string {
  const trimmed = rawDbId.trim();
  if (!RECOMBEE_DATABASE_ID_REGEX.test(trimmed)) {
    throw new Error('Invalid RECOMBEE_DATABASE_ID format.');
  }
  return trimmed;
}

export function assertValidCatalogItemId(itemId: string): string {
  if (!RECOMBEE_ITEM_ID_REGEX.test(itemId)) {
    throw new Error(`Invalid Recombee catalogue item ID: "${itemId}". Expected tmdb:movie:{id} or tmdb:tv:{id}.`);
  }
  return itemId;
}

/**
 * Formats a validated catalogue item ID for Recombee REST and /batch/ paths.
 * Recombee explicitly allows ":" in item IDs (^[a-zA-Z0-9_-:@.]+$), and RFC 3986
 * allows ":" unencoded in path segments, avoiding "%3A" mismatches in batch routing.
 */
export function formatCatalogItemIdForPath(itemId: string): string {
  const valid = assertValidCatalogItemId(itemId);
  return encodeURIComponent(valid).replace(/%3A/gi, ':');
}

export function assertValidPropertyName(name: string): string {
  if (!RECOMBEE_PROPERTY_NAME_REGEX.test(name)) {
    throw new Error(`Invalid Recombee property name: "${name}".`);
  }
  return name;
}

function bytesToHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < view.length; i++) {
    out += view[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Signs a Recombee REST path (including database ID and hmac_timestamp query parameter)
 * using HMAC-SHA1 and returns lowercase hex digest.
 */
export async function computeRecombeeHmacSha1(privateToken: string, uriToSign: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(privateToken),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(uriToSign));
  return bytesToHex(signature);
}

export function buildQueryString(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return '';
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return pairs.join('&');
}

const SENSITIVE_KEY_REGEX = /(authorization|private[_-]?token|api[_-]?key|access[_-]?token|secret|password|hmac[_-]?sign)/i;

function sanitizeErrorMessage(raw: string, privateToken: string, databaseId: string, maxLength = 1200): string {
  let clean = raw;
  if (privateToken) {
    clean = clean.split(privateToken).join('[REDACTED]');
  }
  if (databaseId && databaseId.length >= 6) {
    clean = clean.split(databaseId).join('[REDACTED_DB]');
  }
  clean = clean.replace(/hmac_sign=[a-fA-F0-9]+/g, 'hmac_sign=[REDACTED]');
  clean = clean.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
  return clean.slice(0, maxLength);
}

function sanitizeErrorValue(
  value: unknown,
  privateToken: string,
  databaseId: string,
  depth = 0,
): unknown {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return sanitizeErrorMessage(value, privateToken, databaseId, 1200);
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((entry) => sanitizeErrorValue(entry, privateToken, databaseId, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 30)) {
      out[k] = SENSITIVE_KEY_REGEX.test(k)
        ? '[REDACTED]'
        : sanitizeErrorValue(v, privateToken, databaseId, depth + 1);
    }
    return out;
  }
  return sanitizeErrorMessage(String(value), privateToken, databaseId, 1200);
}

function formatBatchSubError(
  subJson: unknown,
  code: number,
  privateToken: string,
  databaseId: string,
): { error: string; responseJson: unknown } {
  const sanitizedJson = sanitizeErrorValue(subJson, privateToken, databaseId);
  if (typeof sanitizedJson === 'string') {
    return {
      error: sanitizedJson.trim() ? sanitizedJson : `HTTP ${code}`,
      responseJson: sanitizedJson,
    };
  }
  if (typeof sanitizedJson === 'object' && sanitizedJson !== null) {
    const obj = sanitizedJson as Record<string, unknown>;
    const keys = Object.keys(obj);
    const serialized = sanitizeErrorMessage(JSON.stringify(obj), privateToken, databaseId, 1200);
    // Preserve full JSON whenever extra diagnostic keys exist alongside `message`/`error`.
    if (keys.length === 1 && (keys[0] === 'message' || keys[0] === 'error') && typeof obj[keys[0]] === 'string') {
      return { error: String(obj[keys[0]]), responseJson: sanitizedJson };
    }
    return { error: serialized || `HTTP ${code}`, responseJson: sanitizedJson };
  }
  return { error: `HTTP ${code}`, responseJson: sanitizedJson ?? null };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const numeric = Number(headerValue.trim());
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.min(30_000, Math.round(numeric * 1000));
  }
  const dateMs = Date.parse(headerValue);
  if (Number.isFinite(dateMs)) {
    return Math.min(30_000, Math.max(0, dateMs - Date.now()));
  }
  return null;
}

export function loadRecombeeConfigFromEnv(getEnv: (key: string) => string | undefined): RecombeeConfig {
  const databaseId = getEnv('RECOMBEE_DATABASE_ID')?.trim() ?? '';
  const privateToken = getEnv('RECOMBEE_PRIVATE_TOKEN')?.trim() ?? '';
  const regionHost = getEnv('RECOMBEE_REGION_HOST')?.trim() ?? '';

  if (!databaseId || !privateToken || !regionHost) {
    const missing: string[] = [];
    if (!databaseId) missing.push('RECOMBEE_DATABASE_ID');
    if (!privateToken) missing.push('RECOMBEE_PRIVATE_TOKEN');
    if (!regionHost) missing.push('RECOMBEE_REGION_HOST');
    throw new Error(`Missing required Recombee environment secrets: ${missing.join(', ')}`);
  }

  return {
    databaseId: validateRecombeeDatabaseId(databaseId),
    privateToken,
    regionHost: validateRecombeeHost(regionHost),
  };
}

export class RecombeeClient {
  private readonly databaseId: string;
  private readonly privateToken: string;
  private readonly regionHost: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly nowSeconds: () => number;

  constructor(config: RecombeeConfig) {
    this.databaseId = validateRecombeeDatabaseId(config.databaseId);
    if (!config.privateToken || !config.privateToken.trim()) {
      throw new Error('RECOMBEE_PRIVATE_TOKEN must be a non-empty secret.');
    }
    this.privateToken = config.privateToken.trim();
    this.regionHost = validateRecombeeHost(config.regionHost);
    this.timeoutMs = config.timeoutMs ?? 10_000;
    this.maxRetries = config.maxRetries ?? 3;
    this.retryBaseDelayMs = config.retryBaseDelayMs ?? 400;
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.nowSeconds = config.nowSeconds ?? (() => Math.floor(Date.now() / 1000));
  }

  public getRegionHost(): string {
    return this.regionHost;
  }

  /**
   * Builds a signed path + URL for testing or execution without logging credentials.
   */
  public async signRequestPath(
    methodPath: string,
    query?: Record<string, string | number | boolean | undefined | null>,
  ): Promise<{ signedPath: string; url: string }> {
    const normalizedPath = methodPath.startsWith('/') ? methodPath : `/${methodPath}`;
    const existingQs = buildQueryString(query);
    const timestamp = this.nowSeconds();
    const baseWithDb = `/${this.databaseId}${normalizedPath}`;
    const separator = existingQs ? '&' : '';
    const uriToSign = `${baseWithDb}?${existingQs}${separator}hmac_timestamp=${timestamp}`;
    const hmacSign = await computeRecombeeHmacSha1(this.privateToken, uriToSign);
    const signedPath = `${uriToSign}&hmac_sign=${hmacSign}`;
    return {
      signedPath,
      url: `https://${this.regionHost}${signedPath}`,
    };
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    options?: {
      query?: Record<string, string | number | boolean | undefined | null>;
      body?: unknown;
      allowStatuses?: number[];
    },
  ): Promise<T> {
    const allowStatuses = new Set(options?.allowStatuses ?? []);
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const { url } = await this.signRequestPath(path, options?.query);
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const headers: Record<string, string> = {
          Accept: 'application/json',
        };
        let payload: string | undefined;
        if (options?.body !== undefined && method !== 'GET' && method !== 'DELETE') {
          headers['Content-Type'] = 'application/json';
          payload = JSON.stringify(options.body);
        }

        const response = await this.fetchImpl(url, {
          method,
          headers,
          body: payload,
          signal: controller.signal,
        });

        clearTimeout(timeoutHandle);

        if (response.ok || allowStatuses.has(response.status)) {
          const text = await response.text();
          if (!text.trim()) return {} as T;
          try {
            return JSON.parse(text) as T;
          } catch {
            return text as unknown as T;
          }
        }

        const rawErrorText = await response.text().catch(() => '');
        let parsedErrorJson: unknown = undefined;
        let extractedMessage = rawErrorText;
        try {
          parsedErrorJson = JSON.parse(rawErrorText);
          if (parsedErrorJson && typeof parsedErrorJson === 'object') {
            const parsedObj = parsedErrorJson as Record<string, unknown>;
            const keys = Object.keys(parsedObj);
            if (keys.length === 1 && (keys[0] === 'message' || keys[0] === 'error') && typeof parsedObj[keys[0]] === 'string') {
              extractedMessage = String(parsedObj[keys[0]]);
            } else {
              extractedMessage = JSON.stringify(parsedObj);
            }
          }
        } catch {
          // Keep plain text message
        }

        const cleanMessage = sanitizeErrorMessage(
          extractedMessage || `HTTP ${response.status}`,
          this.privateToken,
          this.databaseId,
        );
        const sanitizedResponseJson =
          parsedErrorJson !== undefined
            ? sanitizeErrorValue(parsedErrorJson, this.privateToken, this.databaseId)
            : cleanMessage;
        const quotaExceeded = isQuotaExceededText(response.status, cleanMessage);
        const retryable = !quotaExceeded && (response.status === 429 || response.status >= 500);

        const apiError = new RecombeeApiError({
          message: `Recombee ${method} ${path} failed (${response.status}): ${cleanMessage}`,
          status: response.status,
          path,
          code: quotaExceeded ? 'RECOMBEE_QUOTA_EXCEEDED' : `HTTP_${response.status}`,
          retryable,
          quotaExceeded,
          responseJson: sanitizedResponseJson,
        });

        if (!retryable || attempt >= this.maxRetries) {
          throw apiError;
        }

        lastError = apiError;
        const retryAfterMs = parseRetryAfterMs(response.headers.get('Retry-After'));
        const jitter = Math.floor(Math.random() * 150);
        const backoffMs = retryAfterMs ?? Math.min(15_000, this.retryBaseDelayMs * 2 ** attempt + jitter);
        await sleep(backoffMs);
      } catch (err) {
        clearTimeout(timeoutHandle);

        if (err instanceof RecombeeApiError && !err.retryable) {
          throw err;
        }

        const isAbort = err instanceof Error && err.name === 'AbortError';
        const message = sanitizeErrorMessage(
          isAbort ? `Request timed out after ${this.timeoutMs}ms` : (err instanceof Error ? err.message : String(err)),
          this.privateToken,
          this.databaseId,
        );

        lastError = new RecombeeApiError({
          message: `Recombee ${method} ${path} network failure: ${message}`,
          status: 0,
          path,
          code: isAbort ? 'RECOMBEE_TIMEOUT' : 'RECOMBEE_NETWORK_ERROR',
          retryable: true,
        });

        if (attempt >= this.maxRetries) {
          throw lastError;
        }
        const jitter = Math.floor(Math.random() * 150);
        const backoffMs = Math.min(15_000, this.retryBaseDelayMs * 2 ** attempt + jitter);
        await sleep(backoffMs);
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Recombee request failed after retries.');
  }

  public async listItemProperties(): Promise<RecombeePropertyDefinition[]> {
    const res = await this.request<unknown>('GET', '/items/properties/list/');
    if (!Array.isArray(res)) return [];
    return res
      .filter(
        (entry): entry is RecombeePropertyDefinition =>
          Boolean(entry) &&
          typeof (entry as RecombeePropertyDefinition).name === 'string' &&
          typeof (entry as RecombeePropertyDefinition).type === 'string',
      )
      .map((entry) => ({ name: entry.name, type: entry.type }));
  }

  public async addItemProperty(name: string, type: RecombeePropertyType): Promise<{ created: boolean; alreadyExists: boolean }> {
    assertValidPropertyName(name);
    const encodedName = encodeURIComponent(name);
    try {
      await this.request<unknown>('PUT', `/items/properties/${encodedName}`, {
        query: { type },
      });
      return { created: true, alreadyExists: false };
    } catch (err) {
      if (err instanceof RecombeeApiError && err.status === 409) {
        return { created: false, alreadyExists: true };
      }
      throw err;
    }
  }

  public async ensureSchema(properties: RecombeePropertyDefinition[]): Promise<{
    existing: string[];
    created: string[];
    mismatched: Array<{ name: string; expected: string; actual: string }>;
  }> {
    const current = await this.listItemProperties();
    const currentMap = new Map(current.map((p) => [p.name, p.type]));
    const existing: string[] = [];
    const created: string[] = [];
    const mismatched: Array<{ name: string; expected: string; actual: string }> = [];

    for (const prop of properties) {
      const actualType = currentMap.get(prop.name);
      if (actualType) {
        existing.push(prop.name);
        if (actualType !== prop.type) {
          mismatched.push({ name: prop.name, expected: prop.type, actual: actualType });
        }
        continue;
      }
      const res = await this.addItemProperty(prop.name, prop.type);
      if (res.created) created.push(prop.name);
      else existing.push(prop.name);
    }

    return { existing, created, mismatched };
  }

  public async listItems(options?: {
    count?: number;
    offset?: number;
    filter?: string;
    returnProperties?: boolean;
    includedProperties?: string[];
  }): Promise<Array<string | Record<string, unknown>>> {
    const query: Record<string, string | number | boolean | undefined> = {
      count: options?.count,
      offset: options?.offset,
      filter: options?.filter,
      returnProperties: options?.returnProperties,
      includedProperties: options?.includedProperties?.length
        ? options.includedProperties.join(',')
        : undefined,
    };
    const res = await this.request<unknown>('GET', '/items/list/', { query });
    if (!Array.isArray(res)) {
      throw new RecombeeApiError({
        message: 'Recombee /items/list/ response was not an array.',
        status: 502,
        path: '/items/list/',
        code: 'RECOMBEE_INVALID_RESPONSE',
        retryable: false,
      });
    }
    return res as Array<string | Record<string, unknown>>;
  }

  /**
   * Counts items currently stored in Recombee by paging IDs in bounded batches.
   * Stops at `hardCap` so a huge catalogue never loops endlessly inside an Edge Function.
   */
  public async countItems(options?: { pageSize?: number; hardCap?: number }): Promise<{
    count: number;
    truncated: boolean;
  }> {
    const pageSize = Math.min(1000, Math.max(50, options?.pageSize ?? 500));
    const hardCap = Math.max(pageSize, options?.hardCap ?? 20_000);
    let offset = 0;
    let total = 0;

    while (offset < hardCap) {
      const requestCount = Math.min(pageSize, hardCap - offset);
      const page = await this.listItems({
        count: requestCount,
        offset,
        returnProperties: false,
      });
      total += page.length;
      if (page.length < requestCount) {
        return { count: total, truncated: false };
      }
      offset += page.length;
    }

    return { count: total, truncated: true };
  }

  /**
   * Lists unique item IDs currently stored in Recombee by paging IDs in bounded batches.
   * Fails closed on malformed responses, unexpected entries, duplicate IDs, or reaching `hardCap`.
   */
  public async listAllItemIds(options?: { pageSize?: number; hardCap?: number }): Promise<{
    ids: Set<string>;
    count: number;
    truncated: boolean;
  }> {
    const pageSize = Math.min(1000, Math.max(50, options?.pageSize ?? 500));
    const hardCap = Math.max(pageSize, options?.hardCap ?? 20_000);
    const ids = new Set<string>();
    let offset = 0;

    while (offset < hardCap) {
      const requestCount = Math.min(pageSize, hardCap - offset);
      const page = await this.listItems({
        count: requestCount,
        offset,
        returnProperties: false,
      });
      if (page.length > requestCount) {
        throw new RecombeeApiError({
          message: `Recombee /items/list/ returned ${page.length} entries when at most ${requestCount} were requested at offset ${offset}.`,
          status: 502,
          path: '/items/list/',
          code: 'RECOMBEE_INVALID_RESPONSE',
          retryable: false,
        });
      }
      for (let i = 0; i < page.length; i++) {
        const entry = page[i];
        let itemId: string | null = null;
        if (typeof entry === 'string') {
          if (entry.trim().length > 0) {
            itemId = entry;
          }
        } else if (
          entry !== null &&
          typeof entry === 'object' &&
          !Array.isArray(entry) &&
          typeof entry.itemId === 'string' &&
          entry.itemId.trim().length > 0
        ) {
          itemId = entry.itemId;
        }
        if (itemId === null) {
          throw new RecombeeApiError({
            message: `Recombee /items/list/ returned an unexpected entry at offset ${offset}, index ${i}; cannot reliably enumerate existing item IDs.`,
            status: 502,
            path: '/items/list/',
            code: 'RECOMBEE_INVALID_RESPONSE',
            retryable: false,
          });
        }
        if (ids.has(itemId)) {
          const safeId = sanitizeErrorMessage(itemId, this.privateToken, this.databaseId, 128);
          throw new RecombeeApiError({
            message: `Recombee /items/list/ returned duplicate item ID "${safeId}" at offset ${offset}, index ${i}; inventory snapshot may have shifted during pagination.`,
            status: 409,
            path: '/items/list/',
            code: 'RECOMBEE_PAGINATION_INCONSISTENT',
            retryable: false,
          });
        }
        ids.add(itemId);
      }
      if (page.length < requestCount) {
        return { ids, count: ids.size, truncated: false };
      }
      offset += page.length;
    }

    return { ids, count: ids.size, truncated: true };
  }

  public async getItemValues(itemId: string): Promise<Record<string, unknown> | null> {
    const encodedId = formatCatalogItemIdForPath(itemId);
    try {
      const res = await this.request<Record<string, unknown>>('GET', `/items/${encodedId}`);
      return res && typeof res === 'object' ? res : {};
    } catch (err) {
      if (err instanceof RecombeeApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  }

  public async setItemValues(
    itemId: string,
    values: Record<string, unknown>,
    cascadeCreate = true,
  ): Promise<void> {
    const encodedId = formatCatalogItemIdForPath(itemId);
    await this.request<unknown>('POST', `/items/${encodedId}`, {
      body: {
        ...values,
        '!cascadeCreate': cascadeCreate,
      },
    });
  }

  public async deleteItem(itemId: string): Promise<boolean> {
    const encodedId = formatCatalogItemIdForPath(itemId);
    try {
      await this.request<unknown>('DELETE', `/items/${encodedId}`);
      return true;
    } catch (err) {
      if (err instanceof RecombeeApiError && err.status === 404) {
        return false;
      }
      throw err;
    }
  }

  public async sendBatch(requests: RecombeeBatchSubRequest[]): Promise<RecombeeBatchSubResponse[]> {
    if (requests.length === 0) return [];
    const res = await this.request<unknown>('POST', '/batch/', {
      body: { requests },
    });
    if (!Array.isArray(res)) {
      throw new RecombeeApiError({
        message: 'Recombee batch response was not an array.',
        status: 502,
        path: '/batch/',
        retryable: false,
      });
    }
    return res.map((entry) => {
      const obj = (entry ?? {}) as { code?: unknown; json?: unknown };
      return {
        code: typeof obj.code === 'number' ? obj.code : 500,
        json: obj.json,
      };
    });
  }

  /**
   * Upserts items in bounded Recombee /batch/ chunks.
   * Stops immediately if a quota/plan limit error is returned.
   */
  public async setItemValuesBatch(
    entries: RecombeeSetItemEntry[],
    options?: { batchSize?: number; cascadeCreate?: boolean },
  ): Promise<RecombeeBatchUpsertResult> {
    const batchSize = Math.min(500, Math.max(1, options?.batchSize ?? 250));
    const cascadeCreate = options?.cascadeCreate ?? true;
    const succeeded: string[] = [];
    const failed: RecombeeBatchFailure[] = [];

    for (let i = 0; i < entries.length; i += batchSize) {
      const chunk = entries.slice(i, i + batchSize);
      const batchRequests: RecombeeBatchSubRequest[] = chunk.map((entry) => {
        const encodedId = formatCatalogItemIdForPath(entry.itemId);
        return {
          method: 'POST',
          path: `/items/${encodedId}`,
          params: {
            ...entry.values,
            '!cascadeCreate': cascadeCreate,
          },
        };
      });

      let responses: RecombeeBatchSubResponse[];
      try {
        responses = await this.sendBatch(batchRequests);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          return {
            succeeded,
            failed,
            quotaExceeded: true,
            quotaErrorMessage: err instanceof Error ? err.message : String(err),
          };
        }
        throw err;
      }

      for (let j = 0; j < chunk.length; j++) {
        const itemId = chunk[j].itemId;
        const reqMeta = batchRequests[j];
        const sub = responses[j];
        if (!sub) {
          failed.push({
            itemId,
            code: 502,
            method: 'POST',
            path: reqMeta.path,
            error: 'Missing batch sub-response',
            responseJson: null,
          });
          continue;
        }
        if (sub.code >= 200 && sub.code < 300) {
          succeeded.push(itemId);
        } else {
          const { error: msg, responseJson } = formatBatchSubError(
            sub.json,
            sub.code,
            this.privateToken,
            this.databaseId,
          );
          failed.push({
            itemId,
            code: sub.code,
            method: 'POST',
            path: reqMeta.path,
            error: msg,
            responseJson,
          });
          if (isQuotaExceededText(sub.code, msg)) {
            return {
              succeeded,
              failed,
              quotaExceeded: true,
              quotaErrorMessage: `Recombee quota limit reached while importing ${itemId}: ${msg}`,
            };
          }
        }
      }
    }

    return {
      succeeded,
      failed,
      quotaExceeded: false,
    };
  }

  /**
   * Checks Recombee connectivity, schema readiness, and current item count.
   * Note: Recombee REST API does not expose a universal max-plan-item-limit endpoint;
   * callers should enforce `configuredMaxItems` and inspect dashboard quota before seeding.
   */
  public async ping(options?: { countHardCap?: number }): Promise<{
    reachable: boolean;
    regionHost: string;
    propertyCount: number;
    properties: RecombeePropertyDefinition[];
    itemCount: number;
    itemCountTruncated: boolean;
  }> {
    const properties = await this.listItemProperties();
    const { count, truncated } = await this.countItems({ hardCap: options?.countHardCap ?? 10_000 });
    return {
      reachable: true,
      regionHost: this.regionHost,
      propertyCount: properties.length,
      properties,
      itemCount: count,
      itemCountTruncated: truncated,
    };
  }
}
