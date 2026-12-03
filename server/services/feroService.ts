// ULTRA+ Fero 2.0 AI Discovery Engine
// OpenAI-primary conversational intelligence with multi-turn memory, real SSE streaming,
// secondary Gemini fallback, strict TMDB verification, Kids filtering, and zero fabricated telemetry.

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

const FERO_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite'
];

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
  if (process.env.OPENAI_API_KEY && !openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: 12000,
      maxRetries: 1
    });
  }
  if (process.env.GEMINI_API_KEY && !geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }
  return { openai: openaiClient, gemini: geminiClient };
}

/**
 * Incrementally extract a decoded string property from partial JSON streamed by OpenAI.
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
 * Execute AI prompt with OpenAI PRIMARY and Gemini secondary fallback.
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
    systemRole = 'You are FERO, the conversational cinema intelligence of ULTRA+.',
    conversationHistory = [],
    temperature = 0.5,
    logPrefix = '[Fero AI]',
    signal,
    onAnswerDelta
  } = options;

  const trimmedHistory = conversationHistory
    .filter((m) => m && m.content && m.content.trim())
    .slice(-12)
    .map((m) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: m.content.slice(0, 1200)
    }));

  // 1. PRIMARY: OpenAI (gpt-4o-mini or FERO_MODEL)
  if (openai) {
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
        if (parsed) return parsed;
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
      console.info(`${logPrefix} OpenAI primary request failed cleanly; falling back to Gemini if available:`, err?.message || err);
    }
  }

  // 2. SECONDARY FALLBACK: Gemini
  if (gemini && !signal?.aborted) {
    const historyTranscript =
      trimmedHistory.length > 0
        ? `\nCONVERSATION HISTORY:\n${trimmedHistory.map((m) => `${m.role === 'user' ? 'User' : 'Fero'}: ${m.content}`).join('\n')}\n\n`
        : '';
    const geminiPrompt = `${systemRole}\n${historyTranscript}${prompt}`;

    for (const model of FERO_GEMINI_MODELS) {
      if (signal?.aborted) return null;
      try {
        const response = await withTimeout(
          gemini.models.generateContent({
            model,
            contents: geminiPrompt,
            config: {
              responseMimeType: 'application/json'
            }
          }),
          9000,
          `Gemini fallback (${model})`
        );

        if (response && response.text) {
          const parsed = sanitizeJsonResponse<T>(response.text);
          if (parsed) {
            const answerText = (parsed as any)?.answerText;
            if (onAnswerDelta && typeof answerText === 'string' && answerText.length > 0) {
              onAnswerDelta(answerText);
            }
            return parsed;
          }
        }
      } catch (err: any) {
        console.info(`${logPrefix} Gemini fallback model ${model} unavailable:`, err?.message || 'error');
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
  return signalCount > 0 || hasHistory || hasMyList || hasRatings || hasContinue;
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
  const topDirectors = tasteProfile?.favoriteDirectors?.slice(0, 4).map((d) => d.name).join(', ') || '';
  const topActors = tasteProfile?.favoriteActors?.slice(0, 4).map((a) => a.name).join(', ') || '';

  return `USER TASTE PROFILE${profileLabel} (${tasteProfile?.totalSignalsCount || 0} recorded signals):
- Top Genres: ${favoriteGenres}
- Preferred Directors & Actors: ${[topDirectors, topActors].filter(Boolean).join('; ') || 'Varied'}
- Avoided Genres: ${dislikedGenres}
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

/**
 * Strictly verify AI candidates against live TMDB search & details so no hallucinated or wrong-type/year titles leak through.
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

  const limitedCandidates = candidates.slice(0, 12);

  // Batch TMDB searches concurrently for snappy response times
  const batchSize = 6;
  for (let i = 0; i < limitedCandidates.length; i += batchSize) {
    if (signal?.aborted) break;
    const batch = limitedCandidates.slice(i, i + batchSize);

    const matchedBatch = await Promise.all(
      batch.map(async (cand) => {
        if (!cand?.title || typeof cand.title !== 'string') return null;
        try {
          const searchRes = await withTimeout(
            tmdbService.searchMulti(cand.title.trim(), 1),
            2400,
            'TMDB searchMulti'
          );
          const items = searchRes.items || [];
          if (items.length === 0) return null;

          const normCandTitle = normalizeTitle(cand.title);
          const candType = typeof cand.type === 'string' ? cand.type.trim().toLowerCase() : undefined;
          const candYear = typeof cand.year === 'number' ? cand.year : parseInt(String(cand.year || ''), 10);

          // Score candidates instead of blindly taking searchRes.items[0]
          let bestItem: ContentItem | null = null;
          let bestScore = -Infinity;

          for (const candidate of items) {
            if (isKids && candidate.adult) continue;

            const normCandidateTitle = normalizeTitle(candidate.title);
            const normOrigTitle = candidate.originalTitle ? normalizeTitle(candidate.originalTitle) : '';
            let score = 0;

            if (normCandidateTitle === normCandTitle || (normOrigTitle && normOrigTitle === normCandTitle)) {
              score += 60;
            } else if (
              normCandidateTitle.includes(normCandTitle) ||
              normCandTitle.includes(normCandidateTitle)
            ) {
              score += 25;
            } else {
              // Word overlap check to stop unrelated TMDB noise
              const candWords = normCandTitle.split(' ').filter((w) => w.length > 2);
              const overlap = candWords.filter((w) => normCandidateTitle.includes(w)).length;
              if (candWords.length > 0 && overlap / candWords.length < 0.5) {
                continue;
              }
              score += 5;
            }

            if (candType && candidate.type === candType) {
              score += 25;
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

          // Enrich with real TMDB regional classification & details
          const policy = resolveFeroAgePolicy(userContext);
          const restricted = isFeroPolicyRestricted(policy);
          try {
            const [details, classification] = await Promise.all([
              Promise.race([
                bestItem.type === 'tv'
                  ? tmdbService.getTVDetails(bestItem.id, policy.ratingRegion)
                  : tmdbService.getMovieDetails(bestItem.id, policy.ratingRegion),
                new Promise<null>((resolve) => setTimeout(() => resolve(null), 1600))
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
              // Fail closed when profile has age limits and verification failed
              return null;
            }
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
            highlightTag: cand.discoveryType || 'Strong Match',
            matchedSignals: Array.isArray(cand.matchedSignals)
              ? cand.matchedSignals.slice(0, 3)
              : [bestItem.genres?.[0]?.name || 'Verified TMDB']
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
  const { prompt, mode, tasteProfile, userContext } = params;
  const tasteContext = formatTasteProfileContext(tasteProfile, userContext);

  const systemRole = `You are FERO, the conversational AI cinema specialist of ULTRA+.
CRITICAL RULES:
1. Ground every recommendation in REAL existing movies or TV series. NEVER invent titles, fake release years, fake runtimes, fake streaming availability, or fake user viewing history.
2. Put "answerText" as the FIRST field in your JSON response so the user receives natural, concise, insightful prose immediately.
3. Recommend up to 15 titles when multiple recommendations make sense (or exact count requested by user; 0 recommendations if the user is just asking a conceptual/taste question that doesn't call for new titles).
4. Pay close attention to previous turns in the conversation! If the user says "something darker", "shorter", "only TV shows", "from the 90s", or "why did you pick #2", adapt directly to the prior conversation context.
5. Respect Kids Mode strictly if active.`;

  const userPrompt = `${tasteContext}

${mode ? `ACTIVE DISCOVERY MODE: "${mode}"` : ''}

CURRENT USER MESSAGE: "${prompt}"

Respond ONLY with a valid JSON object matching this exact schema (keep "answerText" FIRST):
{
  "answerText": "Warm, direct, conversational cinephile answer addressing the user's request cleanly using paragraphs or crisp bullet points where helpful.",
  "thought": "Brief internal reasoning about intent, constraints, tone, era, and taste alignment.",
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
      "title": "Exact Real Title",
      "year": 2013,
      "type": "movie" or "tv",
      "matchReason": "1-2 grounded sentences explaining why this title fits the prompt without inventing unseen history.",
      "confidence": 0.90,
      "discoveryType": "Strong Match" | "Hidden Gem" | "Unexpected Discovery" | "Cult Favorite" | "Deep Cut" | "Similar Taste",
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

/**
 * Standard non-streaming Fero AI endpoint
 */
