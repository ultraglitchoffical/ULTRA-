// ULTRA+ Fero AI Discovery & Cinema Intelligence Engine
// Preserves OpenAI as primary conversational intelligence (with transient rate-limit cooldown
// and secondary fallback), live TMDB verification across movies/TV/anime, multi-turn memory,
// real SSE streaming, and strict profile age-policy enforcement.

import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import {
  FilterOptions,
  TasteProfile,
  FeroMode,
  FeroRecommendation,
  FeroUserContext,
  ContentItem,
  ProfileAgePolicy
} from '../../src/types/index';
import { tmdbService } from './tmdbService';
import { canProfileAccessContent } from '../../src/services/classification/classificationEngine';

export interface FeroWatchPlanItem {
  order: number;
  content: ContentItem;
  phaseTitle: string;
  rationale: string;
}

export interface FeroResponseResult {
  thought: string;
  answerText: string;
  intent?: {
    referenceTitle?: string;
    tone?: string;
    genres?: string[];
    popularityPreference?: string;
    era?: string;
    novelty?: string;
  };
  recommendations: FeroRecommendation[];
  watchPlan?: FeroWatchPlanItem[];
  filterOptions?: FilterOptions;
  suggestedPrompts: string[];
}

export type FeroStreamEvent =
  | { type: 'status'; phase: 'thinking' | 'verifying'; message: string }
  | { type: 'delta'; text: string }
  | { type: 'complete'; result: FeroResponseResult }
  | { type: 'error'; message: string };

interface StructuredParams {
  prompt: string;
  mode?: FeroMode;
  tasteProfile?: TasteProfile;
  userContext?: FeroUserContext;
  conversationHistory?: { role: 'user' | 'assistant'; content: string }[];
}

const moreLikeThisCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

let geminiClient: GoogleGenAI | null = null;
let openaiClient: OpenAI | null = null;
let openAiPermanentError = false;
let openAiCooldownUntil = 0;

const FERO_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen'
];

function classifyOpenAiError(err: any): 'permanent' | 'transient' | 'other' {
  const msg = String(err?.message || '').toLowerCase();
  const status = Number(err?.status ?? err?.code ?? 0);
  if (
    status === 401 ||
    status === 403 ||
    msg.includes('invalid_api_key') ||
    msg.includes('insufficient_quota') ||
    msg.includes('credits remaining') ||
    msg.includes('billing')
  ) {
    return 'permanent';
  }
  if (status === 429 || status === 502 || status === 503 || msg.includes('429') || msg.includes('rate limit')) {
    return 'transient';
  }
  return 'other';
}

function resolveFeroAgePolicy(userContext?: FeroUserContext): ProfileAgePolicy {
  const isKids = Boolean(userContext?.isKids);
  const maxAgeBand = userContext?.maxAgeBand || (isKids ? '7+' : '18+');
  const profileType = userContext?.profileType || (isKids ? 'child' : maxAgeBand === '13+' || maxAgeBand === '16+' ? 'teen' : 'adult');
  return {
    profileId: 'fero_active',
    isGuest: false,
    profileType,
    isKids,
    kidsModeLocked: isKids,
    maxAgeBand,
    ratingRegion: userContext?.ratingRegion || 'US',
    unknownRatingPolicy:
      userContext?.unknownRatingPolicy || (isKids || profileType === 'child' ? 'block' : 'conservative_13_plus'),
    blockedTmdbIds: Array.isArray(userContext?.blockedTmdbIds) ? userContext!.blockedTmdbIds! : [],
    hasPin: false
  };
}

function isFeroPolicyRestricted(policy: ProfileAgePolicy): boolean {
  return (
    policy.isKids ||
    policy.profileType !== 'adult' ||
    policy.maxAgeBand !== '18+' ||
    policy.blockedTmdbIds.length > 0 ||
    policy.unknownRatingPolicy === 'block'
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label = 'Operation'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getAIClient(): { openai: OpenAI | null; gemini: GoogleGenAI | null } {
  const now = Date.now();
  if (!openAiPermanentError && process.env.OPENAI_API_KEY && !openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: 22000,
      maxRetries: 1
    });
  }
  if (process.env.GEMINI_API_KEY && !geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        timeout: 20000,
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }
  const openAiReady = !openAiPermanentError && now >= openAiCooldownUntil ? openaiClient : null;
  return { openai: openAiReady, gemini: geminiClient };
}

/**
 * Incrementally extract a decoded string property from partial JSON streamed by the model.
 */
function extractJsonStringValueSoFar(jsonText: string, fieldName: string): string {
  const regex = new RegExp(`"${fieldName}"\\s*:\\s*"`);
  const match = regex.exec(jsonText);
  if (!match) return '';

  let i = match.index + match[0].length;
  let result = '';

  while (i < jsonText.length) {
    const ch = jsonText[i];
    if (ch === '"') {
      break;
    }
    if (ch === '\\') {
      if (i + 1 >= jsonText.length) break;
      const esc = jsonText[i + 1];
      if (esc === 'n') {
        result += '\n';
        i += 2;
      } else if (esc === 'r') {
        result += '\r';
        i += 2;
      } else if (esc === 't') {
        result += '\t';
        i += 2;
      } else if (esc === '"' || esc === '\\' || esc === '/') {
        result += esc;
        i += 2;
      } else if (esc === 'u') {
        if (i + 5 >= jsonText.length) break;
        const hex = jsonText.slice(i + 2, i + 6);
        const code = parseInt(hex, 16);
        if (!isNaN(code)) {
          result += String.fromCharCode(code);
        }
        i += 6;
      } else {
        result += esc;
        i += 2;
      }
    } else {
      result += ch;
      i += 1;
    }
  }

  return result;
}