export async function askFeroAssistant(params: StructuredParams): Promise<FeroResponseResult> {
  const { prompt, mode, tasteProfile, userContext, conversationHistory } = params;
  const lower = prompt.toLowerCase();

  const isTasteInquiry =
    lower.includes('know about my taste') ||
    lower.includes('what is my taste') ||
    lower.includes('my taste summary') ||
    lower.includes('tell me about my taste') ||
    lower.includes('what do you know about me');

  if (isTasteInquiry) {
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
      logPrefix: '[Fero 2.0]'
    });
  } catch {
    console.info('[Fero 2.0] Primary and fallback AI models unavailable; using live TMDB discovery fallback.');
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
        thought: aiResultRaw.thought || 'Analyzed request with verified TMDB grounding.',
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
                'Recommend a TV series with a similar feel'
              ]
      };
    }
  }

  return buildSmartFallbackResponse(prompt, mode, tasteProfile, userContext);
}

/**
 * Streaming SSE Fero 2.0 endpoint
 */
export async function askFeroAssistantStream(
  params: StructuredParams,
  emit: (event: FeroStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const { prompt, mode, tasteProfile, userContext, conversationHistory } = params;
  const lower = prompt.toLowerCase();

  const isTasteInquiry =
    lower.includes('know about my taste') ||
    lower.includes('what is my taste') ||
    lower.includes('my taste summary') ||
    lower.includes('tell me about my taste') ||
    lower.includes('what do you know about me');

  if (isTasteInquiry) {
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

  emit({ type: 'status', phase: 'thinking', message: 'Reasoning over your request and profile signals...' });

  const { systemRole, userPrompt } = buildPromptsPayload(params);
  let streamedAnyDelta = false;
  let aiResultRaw: any = null;

  try {
    aiResultRaw = await generateAIJsonWithFallback(userPrompt, {
      systemRole,
      conversationHistory,
      temperature: 0.6,
      logPrefix: '[Fero 2.0 Stream]',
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
    console.info('[Fero 2.0 Stream] Falling back to TMDB curated discovery:', err?.message || err);
  }

  if (signal?.aborted) return;

  if (aiResultRaw) {
    const candidates = Array.isArray(aiResultRaw.aiDiscoveredTitles) ? aiResultRaw.aiDiscoveredTitles : [];
    if (candidates.length > 0) {
      emit({ type: 'status', phase: 'verifying', message: 'Verifying titles, years, and runtimes with TMDB...' });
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
          thought: aiResultRaw.thought || 'Analyzed request with verified TMDB grounding.',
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
                  'Recommend a TV series with a similar feel'
                ]
        }
      });
      return;
    }
  }

  emit({ type: 'status', phase: 'verifying', message: 'Searching live TMDB catalog...' });
  const fallback = await buildSmartFallbackResponse(prompt, mode, tasteProfile, userContext);
  if (signal?.aborted) return;
  if (!streamedAnyDelta) {
    emit({ type: 'delta', text: fallback.answerText });
  }
  emit({ type: 'complete', result: fallback });
}