function sanitizeJsonResponse<T = any>(rawText: string): T | null {
  if (!rawText) return null;
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Execute AI prompt with OpenAI PRIMARY (preserving configured OPENAI_API_KEY & FERO_MODEL)
 * and guarded Gemini secondary fallback only when OpenAI is unconfigured or unavailable.
 */
async function generateAIJsonWithFallback<T = any>(
  prompt: string,
  options: {
    systemRole?: string;
    conversationHistory?: { role: 'user' | 'assistant'; content: string }[];
    temperature?: number;
    logPrefix?: string;
    signal?: AbortSignal;
    onAnswerDelta?: (delta: string) => void;
  } = {}
): Promise<T | null> {
  const { openai, gemini } = getAIClient();
  const {
    systemRole = 'You are FERO, the conversational cinema, series, and anime specialist of ULTRA+.',
    conversationHistory = [],
    temperature = 0.55,
    logPrefix = '[Fero AI]',
    signal,
    onAnswerDelta
  } = options;

  const trimmedHistory = conversationHistory
    .filter((m) => m && m.content && m.content.trim())
    .slice(-14)
    .map((m) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: m.content.slice(0, 1800)
    }));

  // 1. PRIMARY: OpenAI (gpt-4o-mini or FERO_MODEL)
  if (openai && !signal?.aborted) {
    try {
      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemRole },
        ...trimmedHistory,
        { role: 'user', content: prompt }
      ];

      if (onAnswerDelta) {
        const stream = await openai.chat.completions.create(
          {
            model: process.env.FERO_MODEL || 'gpt-4o-mini',
            messages,
            response_format: { type: 'json_object' },
            temperature,
            stream: true
          },
          { signal }
        );

        let fullRaw = '';
        let emittedLen = 0;

        for await (const chunk of stream) {
          if (signal?.aborted) return null;
          const token = chunk.choices?.[0]?.delta?.content || '';
          if (!token) continue;
          fullRaw += token;

          const currentAnswer = extractJsonStringValueSoFar(fullRaw, 'answerText');
          if (currentAnswer.length > emittedLen) {
            onAnswerDelta(currentAnswer.slice(emittedLen));
            emittedLen = currentAnswer.length;
          }
        }

        const parsed = sanitizeJsonResponse<T>(fullRaw);
        if (parsed) {
          const finalAnswerText = (parsed as any)?.answerText;
          if (typeof finalAnswerText === 'string' && finalAnswerText.length > emittedLen) {
            onAnswerDelta(finalAnswerText.slice(emittedLen));
          }
          return parsed;
        }
      } else {
        const completion = await openai.chat.completions.create(
          {
            model: process.env.FERO_MODEL || 'gpt-4o-mini',
            messages,
            response_format: { type: 'json_object' },
            temperature
          },
          { signal }
        );
        const content = completion.choices[0]?.message?.content;
        if (content) {
          const parsed = sanitizeJsonResponse<T>(content);
          if (parsed) return parsed;
        }
      }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        throw err;
      }
      const kind = classifyOpenAiError(err);
      if (kind === 'permanent') {
        openAiPermanentError = true;
      } else if (kind === 'transient') {
        openAiCooldownUntil = Date.now() + 60000;
      }
      console.info(`${logPrefix} OpenAI unavailable (${kind}); trying secondary fallback:`, err?.message || 'error');
    }
  }

  // 2. SECONDARY FALLBACK: Gemini (@google/genai) if OpenAI is missing or errored
  if (gemini && !signal?.aborted) {
    const historyTranscript =
      trimmedHistory.length > 0
        ? `CONVERSATION HISTORY:\n${trimmedHistory.map((m) => `${m.role === 'user' ? 'User' : 'Fero'}: ${m.content}`).join('\n')}\n\n`
        : '';
    const geminiContents = `${historyTranscript}${prompt}`;

    for (const model of FERO_GEMINI_MODELS) {
      if (signal?.aborted) return null;
      try {
        if (onAnswerDelta) {
          const stream = await withTimeout(
            gemini.models.generateContentStream({
              model,
              contents: geminiContents,
              config: {
                systemInstruction: systemRole,
                responseMimeType: 'application/json'
              }
            }),
            15000,
            `Gemini stream (${model})`
          );

          let fullRaw = '';
          let emittedLen = 0;

          for await (const chunk of stream) {
            if (signal?.aborted) return null;
            const piece = chunk?.text || '';
            if (!piece) continue;
            fullRaw += piece;

            const currentAnswer = extractJsonStringValueSoFar(fullRaw, 'answerText');
            if (currentAnswer.length > emittedLen) {
              onAnswerDelta(currentAnswer.slice(emittedLen));
              emittedLen = currentAnswer.length;
            }
          }

          const parsed = sanitizeJsonResponse<T>(fullRaw);
          if (parsed) {
            const finalAnswerText = (parsed as any)?.answerText;
            if (typeof finalAnswerText === 'string' && finalAnswerText.length > emittedLen) {
              onAnswerDelta(finalAnswerText.slice(emittedLen));
            }
            return parsed;
          }
        } else {
          const response = await withTimeout(
            gemini.models.generateContent({
              model,
              contents: geminiContents,
              config: {
                systemInstruction: systemRole,
                responseMimeType: 'application/json'
              }
            }),
            15000,
            `Gemini request (${model})`
          );

          if (response && response.text) {
            const parsed = sanitizeJsonResponse<T>(response.text);
            if (parsed) {
              return parsed;
            }
          }
        }
      } catch (err: any) {
        if (signal?.aborted || err?.name === 'AbortError') {
          throw err;
        }
        console.info(`${logPrefix} Gemini fallback ${model} unavailable:`, err?.message || 'error');
      }
    }
  }

  return null;
}

/**
 * Compute whether the profile actually has meaningful user signals.
 */
function hasProfileSignals(tasteProfile?: TasteProfile, userContext?: FeroUserContext): boolean {
  const signalCount = tasteProfile?.totalSignalsCount || 0;
  const hasHistory = Boolean(userContext?.watchHistoryTitles && userContext.watchHistoryTitles.length > 0);
  const hasMyList = Boolean(userContext?.myListTitles && userContext.myListTitles.length > 0);
  const hasRatings = Boolean(userContext?.ratingsSummary && userContext.ratingsSummary.length > 0);
  const hasContinue = Boolean(userContext?.continueWatchingTitles && userContext.continueWatchingTitles.length > 0);
  const hasOnboarding = Boolean(
    (userContext?.onboardingGenres && userContext.onboardingGenres.length > 0) ||
    (tasteProfile?.onboardingPreferences?.genreIds && tasteProfile.onboardingPreferences.genreIds.length > 0)
  );
  return signalCount > 0 || hasHistory || hasMyList || hasRatings || hasContinue || hasOnboarding;
}

function isAnimePromptOrMode(prompt: string, mode?: FeroMode): boolean {
  if (!prompt && !mode) return false;
  const lower = (prompt || '').toLowerCase();
  return (
    /\b(anime|shonen|shounen|seinen|shojo|shoujo|isekai|mecha|ova|ona|studio ghibli|ghibli|makoto shinkai|miyazaki|mappa|ufotable|kyoto animation|kyoani|madhouse|crunchyroll|myanimelist|jikan|tenrai|subbed anime|dubbed anime)\b/i.test(
      lower
    )
  );
}

/**
 * Format grounded Taste & Session Context without inventing history.
 */
function formatTasteProfileContext(tasteProfile?: TasteProfile, userContext?: FeroUserContext): string {
  const hasData = hasProfileSignals(tasteProfile, userContext);
  const profileLabel = userContext?.profileName ? ` (${userContext.profileName})` : '';
  const policy = resolveFeroAgePolicy(userContext);
  const kidsDirective = isFeroPolicyRestricted(policy)
    ? `\nACTIVE AGE POLICY GUARDRAIL: This profile is ${policy.isKids ? 'in Kids Mode' : `${policy.profileType} (${policy.ratingRegion})`} with a strict maximum ULTRA+ age band of "${policy.maxAgeBand}"${policy.isKids ? ' (family/children friendly only)' : ''}. Recommend ONLY titles whose official classification is at or below ${policy.maxAgeBand}. If the user asks for something more mature than ${policy.maxAgeBand}, respond calmly and helpfully offering suitable alternatives within ${policy.maxAgeBand} instead.`
    : '';
  const focusedTitle = userContext?.contextContent
    ? `\nACTIVE SEED TITLE FOCUS: "${userContext.contextContent.title}" (${userContext.contextContent.type.toUpperCase()}${userContext.contextContent.year ? `, ${userContext.contextContent.year}` : ''}) — Genres: ${(userContext.contextContent.genres || []).join(', ') || 'General'}. Overview: ${userContext.contextContent.overview || 'N/A'}`
    : '';

  if (!hasData) {
    return `USER PROFILE${profileLabel}:
- PROFILE DATA STATE: Fresh / empty profile with 0 logged watch history, 0 ratings, and 0 saved watchlist signals.
- STRICT HONESTY RULE: Do NOT claim you are synchronized with their past watch logs or pretend to know their viewing habits. If asked what you know about them, tell them honestly that this profile has no recorded watch history or ratings yet, and invite them to tell you what they enjoy or rate titles to build their taste profile.${kidsDirective}${focusedTitle}`;
  }

  const favoriteGenres = tasteProfile?.favoriteGenres?.slice(0, 6).map((g) => `${g.genreName} (score ${Math.round(g.score)})`).join(', ') || 'Not yet established';
  const dislikedGenres = tasteProfile?.dislikedGenres?.map((g) => g.genreName).join(', ') || 'None';
  const highRated =
    userContext?.ratingsSummary && userContext.ratingsSummary.length > 0
      ? userContext.ratingsSummary.slice(0, 12).map((r) => `"${r.title}" (${r.rating}/10)`).join(', ')
      : tasteProfile?.ratedTitles?.filter((r) => r.rating >= 7).slice(0, 10).map((r) => `"${r.title}" (${r.rating}/10)`).join(', ') || 'None yet';
  const watchHistoryList = userContext?.watchHistoryTitles?.slice(0, 15).join(', ') || 'None logged';
  const myListStr = userContext?.myListTitles?.slice(0, 15).join(', ') || 'Empty';
  const continueStr = userContext?.continueWatchingTitles?.slice(0, 8).join(', ') || 'None';
  const notInterestedIds = tasteProfile?.notInterestedTitles?.slice(0, 20).join(', ') || 'None';
  const dislikedTitlesStr = userContext?.dislikedTitles?.slice(0, 12).join(', ') || 'None';
  const abandonedTitlesStr = userContext?.abandonedTitles?.slice(0, 8).join(', ') || 'None';
  const clustersStr =
    userContext?.interestClusterLabels?.slice(0, 5).join('; ') ||
    tasteProfile?.interestClusters?.slice(0, 4).map((c) => c.label).join('; ') ||
    '';
  const animeAffinity = userContext?.animeAffinityPercent ?? tasteProfile?.formatBreakdown?.animeAffinityScore ?? 0;
  const formatMixStr = tasteProfile?.formatBreakdown
    ? `${Math.round(tasteProfile.formatBreakdown.movieShare * 100)}% Movies, ${Math.round(tasteProfile.formatBreakdown.tvShare * 100)}% Series${animeAffinity > 0 ? `, ${animeAffinity}% Anime affinity` : ''}`
    : animeAffinity > 0
    ? `Anime affinity ${animeAffinity}%`
    : 'Balanced across formats';
  const languagesStr =
    userContext?.preferredLanguageNames?.join(', ') ||
    tasteProfile?.weightedLanguages?.slice(0, 4).map((l) => l.label).join(', ') ||
    'English';
  const onboardingStr = userContext?.onboardingGenres?.length ? userContext.onboardingGenres.join(', ') : '';
  const topDirectors = tasteProfile?.favoriteDirectors?.slice(0, 4).map((d) => d.name).join(', ') || '';
  const topActors = tasteProfile?.favoriteActors?.slice(0, 4).map((a) => a.name).join(', ') || '';

  return `USER TASTE PROFILE${profileLabel} (${tasteProfile?.totalSignalsCount || 0} recorded signals):
- Top Genres: ${favoriteGenres}
- Active Interest Clusters: ${clustersStr || 'Organizing from current watch activity'}
- Unified Format Mix (Movies / TV / Anime): ${formatMixStr}
- Preferred Languages: ${languagesStr}${onboardingStr ? `\n- Onboarding Seed Genres: ${onboardingStr}` : ''}
- Preferred Directors & Actors: ${[topDirectors, topActors].filter(Boolean).join('; ') || 'Varied'}
- Avoided Genres: ${dislikedGenres}
- Disliked / Dismissed Titles (DO NOT RECOMMEND): ${dislikedTitlesStr}
- Early Abandoned Titles (<20% progress): ${abandonedTitlesStr}
- Watch History: ${watchHistoryList}
- Continue Watching: ${continueStr}
- My List / Watchlist: ${myListStr}
- Ratings: ${highRated}
- Dismissed TMDB IDs (DO NOT RECOMMEND): ${notInterestedIds}
- Summary: "${tasteProfile?.tasteSummaryText || 'Building taste signals.'}"${kidsDirective}${focusedTitle}`;
}