/**
 * Smart Fallback when AI models are unavailable:
 * Executes TMDB discover/search with Kids filtering and accurate metadata.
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

  try {
    const isObscureRequest =
      lower.includes('obscure') ||
      lower.includes('less famous') ||
      lower.includes('underrated') ||
      lower.includes('hidden gem') ||
      mode === 'hidden_gems';

    const minRating = isObscureRequest ? 7.3 : 7.0;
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
            genreId: isKids ? 10751 : tasteProfile?.favoriteGenres?.[0]?.genreId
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
            genreId: isKids ? 10751 : undefined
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
        highlightTag: 'Search Match'
      });
    }

    const combined = [...(discoveredMovies.items || []), ...(discoveredTV.items || [])];
    for (const item of combined) {
      if (rawPool.length >= 24) break;
      if (isKids && item.adult) continue;
      if (tasteProfile?.notInterestedTitles?.includes(item.tmdbId || item.id)) continue;
      if (!rawPool.some((r) => r.item.id === item.id && r.item.type === item.type)) {
        rawPool.push({
          item,
          matchReason: isObscureRequest
            ? `Critically strong ${item.rating > 0 ? `(${item.rating}/10)` : ''} selection outside mainstream blockbusters.`
            : tasteProfile?.favoriteGenres?.[0]?.genreName
            ? `Aligned with your interest in ${tasteProfile.favoriteGenres[0].genreName}.`
            : `Highly rated ${item.type === 'tv' ? 'series' : 'film'} from TMDB discovery.`,
          confidence: 0.82,
          highlightTag: isObscureRequest ? 'Hidden Gem' : 'Curated Pick'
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
        matchedSignals: [entry.item.genres?.[0]?.name || 'Verified TMDB', entry.item.rating > 0 ? `${entry.item.rating}/10` : 'Catalog']
      });
    }
  } catch (err) {
    console.error('Fallback Discovery Error:', err);
  }

  return {
    thought: `Searched live TMDB catalog for "${prompt}".`,
    answerText:
      verifiedRecs.length > 0
        ? `Here are verified selections from the catalog matching "${prompt}".`
        : `No matching titles are available within this profile's active age rating settings (${userContext?.maxAgeBand || 'All'}).`,
    recommendations: verifiedRecs.slice(0, 12),
    suggestedPrompts: [
      'Show me light-hearted adventures',
      'Find a fast-paced family-friendly film',
      'Recommend critically acclaimed animated series'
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
      answerText: `I don't have enough viewing history, ratings, or watchlist activity${profileLabel} yet to map your personal taste.\n\nRight now your profile has 0 recorded ratings and no logged watch history. Tell me a few movies or shows you love—or rate and save a couple of titles—and I'll start tailoring every recommendation to your preferences.`,
      recommendations: [],
      suggestedPrompts: [
        'I love slow-burn sci-fi and mind-bending thrillers',
        'Give me 5 starter movies to calibrate my taste',
        'Recommend critically acclaimed dramas from the 2010s'
      ]
    };
  }

  const lines: string[] = [];
  const topGenres = tasteProfile?.favoriteGenres?.slice(0, 4).map((g) => g.genreName).filter(Boolean) || [];
  if (topGenres.length > 0) {
    lines.push(`• Top Genres: ${topGenres.join(', ')}`);
  }
  if (userContext?.ratingsSummary && userContext.ratingsSummary.length > 0) {
    const high = userContext.ratingsSummary.slice(0, 5).map((r) => `${r.title} (${r.rating}/10)`);
    lines.push(`• Recent Ratings: ${high.join(', ')}`);
  }
  if (userContext?.watchHistoryTitles && userContext.watchHistoryTitles.length > 0) {
    lines.push(`• Recent History: ${userContext.watchHistoryTitles.slice(0, 5).join(', ')}`);
  }
  if (userContext?.myListTitles && userContext.myListTitles.length > 0) {
    lines.push(`• Saved in My List: ${userContext.myListTitles.slice(0, 5).join(', ')}`);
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
      'Recommend movies based on my top-rated titles',
      'Find an underrated hidden gem I have not seen yet',
      'Plan a weekend double feature matching my taste'
    ]
  };
}

/**
 * AI-Powered "More Like This" Similarity Engine
 * OpenAI primary, Gemini fallback, strict TMDB verification.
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

  const prompt = `You are FERO, the AI Cinema Intelligence of ULTRA+.
Analyze the seed title "${title}" ${yearStr} (${type.toUpperCase()}).
Genres: ${genreStr}
${directorStr}
${castStr}
Overview: ${overview || 'A cinematic work.'}

${tasteContext}

TASK:
Identify 8 to 12 real, existing movies and TV series that share deep narrative DNA with "${title}".
Reason about:
1. Thematic motifs & tone.
2. Pacing, atmosphere, and visual/sonic style.
3. Directorial sensibilities & storytelling structure.
4. Genuine companion pieces recommended by cinephiles to fans of "${title}".

Respond ONLY with valid JSON:
{
  "thought": "Brief breakdown of ${title}'s tonal and narrative core",
  "connectionSummary": "1-2 sentence overview of what connects these selections to ${title}",
  "thematicTags": ["Tag 1", "Tag 2", "Tag 3"],
  "aiCuratedTitles": [
    {
      "title": "Exact Real Title",
      "year": 2016,
      "type": "movie",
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
      systemRole: 'You are FERO, the AI Cinema Intelligence of ULTRA+.',
      temperature: 0.5,
      logPrefix: '[Fero AI More Like This]'
    });
  } catch {
    console.info('[Fero AI] Standard quota or demand spike handled; applying TMDB similarity fallback.');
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