function normalizeTitle(t: string): string {
  return (t || '')
    .toLowerCase()
    .replace(/['’`:.,!?-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isCandidateAnimeItem(item: ContentItem): boolean {
  const hasAnim = Boolean(
    item.genreIds?.includes(16) ||
    item.genres?.some((g) => g.id === 16 || g.name.toLowerCase() === 'animation')
  );
  const isJa = item.originalLanguage === 'ja' || item.originCountry?.includes('JP');
  return (hasAnim && isJa) || item.sourceProvider === 'jikan' || Boolean(item.malId);
}

/**
 * Strictly verify AI candidates against live TMDB search & details (movies, TV, and anime)
 * so no hallucinated or wrong-type/year titles leak through.
 */
async function verifyCandidatesAgainstTMDB(
  candidates: any[],
  tasteProfile?: TasteProfile,
  userContext?: FeroUserContext,
  signal?: AbortSignal
): Promise<FeroRecommendation[]> {
  const verifiedRecs: FeroRecommendation[] = [];
  const dismissedSet = new Set<number>(tasteProfile?.notInterestedTitles || []);
  const isKids = Boolean(userContext?.isKids);

  const limitedCandidates = candidates.slice(0, 15);

  const batchSize = 5;
  for (let i = 0; i < limitedCandidates.length; i += batchSize) {
    if (signal?.aborted) break;
    const batch = limitedCandidates.slice(i, i + batchSize);

    const matchedBatch = await Promise.all(
      batch.map(async (cand) => {
        if (!cand?.title || typeof cand.title !== 'string') return null;
        try {
          const queries = [cand.title.trim()];
          if (typeof cand.alternateTitle === 'string' && cand.alternateTitle.trim() && cand.alternateTitle.trim() !== queries[0]) {
            queries.push(cand.alternateTitle.trim());
          }

          let items: ContentItem[] = [];
          for (const q of queries) {
            const searchRes = await withTimeout(
              tmdbService.searchMulti(q, 1),
              2600,
              'TMDB searchMulti'
            ).catch(() => ({ items: [] as ContentItem[] }));
            if (searchRes.items?.length) {
              items = [...items, ...searchRes.items];
            }
          }
          if (items.length === 0) return null;

          const normCandTitles = queries.map(normalizeTitle).filter(Boolean);
          const candType = typeof cand.type === 'string' ? cand.type.trim().toLowerCase() : undefined;
          const candYear = typeof cand.year === 'number' ? cand.year : parseInt(String(cand.year || ''), 10);
          const wantsAnime = Boolean(cand.isAnime);

          let bestItem: ContentItem | null = null;
          let bestScore = -Infinity;

          for (const candidate of items) {
            if (isKids && candidate.adult) continue;

            const normCandidateTitle = normalizeTitle(candidate.title);
            const normOrigTitle = candidate.originalTitle ? normalizeTitle(candidate.originalTitle) : '';
            let score = 0;

            const exactMatch = normCandTitles.some(
              (nt) => normCandidateTitle === nt || (normOrigTitle && normOrigTitle === nt)
            );
            const substrMatch = normCandTitles.some(
              (nt) =>
                normCandidateTitle.includes(nt) ||
                nt.includes(normCandidateTitle) ||
                (normOrigTitle && (normOrigTitle.includes(nt) || nt.includes(normOrigTitle)))
            );

            if (exactMatch) {
              score += 62;
            } else if (substrMatch) {
              score += 28;
            } else {
              const primaryWords = normCandTitles[0]?.split(' ').filter((w) => w.length > 2) || [];
              const overlap = primaryWords.filter(
                (w) => normCandidateTitle.includes(w) || (normOrigTitle && normOrigTitle.includes(w))
              ).length;
              if (primaryWords.length > 0 && overlap / primaryWords.length < 0.5) {
                continue;
              }
              score += 6;
            }

            if (candType && candidate.type === candType) {
              score += 25;
            }

            if (wantsAnime) {
              if (isCandidateAnimeItem(candidate)) score += 26;
              else if (candidate.originalLanguage === 'ja' || candidate.genreIds?.includes(16)) score += 12;
            }

            if (!isNaN(candYear) && candidate.year) {
              const yearDiff = Math.abs(candidate.year - candYear);
              if (yearDiff === 0) score += 30;
              else if (yearDiff <= 1) score += 20;
              else if (yearDiff <= 2) score += 10;
              else if (yearDiff > 5) score -= 25;
            }

            if (score > bestScore) {
              bestScore = score;
              bestItem = candidate;
            }
          }

          if (!bestItem || bestScore < 20) return null;
          if (dismissedSet.has(bestItem.tmdbId || bestItem.id)) return null;

          const policy = resolveFeroAgePolicy(userContext);
          const restricted = isFeroPolicyRestricted(policy);
          try {
            const [details, classification] = await Promise.all([
              Promise.race([
                bestItem.type === 'tv'
                  ? tmdbService.getTVDetails(bestItem.id, policy.ratingRegion)
                  : tmdbService.getMovieDetails(bestItem.id, policy.ratingRegion),
                new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800))
              ]),
              tmdbService.getClassification(bestItem.type, bestItem.id, policy.ratingRegion)
            ]);

            if (restricted) {
              const decision = canProfileAccessContent(policy, classification);
              if (!decision.allowed) {
                return null;
              }
            }

            if (details) {
              bestItem = {
                ...bestItem,
                ...details,
                classification: details.classification || classification,
                certification: classification.officialCode || details.certification,
                id: bestItem.id,
                tmdbId: bestItem.tmdbId || bestItem.id
              };
            } else {
              bestItem = {
                ...bestItem,
                classification,
                certification: classification.officialCode || bestItem.certification
              };
            }
          } catch {
            if (restricted) {
              return null;
            }
          }

          const animeFlag = wantsAnime || isCandidateAnimeItem(bestItem);
          if (animeFlag && !bestItem.animeFormat) {
            bestItem = {
              ...bestItem,
              animeFormat: bestItem.type === 'movie' ? 'Anime Movie' : 'Anime Series',
              keywords: Array.from(new Set([...(bestItem.keywords || []), 'anime']))
            };
          }

          return {
            item: bestItem,
            matchReason:
              typeof cand.matchReason === 'string' && cand.matchReason.trim()
                ? cand.matchReason.trim()
                : `Matches your request with strong ${bestItem.genres?.map((g) => g.name).slice(0, 2).join(' & ') || 'storytelling'} alignment.`,
            confidence:
              typeof cand.confidence === 'number' && cand.confidence >= 0.5 && cand.confidence <= 0.99
                ? cand.confidence
                : 0.88,
            highlightTag: cand.discoveryType || (animeFlag ? 'Anime Pick' : 'Strong Match'),
            matchedSignals: Array.isArray(cand.matchedSignals)
              ? cand.matchedSignals.slice(0, 3)
              : [animeFlag ? 'Anime' : bestItem.genres?.[0]?.name || 'Verified TMDB']
          } as FeroRecommendation;
        } catch {
          return null;
        }
      })
    );

    for (const rec of matchedBatch) {
      if (rec && !verifiedRecs.some((existing) => existing.item.id === rec.item.id && existing.item.type === rec.item.type)) {
        verifiedRecs.push(rec);
      }
    }
  }

  return verifiedRecs;
}

function buildPromptsPayload(params: StructuredParams) {
  const { prompt, mode, tasteProfile, userContext, conversationHistory } = params;
  const tasteContext = formatTasteProfileContext(tasteProfile, userContext);

  const priorTitles = new Set<string>();
  for (const m of conversationHistory || []) {
    if (m.role === 'assistant' && m.content) {
      const recMarker = m.content.match(/\[Recommended titles:([^\]]+)\]/i);
      if (recMarker?.[1]) {
        recMarker[1].split(',').forEach((t) => {
          const clean = t.trim();
          if (clean) priorTitles.add(clean);
        });
      }
    }
  }

  const dedupeNote = priorTitles.size > 0
    ? `\nTITLES ALREADY DISCUSSED/RECOMMENDED IN THIS CHAT (do not repeat unless the user explicitly asks about them): ${Array.from(priorTitles).slice(0, 25).join(', ')}`
    : '';

  const systemRole = `You are FERO, the conversational AI entertainment specialist of ULTRA+ covering Movies, TV Series, and Anime.
CRITICAL RULES:
1. Ground every recommendation in REAL existing movies, TV series, or anime. NEVER invent titles, fake release years, fake runtimes, fake streaming availability, or fake user viewing history.
2. Put "answerText" as the FIRST field in your JSON response so the user receives natural, concise, insightful prose immediately. Format "answerText" cleanly using crisp paragraphs, **bold** emphasis, or bullet lists where helpful.
3. Recommend up to 15 titles when recommendations are appropriate (or the exact count requested; return 0 titles in "aiDiscoveredTitles" when the user is asking a conceptual question, follow-up explanation, or taste profile question that doesn't call for new picks).
4. Treat follow-ups cleanly: pay close attention to earlier turns (including "#1", "#2", "the second one", "darker", "shorter", "anime only", "less famous", "explain why").
5. For anime requests (or when matching anime tastes), prioritize authentic Japanese anime series/films (set "isAnime": true and include "alternateTitle" for romaji/Japanese titles when helpful).
6. Respect Kids Mode and age limits strictly if active.`;

  const userPrompt = `${tasteContext}${dedupeNote}

${mode ? `ACTIVE DISCOVERY MODE: "${mode}"` : ''}

CURRENT USER MESSAGE: "${prompt}"

Respond ONLY with a valid JSON object matching this exact schema (keep "answerText" FIRST):
{
  "answerText": "Warm, clear, insightful answer addressing the user's request cleanly using paragraphs, bold titles, or crisp bullet points where helpful.",
  "thought": "Brief internal reasoning about intent, constraints, format (movie/tv/anime), tone, era, and taste alignment.",
  "intent": {
    "referenceTitle": "seed title if any or empty string",
    "tone": "e.g. atmospheric, slow-burn, playful",
    "genres": ["genre1", "genre2"],
    "popularityPreference": "e.g. hidden gem, acclaimed, mainstream",
    "era": "e.g. 1990s or all"
  },
  "suggestedPrompts": ["3 crisp, genuinely relevant follow-up prompts the user can click next"],
  "aiDiscoveredTitles": [
    {
      "title": "Exact Common English Title",
      "alternateTitle": "Optional original/Japanese romaji title for anime or foreign cinema",
      "year": 2013,
      "type": "movie" or "tv",
      "isAnime": false,
      "matchReason": "1-2 grounded sentences explaining why this title fits the prompt without inventing unseen history.",
      "confidence": 0.90,
      "discoveryType": "Strong Match" | "Hidden Gem" | "Unexpected Discovery" | "Cult Favorite" | "Deep Cut" | "Similar Taste" | "Anime Pick",
      "matchedSignals": ["Signal 1", "Signal 2"]
    }
  ],
  "watchPlan": [
    {
      "title": "Exact Real Title (only populate when user asked for a marathon/watch plan/night order)",
      "order": 1,
      "phaseTitle": "Opener: ...",
      "rationale": "Why this fits first in the lineup."
    }
  ]
}`;

  return { systemRole, userPrompt };
}

function isPureTasteSummaryRequest(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  return (
    lower.includes('know about my taste') ||
    lower.includes('what is my taste') ||
    lower.includes('my taste summary') ||
    lower.includes('tell me about my taste') ||
    lower.includes('what do you know about me')
  );
}

/**
 * Standard non-streaming Fero AI endpoint
 */
export async function askFeroAssistant(params: StructuredParams): Promise<FeroResponseResult> {
  const { prompt, mode, tasteProfile, userContext, conversationHistory } = params;
  const lower = prompt.toLowerCase();

  // If profile has zero signals and user asks what Fero knows, return honest empty state immediately
  if (isPureTasteSummaryRequest(prompt) && !hasProfileSignals(tasteProfile, userContext)) {
    return handleTasteInquiry(prompt, tasteProfile, userContext);
  }

  const isWatchPlanRequest =
    mode === 'weekend_picks' ||
    mode === 'weekend' ||
    lower.includes('plan my') ||
    lower.includes('watch plan') ||
    lower.includes('movie night') ||
    lower.includes('double feature') ||
    lower.includes('double-feature') ||
    lower.includes('binge plan') ||
    lower.includes('marathon');

  const { systemRole, userPrompt } = buildPromptsPayload(params);

  let aiResultRaw: any = null;
  try {
    aiResultRaw = await generateAIJsonWithFallback(userPrompt, {
      systemRole,
      conversationHistory,
      temperature: 0.6,
      logPrefix: '[Fero]'
    });
  } catch {
    console.info('[Fero] AI models unavailable; using live catalog fallback.');
  }

  if (aiResultRaw) {
    const candidates = Array.isArray(aiResultRaw.aiDiscoveredTitles) ? aiResultRaw.aiDiscoveredTitles : [];
    const verifiedRecs = candidates.length > 0
      ? await verifyCandidatesAgainstTMDB(candidates, tasteProfile, userContext)
      : [];

    if (verifiedRecs.length > 0 || (candidates.length === 0 && aiResultRaw.answerText)) {
      let watchPlan: FeroWatchPlanItem[] | undefined = undefined;
      if (isWatchPlanRequest && Array.isArray(aiResultRaw.watchPlan) && verifiedRecs.length > 0) {
        watchPlan = [];
        for (const wp of aiResultRaw.watchPlan) {
          const matchRec = verifiedRecs.find((r) =>
            normalizeTitle(r.item.title).includes(normalizeTitle(wp.title || ''))
          );
          if (matchRec) {
            watchPlan.push({
              order: wp.order || watchPlan.length + 1,
              content: matchRec.item,
              phaseTitle: wp.phaseTitle || `Part ${watchPlan.length + 1}`,
              rationale: wp.rationale || 'Recommended sequence order.'
            });
          }
        }
        if (watchPlan.length === 0) watchPlan = undefined;
      }

      return {
        thought: aiResultRaw.thought || 'Analyzed request with verified catalog grounding.',
        answerText: aiResultRaw.answerText || 'Here are verified selections matching your request.',
        intent: aiResultRaw.intent,
        recommendations: verifiedRecs,
        watchPlan,
        suggestedPrompts:
          Array.isArray(aiResultRaw.suggestedPrompts) && aiResultRaw.suggestedPrompts.length > 0
            ? aiResultRaw.suggestedPrompts.slice(0, 4)
            : [
                'Make the tone darker and less mainstream',
                'Suggest a shorter movie under 100 minutes',
                'Recommend a critically acclaimed anime series'
              ]
      };
    }
  }

  if (isPureTasteSummaryRequest(prompt)) {
    return handleTasteInquiry(prompt, tasteProfile, userContext);
  }

  return buildSmartFallbackResponse(prompt, mode, tasteProfile, userContext);
}

/**
 * Streaming SSE Fero endpoint
 */
export async function askFeroAssistantStream(
  params: StructuredParams,
  emit: (event: FeroStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const { prompt, mode, tasteProfile, userContext, conversationHistory } = params;
  const lower = prompt.toLowerCase();

  if (isPureTasteSummaryRequest(prompt) && !hasProfileSignals(tasteProfile, userContext)) {
    const tasteResult = handleTasteInquiry(prompt, tasteProfile, userContext);
    emit({ type: 'delta', text: tasteResult.answerText });
    emit({ type: 'complete', result: tasteResult });
    return;
  }

  const isWatchPlanRequest =
    mode === 'weekend_picks' ||
    mode === 'weekend' ||
    lower.includes('plan my') ||
    lower.includes('watch plan') ||
    lower.includes('movie night') ||
    lower.includes('double feature') ||
    lower.includes('double-feature') ||
    lower.includes('binge plan') ||
    lower.includes('marathon');

  emit({ type: 'status', phase: 'thinking', message: 'Thinking through your request and taste signals...' });

  const { systemRole, userPrompt } = buildPromptsPayload(params);
  let streamedAnyDelta = false;
  let aiResultRaw: any = null;

  try {
    aiResultRaw = await generateAIJsonWithFallback(userPrompt, {
      systemRole,
      conversationHistory,
      temperature: 0.6,
      logPrefix: '[Fero Stream]',
      signal,
      onAnswerDelta: (delta) => {
        if (!signal?.aborted && delta) {
          streamedAnyDelta = true;
          emit({ type: 'delta', text: delta });
        }
      }
    });
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError') {
      return;
    }
    console.info('[Fero Stream] Falling back cleanly:', err?.message || err);
  }

  if (signal?.aborted) return;

  if (aiResultRaw) {
    const candidates = Array.isArray(aiResultRaw.aiDiscoveredTitles) ? aiResultRaw.aiDiscoveredTitles : [];
    if (candidates.length > 0) {
      emit({ type: 'status', phase: 'verifying', message: 'Verifying titles, artwork, and age ratings...' });
    }

    const verifiedRecs = candidates.length > 0
      ? await verifyCandidatesAgainstTMDB(candidates, tasteProfile, userContext, signal)
      : [];

    if (signal?.aborted) return;

    if (verifiedRecs.length > 0 || (candidates.length === 0 && aiResultRaw.answerText)) {
      const finalAnswer = aiResultRaw.answerText || 'Here are verified selections matching your request.';
      if (!streamedAnyDelta) {
        emit({ type: 'delta', text: finalAnswer });
      }

      let watchPlan: FeroWatchPlanItem[] | undefined = undefined;
      if (isWatchPlanRequest && Array.isArray(aiResultRaw.watchPlan) && verifiedRecs.length > 0) {
        watchPlan = [];
        for (const wp of aiResultRaw.watchPlan) {
          const matchRec = verifiedRecs.find((r) =>
            normalizeTitle(r.item.title).includes(normalizeTitle(wp.title || ''))
          );
          if (matchRec) {
            watchPlan.push({
              order: wp.order || watchPlan.length + 1,
              content: matchRec.item,
              phaseTitle: wp.phaseTitle || `Part ${watchPlan.length + 1}`,
              rationale: wp.rationale || 'Recommended sequence order.'
            });
          }
        }
        if (watchPlan.length === 0) watchPlan = undefined;
      }

      emit({
        type: 'complete',
        result: {
          thought: aiResultRaw.thought || 'Analyzed request with verified catalog grounding.',
          answerText: finalAnswer,
          intent: aiResultRaw.intent,
          recommendations: verifiedRecs,
          watchPlan,
          suggestedPrompts:
            Array.isArray(aiResultRaw.suggestedPrompts) && aiResultRaw.suggestedPrompts.length > 0
              ? aiResultRaw.suggestedPrompts.slice(0, 4)
              : [
                  'Make the tone darker and less mainstream',
                  'Suggest a shorter movie under 100 minutes',
                  'Recommend a critically acclaimed anime series'
                ]
        }
      });
      return;
    }
  }

  if (isPureTasteSummaryRequest(prompt)) {
    const tasteResult = handleTasteInquiry(prompt, tasteProfile, userContext);
    if (!streamedAnyDelta) {
      emit({ type: 'delta', text: tasteResult.answerText });
    }
    emit({ type: 'complete', result: tasteResult });
    return;
  }

  emit({ type: 'status', phase: 'verifying', message: 'Searching live catalog...' });
  const fallback = await buildSmartFallbackResponse(prompt, mode, tasteProfile, userContext);
  if (signal?.aborted) return;
  if (!streamedAnyDelta) {
    emit({ type: 'delta', text: fallback.answerText });
  }
  emit({ type: 'complete', result: fallback });
}

/**
 * Smart Fallback when AI models are unavailable:
 * Executes TMDB discover/search (including dedicated Japanese Animation queries for anime prompts)
 * with Kids filtering and accurate metadata.
 */
async function buildSmartFallbackResponse(
  prompt: string,
  mode?: FeroMode,
  tasteProfile?: TasteProfile,
  userContext?: FeroUserContext
): Promise<FeroResponseResult> {
  const verifiedRecs: FeroRecommendation[] = [];
  const lower = prompt.toLowerCase();
  const isKids = Boolean(userContext?.isKids);
  const animeQuery = isAnimePromptOrMode(prompt, mode);

  try {
    const isObscureRequest =
      lower.includes('obscure') ||
      lower.includes('less famous') ||
      lower.includes('underrated') ||
      lower.includes('hidden gem') ||
      mode === 'hidden_gems';

    const minRating = isObscureRequest ? 7.4 : 7.0;
    const sortBy = isObscureRequest ? 'vote_average.desc' : 'popularity.desc';

    const [searchRes, discoveredMovies, discoveredTV] = await Promise.all([
      prompt && prompt.trim().length > 2
        ? withTimeout(tmdbService.searchMulti(prompt, 1), 3500, 'TMDB fallback search').catch(() => ({ items: [] }))
        : Promise.resolve({ items: [] }),
      withTimeout(
        tmdbService.discover(
          {
            mediaType: 'movie',
            minRating,
            sortBy,
            genreId: animeQuery ? 16 : isKids ? 10751 : tasteProfile?.favoriteGenres?.[0]?.genreId,
            language: animeQuery ? 'ja' : undefined
          },
          1
        ),
        3500,
        'TMDB fallback movie discover'
      ).catch(() => ({ items: [] })),
      withTimeout(
        tmdbService.discover(
          {
            mediaType: 'tv',
            minRating,
            sortBy,
            genreId: animeQuery ? 16 : isKids ? 10751 : undefined,
            language: animeQuery ? 'ja' : undefined
          },
          1
        ),
        3500,
        'TMDB fallback tv discover'
      ).catch(() => ({ items: [] }))
    ]);

    const policy = resolveFeroAgePolicy(userContext);
    const restricted = isFeroPolicyRestricted(policy);
    const rawPool: Array<{ item: ContentItem; matchReason: string; highlightTag: string; confidence: number }> = [];

    for (const item of (searchRes.items || []).slice(0, 6)) {
      if (isKids && item.adult) continue;
      rawPool.push({
        item,
        matchReason: `Matches your search terms for "${prompt}".`,
        confidence: 0.86,
        highlightTag: animeQuery && isCandidateAnimeItem(item) ? 'Anime Match' : 'Search Match'
      });
    }

    const combined = [...(discoveredTV.items || []), ...(discoveredMovies.items || [])];
    for (const item of combined) {
      if (rawPool.length >= 24) break;
      if (isKids && item.adult) continue;
      if (tasteProfile?.notInterestedTitles?.includes(item.tmdbId || item.id)) continue;
      if (!rawPool.some((r) => r.item.id === item.id && r.item.type === item.type)) {
        const isAnime = isCandidateAnimeItem(item);
        rawPool.push({
          item: isAnime ? { ...item, animeFormat: item.type === 'movie' ? 'Anime Movie' : 'Anime Series' } : item,
          matchReason: isAnime
            ? `Acclaimed anime ${item.type === 'movie' ? 'film' : 'series'}${item.rating > 0 ? ` (${item.rating.toFixed(1)}/10)` : ''} matching your request.`
            : isObscureRequest
            ? `Critically strong ${item.rating > 0 ? `(${item.rating.toFixed(1)}/10)` : ''} selection outside mainstream blockbusters.`
            : tasteProfile?.favoriteGenres?.[0]?.genreName
            ? `Aligned with your interest in ${tasteProfile.favoriteGenres[0].genreName}.`
            : `Highly rated ${item.type === 'tv' ? 'series' : 'film'} from catalog discovery.`,
          confidence: 0.82,
          highlightTag: isAnime ? 'Anime Pick' : isObscureRequest ? 'Hidden Gem' : 'Curated Pick'
        });
      }
    }

    const classifications = restricted && rawPool.length > 0
      ? await tmdbService.batchGetClassifications(
          rawPool.map((p) => ({ id: p.item.tmdbId || p.item.id, type: p.item.type })),
          policy.ratingRegion
        )
      : [];

    const classMap = new Map<string, any>();
    for (const cls of classifications) {
      if (cls?.tmdbId) classMap.set(`${cls.mediaType}:${cls.tmdbId}`, cls);
    }

    for (const entry of rawPool) {
      if (verifiedRecs.length >= 12) break;
      const key = `${entry.item.type}:${entry.item.tmdbId || entry.item.id}`;
      const cls = classMap.get(key);
      if (restricted) {
        if (!cls) continue;
        const decision = canProfileAccessContent(policy, cls);
        if (!decision.allowed) continue;
      }
      verifiedRecs.push({
        item: cls
          ? { ...entry.item, classification: cls, certification: cls.officialCode || entry.item.certification }
          : entry.item,
        matchReason: entry.matchReason,
        confidence: entry.confidence,
        highlightTag: entry.highlightTag,
        matchedSignals: [entry.item.animeFormat || entry.item.genres?.[0]?.name || 'Verified Catalog', entry.item.rating > 0 ? `${entry.item.rating.toFixed(1)}/10` : 'Catalog']
      });
    }
  } catch (err) {
    console.error('Fallback Discovery Error:', err);
  }

  return {
    thought: `Searched live catalog for "${prompt}".`,
    answerText:
      verifiedRecs.length > 0
        ? `Here are verified ${animeQuery ? 'anime ' : ''}selections from the catalog matching "${prompt}".`
        : `No matching titles are available within this profile's active age rating settings (${userContext?.maxAgeBand || 'All'}).`,
    recommendations: verifiedRecs.slice(0, 12),
    suggestedPrompts: animeQuery
      ? [
          'Recommend dark psychological anime series',
          'Best standalone anime movies under 2 hours',
          'Acclaimed fantasy anime like Frieren'
        ]
      : [
          'Show me critically acclaimed hidden gems',
          'Find a fast-paced film under 95 minutes',
          'Recommend critically acclaimed anime series'
        ]
  };
}

/**
 * Honest Taste Profile Inquiry handler — distinguishes empty profiles from active profiles cleanly.
 */
function handleTasteInquiry(
  _prompt: string,
  tasteProfile?: TasteProfile,
  userContext?: FeroUserContext
): FeroResponseResult {
  const hasSignals = hasProfileSignals(tasteProfile, userContext);

  if (!hasSignals) {
    const profileLabel = userContext?.profileName ? ` for ${userContext.profileName}` : '';
    return {
      thought: 'Inspected active profile taste signals (0 recorded events).',
      answerText: `I don't have enough viewing history, ratings, or watchlist activity${profileLabel} yet to map your personal taste.\n\nRight now your profile has 0 recorded ratings and no logged watch history. Tell me a few movies, series, or anime you love—or rate and save a couple of titles—and I'll start tailoring every recommendation to your preferences.`,
      recommendations: [],
      suggestedPrompts: [
        'I love slow-burn sci-fi and mind-bending thrillers',
        'Recommend starter anime and films to calibrate my taste',
        'Recommend critically acclaimed dramas from the 2010s'
      ]
    };
  }

  const lines: string[] = [];
  const topGenres = tasteProfile?.favoriteGenres?.slice(0, 5).map((g) => g.genreName).filter(Boolean) || [];
  if (topGenres.length > 0) {
    lines.push(`- **Top Genres**: ${topGenres.join(', ')}`);
  }
  const animePct = userContext?.animeAffinityPercent ?? tasteProfile?.formatBreakdown?.animeAffinityScore ?? 0;
  if (tasteProfile?.formatBreakdown || animePct > 0) {
    const moviePct = Math.round((tasteProfile?.formatBreakdown?.movieShare || 0) * 100);
    const tvPct = Math.round((tasteProfile?.formatBreakdown?.tvShare || 0) * 100);
    lines.push(`- **Format Balance**: ${moviePct}% Movies · ${tvPct}% Series${animePct > 0 ? ` · ${animePct}% Anime affinity` : ''}`);
  }
  if (userContext?.interestClusterLabels && userContext.interestClusterLabels.length > 0) {
    lines.push(`- **Interest Clusters**: ${userContext.interestClusterLabels.slice(0, 4).join(', ')}`);
  }
  if (userContext?.ratingsSummary && userContext.ratingsSummary.length > 0) {
    const high = userContext.ratingsSummary.slice(0, 5).map((r) => `${r.title} (${r.rating}/10)`);
    lines.push(`- **Recent Ratings**: ${high.join(', ')}`);
  }
  if (userContext?.watchHistoryTitles && userContext.watchHistoryTitles.length > 0) {
    lines.push(`- **Recent History**: ${userContext.watchHistoryTitles.slice(0, 5).join(', ')}`);
  }
  if (userContext?.myListTitles && userContext.myListTitles.length > 0) {
    lines.push(`- **Saved in My List**: ${userContext.myListTitles.slice(0, 5).join(', ')}`);
  }

  const summaryHeader =
    tasteProfile?.tasteSummaryText ||
    `You have ${tasteProfile?.totalSignalsCount || 0} active taste signals shaping your recommendations.`;

  const fullText = lines.length > 0 ? `${summaryHeader}\n\n${lines.join('\n')}` : summaryHeader;

  return {
    thought: `Compiled real taste inquiry from ${tasteProfile?.totalSignalsCount || 0} recorded signals.`,
    answerText: fullText,
    recommendations: [],
    suggestedPrompts: [
      'Recommend movies and anime based on my top-rated titles',
      'Find an underrated hidden gem I have not seen yet',
      'Plan a weekend double feature matching my taste'
    ]
  };
}

/**
 * AI-Powered "More Like This" Similarity Engine
 * OpenAI primary, guarded Gemini secondary fallback, strict TMDB verification.
 */
export async function getAIMoreLikeThis(params: {
  id: number;
  title: string;
  type: 'movie' | 'tv';
  overview?: string;
  genres?: string[];
  director?: string;
  cast?: string[];
  year?: number;
  tasteProfile?: TasteProfile;
  userContext?: FeroUserContext;
}): Promise<{
  thought: string;
  connectionSummary: string;
  recommendations: FeroRecommendation[];
  thematicTags: string[];
}> {
  const { id, title, type, overview, genres, director, cast, year, tasteProfile, userContext } = params;
  const policy = resolveFeroAgePolicy(userContext);
  const restricted = isFeroPolicyRestricted(policy);
  const cacheKey = `${type}_${id}_${policy.maxAgeBand}_${policy.ratingRegion}_${policy.unknownRatingPolicy}`;

  const cached = moreLikeThisCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const genreStr = genres?.length ? genres.join(', ') : 'Cinema';
  const directorStr = director ? `Directed by: ${director}` : '';
  const castStr = cast?.length ? `Key Cast: ${cast.slice(0, 4).join(', ')}` : '';
  const yearStr = year ? `(${year})` : '';

  const tasteContext = formatTasteProfileContext(tasteProfile, userContext);

  const prompt = `You are FERO, the AI Cinema & Anime Intelligence of ULTRA+.
Analyze the seed title "${title}" ${yearStr} (${type.toUpperCase()}).
Genres: ${genreStr}
${directorStr}
${castStr}
Overview: ${overview || 'A cinematic work.'}

${tasteContext}

TASK:
Identify 8 to 12 real, existing movies, TV series, or anime that share deep narrative DNA with "${title}".
Reason about:
1. Thematic motifs & tone.
2. Pacing, atmosphere, and visual/sonic style.
3. Directorial sensibilities & storytelling structure.
4. Genuine companion pieces recommended to fans of "${title}".

Respond ONLY with valid JSON:
{
  "thought": "Brief breakdown of ${title}'s tonal and narrative core",
  "connectionSummary": "1-2 sentence overview of what connects these selections to ${title}",
  "thematicTags": ["Tag 1", "Tag 2", "Tag 3"],
  "aiCuratedTitles": [
    {
      "title": "Exact Real Title",
      "alternateTitle": "Optional Japanese/romaji or original title",
      "year": 2016,
      "type": "movie",
      "isAnime": false,
      "matchReason": "Specific thematic or stylistic link to ${title}.",
      "thematicTag": "Thematic Twin",
      "confidence": 0.92,
      "matchedSignals": ["Signal 1", "Signal 2"]
    }
  ]
}`;

  let rawData: any = null;

  try {
    rawData = await generateAIJsonWithFallback(prompt, {
      systemRole: 'You are FERO, the AI Cinema & Anime Intelligence of ULTRA+.',
      temperature: 0.5,
      logPrefix: '[Fero AI More Like This]'
    });
  } catch {
    console.info('[Fero AI] Using TMDB similarity fallback.');
  }

  let verifiedRecs: FeroRecommendation[] = [];
  if (rawData && Array.isArray(rawData.aiCuratedTitles) && rawData.aiCuratedTitles.length > 0) {
    const filteredCandidates = rawData.aiCuratedTitles.filter(
      (c: any) => c?.title && normalizeTitle(c.title) !== normalizeTitle(title)
    );
    const verified = await verifyCandidatesAgainstTMDB(filteredCandidates, tasteProfile, userContext);
    verifiedRecs = verified
      .filter((r) => !(r.item.id === id && r.item.type === type))
      .map((r, idx) => ({
        ...r,
        highlightTag: filteredCandidates[idx]?.thematicTag || r.highlightTag,
        item: {
          ...r.item,
          matchReason: r.matchReason,
          highlightTag: filteredCandidates[idx]?.thematicTag || r.highlightTag
        }
      }));
  }

  if (verifiedRecs.length >= 3) {
    const result = {
      thought: rawData?.thought || `Identified thematic and stylistic companions to ${title}.`,
      connectionSummary: rawData?.connectionSummary || `Selections echoing the tone and narrative depth of ${title}.`,
      thematicTags: rawData?.thematicTags || [genres?.[0] || 'Cinema', 'Thematic Parallels'],
      recommendations: verifiedRecs
    };
    moreLikeThisCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  }

  try {
    const fallbackRecs = await tmdbService.getRecommendations(type, id, 1);
    const candidates = (fallbackRecs.items || []).slice(0, 20);
    const classes = restricted && candidates.length > 0
      ? await tmdbService.batchGetClassifications(
          candidates.map((c) => ({ id: c.tmdbId || c.id, type: c.type })),
          policy.ratingRegion
        )
      : [];
    const clsMap = new Map(classes.map((cls) => [`${cls.mediaType}:${cls.tmdbId}`, cls]));

    const filteredFallback = restricted
      ? candidates.filter((c) => {
          const cls = clsMap.get(`${c.type}:${c.tmdbId || c.id}`);
          return cls ? canProfileAccessContent(policy, cls).allowed : false;
        })
      : candidates;

    const mapped = filteredFallback.slice(0, 12).map((item, idx) => {
      const cls = clsMap.get(`${item.type}:${item.tmdbId || item.id}`);
      return {
        item: {
          ...item,
          ...(cls ? { classification: cls, certification: cls.officialCode || item.certification } : {}),
          matchReason: `High-affinity title sharing genre and audience appeal with ${title}.`,
          highlightTag: idx === 0 ? 'Top Parallel' : 'Similar Narrative'
        },
        matchReason: `Recommended for viewers of ${title} who enjoy ${item.genres?.[0]?.name || 'this style of storytelling'}.`,
        confidence: Number((0.88 - idx * 0.02).toFixed(2)),
        highlightTag: idx === 0 ? 'Top Parallel' : 'Similar Narrative',
        matchedSignals: item.genres?.slice(0, 2).map((g) => g.name) || ['Similar Audience']
      };
    });

    const result = {
      thought: `Curated catalog similarity fallback for ${title}.`,
      connectionSummary: `Selections sharing story elements and community appreciation with ${title}.`,
      thematicTags: genres || ['Similar Storyline'],
      recommendations: mapped
    };
    moreLikeThisCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch {
    return {
      thought: 'Fallback empty state',
      connectionSummary: `Explore titles similar to ${title}.`,
      thematicTags: [],
      recommendations: []
    };
  }
}

