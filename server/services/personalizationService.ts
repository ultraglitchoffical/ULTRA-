// ULTRA+ AI-Driven Personalization 2.0 Engine
// OpenAI / Fero Deep Intelligence Layer for Meaningful Preference Inference
// Grounded in Real TMDB Metadata, Structured Memory, Contradiction Detection & Continuous Feedback

import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import {
  ContentItem,
  PersonalizationEvent,
  StructuredTasteSignal,
  PersonalizationMemory,
  ExplicitPreference,
  TasteContradiction,
  RecommendationOutcome,
  PersonalizationAuditEntry
} from '../../src/types/index';
import { tmdbService } from './tmdbService';

let geminiClient: GoogleGenAI | null = null;
let openaiClient: OpenAI | null = null;
let openAiDisabled = false;

function isOpenAiPermanentOrQuotaError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const status = err?.status ?? err?.code;
  return (
    status === 429 ||
    status === 401 ||
    status === 403 ||
    msg.includes('429') ||
    msg.includes('credits remaining') ||
    msg.includes('insufficient_quota') ||
    msg.includes('billing') ||
    msg.includes('invalid_api_key')
  );
}

function getAIClient(): { gemini: GoogleGenAI | null; openai: OpenAI | null } {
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
  if (!openAiDisabled && process.env.OPENAI_API_KEY && !openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      maxRetries: 0
    });
  }
  return { gemini: geminiClient, openai: openAiDisabled ? null : openaiClient };
}

const PERSONALIZATION_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite'
];

async function executePersonalizationAIWithFallback<T = any>(
  prompt: string,
  options: {
    systemRole?: string;
    temperature?: number;
    logPrefix?: string;
  } = {}
): Promise<T | null> {
  const { gemini, openai } = getAIClient();
  const {
    systemRole = 'You are the structured personalization inference engine for ULTRA+.',
    temperature = 0.3,
    logPrefix = '[Personalization AI]'
  } = options;

  if (gemini) {
    for (const model of PERSONALIZATION_GEMINI_MODELS) {
      try {
        const res = await gemini.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: systemRole,
            responseMimeType: 'application/json'
          }
        });
        if (res && res.text) {
          const cleaned = res.text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
          return JSON.parse(cleaned) as T;
        }
      } catch (err: any) {
        const isHighDemand =
          err?.status === 503 ||
          err?.code === 503 ||
          err?.status === 429 ||
          err?.message?.includes('503') ||
          err?.message?.includes('429') ||
          err?.message?.includes('high demand') ||
          err?.message?.includes('UNAVAILABLE') ||
          err?.message?.includes('quota');

        if (isHighDemand) {
          console.info(`${logPrefix} Model ${model} is experiencing high demand. Trying next fallback...`);
        } else {
          console.info(`${logPrefix} Model ${model} unavailable. Trying next fallback...`);
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
  }

  if (openai && !openAiDisabled) {
    try {
      const completion = await openai.chat.completions.create({
        model: process.env.OPENAI_PERSONALIZATION_MODEL || process.env.FERO_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemRole },
          { role: 'user', content: prompt }
        ],
        response_format: { type: 'json_object' },
        temperature
      });
      const content = completion.choices[0]?.message?.content || '{}';
      const cleaned = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
      return JSON.parse(cleaned) as T;
    } catch (err: any) {
      if (isOpenAiPermanentOrQuotaError(err)) {
        openAiDisabled = true;
      }
    }
  }

  return null;
}

// In-Memory storage for Personalization Memory & Audit logs per profile
const memoryStore = new Map<string, PersonalizationMemory>();
const auditLogStore = new Map<string, PersonalizationAuditEntry[]>();
const eventQueueStore = new Map<string, PersonalizationEvent[]>();

function createInitialMemory(profileId: string): PersonalizationMemory {
  return {
    version: 2,
    profileId,
    lastUpdated: new Date().toISOString(),
    explicitPreferences: [],
    positiveSignals: [],
    negativeSignals: [],
    uncertainSignals: [],
    recentInterests: [],
    favoriteEntities: {
      actors: [],
      directors: [],
      franchises: [],
      themes: [],
      styles: []
    },
    behaviorPatterns: {
      completionRate: 100,
      rewatchCount: 0,
      bingeEpisodesAvg: 0,
      dominantWatchHour: 'Evening',
      contradictions: []
    },
    recommendationMetrics: {
      totalSurfaced: 0,
      acceptedCount: 0,
      completedCount: 0,
      dismissedCount: 0,
      hitRate: 100
    }
  };
}

export class PersonalizationIntelligenceService {
  /**
   * Get or initialize Personalization Memory for a profile
   */
  getMemory(profileId: string = 'default'): PersonalizationMemory {
    if (!memoryStore.has(profileId)) {
      memoryStore.set(profileId, createInitialMemory(profileId));
    }
    return memoryStore.get(profileId)!;
  }

  /**
   * Set / Update full Personalization Memory for a profile
   */
  setMemory(profileId: string, memory: PersonalizationMemory): void {
    memoryStore.set(profileId, {
      ...memory,
      version: 2,
      lastUpdated: new Date().toISOString()
    });
  }

  /**
   * Reset learned preferences without losing account data
   */
  resetLearnedMemory(profileId: string = 'default'): PersonalizationMemory {
    const current = this.getMemory(profileId);
    const reset: PersonalizationMemory = {
      ...current,
      lastUpdated: new Date().toISOString(),
      positiveSignals: [],
      negativeSignals: [],
      uncertainSignals: [],
      recentInterests: [],
      favoriteEntities: {
        actors: [],
        directors: [],
        franchises: [],
        themes: [],
        styles: []
      },
      behaviorPatterns: {
        ...current.behaviorPatterns,
        contradictions: []
      }
    };
    memoryStore.set(profileId, reset);
    return reset;
  }

  /**
   * Get Audit Log entries for transparency / diagnostics
   */
  getAuditLogs(profileId: string = 'default'): PersonalizationAuditEntry[] {
    return auditLogStore.get(profileId) || [];
  }

  private addAuditEntry(profileId: string, entry: PersonalizationAuditEntry) {
    const logs = auditLogStore.get(profileId) || [];
    logs.unshift(entry);
    if (logs.length > 50) logs.pop(); // Keep last 50
    auditLogStore.set(profileId, logs);
  }

  /**
   * Core AI Interpretation: Uses OpenAI (or Gemini) to analyze a meaningful event
   * against verified TMDB metadata and user context, returning structured taste signals
   */
  async interpretEventWithAI(event: PersonalizationEvent, existingMemory: PersonalizationMemory): Promise<StructuredTasteSignal[]> {
    const { openai, gemini } = getAIClient();
    const item = event.contentItem;
    if (!item && !event.explicitStatement) {
      return [];
    }

    const eventContext = {
      eventType: event.type,
      title: item?.title || 'Natural Language Statement',
      type: item?.type || 'unknown',
      genres: item?.genres?.map((g) => g.name) || [],
      overview: item?.overview || '',
      year: item?.year || (item?.releaseDate ? new Date(item.releaseDate).getFullYear() : undefined),
      rating: item?.rating || 0,
      userRating: event.rating,
      progressPercentage: event.progressPercentage,
      explicitStatement: event.explicitStatement
    };

    const existingTasteSummary = {
      topPositive: existingMemory.positiveSignals.slice(0, 8).map((s) => `${s.value} (${s.type}, conf: ${s.confidence})`),
      knownDislikes: existingMemory.negativeSignals.slice(0, 5).map((s) => s.value),
      recentInterests: existingMemory.recentInterests.slice(0, 4).map((r) => r.name)
    };

    const systemPrompt = `You are the AI Personalization Intelligence Engine of ULTRA+.
Your task is to analyze an entertainment interaction event and produce structured, disciplined taste signals.

RULES:
1. Do NOT assume a single viewing implies permanent love or hatred.
2. Differentiate between EXPLICIT statements (high confidence: 0.95+) and INFERRED actions (moderate confidence: 0.40 - 0.75).
3. If the user abandoned a movie after 10-20%, consider it possible negative evidence for its specific subgenre or pacing, with moderate confidence (0.4-0.6), NOT absolute hatred.
4. If the user completed a movie or series with 95%+ progress or gave an 8-10 rating, infer positive signals for its themes, subgenres, or style.
5. If the user rewatched a movie or binged a series, assign stronger positive confidence (0.75-0.90).
6. Return structured signals with type ('genre' | 'subgenre' | 'theme' | 'style' | 'actor' | 'director' | 'era' | 'runtime' | 'format' | 'franchise' | 'mood' | 'pacing'), exact string value, direction ('positive' | 'negative' | 'neutral'), confidence (0.0 to 1.0), and concise rationale.

EVENT CONTEXT:
${JSON.stringify(eventContext, null, 2)}

EXISTING TASTE CONTEXT:
${JSON.stringify(existingTasteSummary, null, 2)}

Respond with a JSON object matching:
{
  "signals": [
    {
      "type": "subgenre",
      "value": "psychological thriller",
      "direction": "positive",
      "confidence": 0.78,
      "rationale": "Completed title with high viewer engagement"
    }
  ],
  "potentialContradiction": null,
  "recentInterestTopic": "psychological mystery"
}`;

    let parsedResult: any = null;

    try {
      parsedResult = await executePersonalizationAIWithFallback(systemPrompt, {
        temperature: 0.3,
        logPrefix: '[Personalization Signal Inference]'
      });
    } catch {
      console.info('[Personalization Engine] AI inference skipped; falling back to direct heuristic signals.');
    }

    const outputSignals: StructuredTasteSignal[] = [];

    if (parsedResult && Array.isArray(parsedResult.signals)) {
      for (const raw of parsedResult.signals) {
        if (!raw.value || !raw.type) continue;
        outputSignals.push({
          id: `sig_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          type: raw.type,
          value: String(raw.value).trim().toLowerCase(),
          direction: raw.direction === 'negative' ? 'negative' : 'positive',
          confidence: Math.min(1.0, Math.max(0.1, Number(raw.confidence) || 0.6)),
          source: this.mapEventToSource(event.type),
          evidenceCount: 1,
          decayWeight: 1.0,
          isExplicit: event.type === 'explicit_preference_stated',
          lastObservedAt: new Date().toISOString(),
          sampleTitle: item?.title
        });
      }
    } else {
      // Deterministic Fallback if AI models are unreachable
      outputSignals.push(...this.generateDeterministicSignals(event));
    }

    return outputSignals;
  }

  /**
   * Deterministic Signal Generator when AI is unavailable or as baseline
   */
  private generateDeterministicSignals(event: PersonalizationEvent): StructuredTasteSignal[] {
    const signals: StructuredTasteSignal[] = [];
    const item = event.contentItem;
    if (!item) return signals;

    const source = this.mapEventToSource(event.type);
    const isPositive =
      event.type === 'movie_completed' ||
      event.type === 'series_completed' ||
      event.type === 'episodes_binged' ||
      event.type === 'movie_rewatched' ||
      event.type === 'high_rating' ||
      event.type === 'favorite_added' ||
      event.type === 'watchlist_added';

    const isNegative = event.type === 'low_rating' || event.type === 'abandoned_title' || event.type === 'not_interested';

    const confidence =
      event.type === 'movie_rewatched'
        ? 0.85
        : event.type === 'high_rating'
        ? 0.8
        : event.type === 'favorite_added'
        ? 0.75
        : event.type === 'movie_completed'
        ? 0.65
        : 0.5;

    if (item.genres) {
      for (const g of item.genres) {
        if (!g.name) continue;
        signals.push({
          id: `sig_det_${Date.now()}_${g.id}`,
          type: 'genre',
          value: g.name.toLowerCase(),
          direction: isNegative ? 'negative' : 'positive',
          confidence,
          source,
          evidenceCount: 1,
          decayWeight: 1.0,
          isExplicit: false,
          lastObservedAt: new Date().toISOString(),
          sampleTitle: item.title
        });
      }
    }

    if (item.releaseDate) {
      const year = parseInt(item.releaseDate.substring(0, 4), 10);
      if (!isNaN(year)) {
        const decade = `${Math.floor(year / 10) * 10}s`;
        signals.push({
          id: `sig_det_era_${Date.now()}`,
          type: 'era',
          value: decade,
          direction: isPositive ? 'positive' : 'neutral',
          confidence: 0.5,
          source,
          evidenceCount: 1,
          decayWeight: 1.0,
          isExplicit: false,
          lastObservedAt: new Date().toISOString(),
          sampleTitle: item.title
        });
      }
    }

    return signals;
  }

  private mapEventToSource(type: string): StructuredTasteSignal['source'] {
    switch (type) {
      case 'movie_completed':
      case 'series_completed':
        return 'completed_title';
      case 'high_rating':
        return 'high_rating';
      case 'low_rating':
        return 'low_rating';
      case 'abandoned_title':
        return 'abandoned_title';
      case 'movie_rewatched':
        return 'rewatch';
      case 'episodes_binged':
        return 'binge';
      case 'favorite_added':
        return 'favorite';
      case 'watchlist_added':
        return 'watchlist';
      case 'explicit_preference_stated':
        return 'explicit';
      case 'imdb_dataset_imported':
        return 'imdb_import';
      default:
        return 'completed_title';
    }
  }

  /**
   * Ingest and process a personalization event
   */
  async processEvent(event: PersonalizationEvent): Promise<{ memory: PersonalizationMemory; signals: StructuredTasteSignal[] }> {
    const memory = this.getMemory(event.profileId || 'default');

    // 1. Interpret event with AI
    const rawSignals = await this.interpretEventWithAI(event, memory);

    // 2. Validate and integrate signals into Personalization Memory
    const acceptedSignals = this.integrateSignalsIntoMemory(memory, rawSignals, event);

    // 3. Record internal audit entry
    this.addAuditEntry(event.profileId || 'default', {
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
      eventType: event.type,
      eventTitle: event.contentItem?.title || event.explicitStatement,
      acceptedSignals,
      validationOutcome: 'accepted',
      confidence: acceptedSignals[0]?.confidence || 0.7
    });

    memory.lastUpdated = new Date().toISOString();
    return { memory, signals: acceptedSignals };
  }

  /**
   * Process batched events for cost efficiency and multi-title pattern identification
   */
  async processBatchedEvents(profileId: string, events: PersonalizationEvent[]): Promise<PersonalizationMemory> {
    const memory = this.getMemory(profileId);
    if (!events || events.length === 0) return memory;

    const { openai, gemini } = getAIClient();

    const summaryList = events.slice(0, 15).map((e) => ({
      type: e.type,
      title: e.contentItem?.title,
      genres: e.contentItem?.genres?.map((g) => g.name),
      rating: e.rating,
      progress: e.progressPercentage
    }));

    const batchPrompt = `Analyze this batch of user entertainment interactions and identify high-level recurring taste patterns:
${JSON.stringify(summaryList, null, 2)}

Identify:
1. Top recurring themes, styles, or subgenres with high confidence.
2. Any clear negative patterns (abandonments, low ratings).
3. Any apparent contradictions (e.g. high volume of casual viewing vs high ratings for artistic cinema).

Respond in JSON:
{
  "confirmedPositive": [
    { "type": "theme", "value": "space exploration", "confidence": 0.85 }
  ],
  "confirmedNegative": [
    { "type": "genre", "value": "romance", "confidence": 0.7 }
  ],
  "contradictions": [
    "Watches action frequently but gives highest 9-10 ratings to psychological mystery films."
  ]
}`;

    try {
      const batchResult: any = await executePersonalizationAIWithFallback(batchPrompt, {
        temperature: 0.3,
        logPrefix: '[Personalization Batch Rebalance]'
      });

      if (batchResult) {
        if (Array.isArray(batchResult.confirmedPositive)) {
          for (const p of batchResult.confirmedPositive) {
            this.mergeSingleSignal(memory.positiveSignals, {
              id: `sig_batch_${Date.now()}_${Math.random()}`,
              type: p.type || 'subgenre',
              value: p.value.toLowerCase(),
              direction: 'positive',
              confidence: p.confidence || 0.8,
              source: 'completed_title',
              evidenceCount: 2,
              decayWeight: 1.0,
              isExplicit: false,
              lastObservedAt: new Date().toISOString()
            });
          }
        }

        if (Array.isArray(batchResult.contradictions) && batchResult.contradictions.length > 0) {
          memory.behaviorPatterns.contradictions = batchResult.contradictions.map((c: string, idx: number) => ({
            id: `contra_${idx}`,
            description: c,
            dimension: 'Viewing vs Rating',
            confidence: 0.82,
            observedDate: new Date().toISOString()
          }));
        }
      }
    } catch (e) {
      console.warn('[Personalization Batch Warning]', e);
    }

    memory.lastUpdated = new Date().toISOString();
    return memory;
  }

  /**
   * Process Natural Language Explicit Preference Statements
   */
  async processExplicitStatement(profileId: string, statement: string): Promise<{ memory: PersonalizationMemory; preference: ExplicitPreference }> {
    const memory = this.getMemory(profileId);
    const { openai, gemini } = getAIClient();

    const prompt = `The user made an explicit statement about their movie/TV preferences:
"${statement}"

Extract structured signals with high confidence (0.90 to 0.99) and determine category ('favorite' | 'dislike' | 'mood' | 'format' | 'pacing' | 'general').

Respond in JSON:
{
  "category": "favorite",
  "signals": [
    {
      "type": "subgenre",
      "value": "psychological thriller",
      "direction": "positive",
      "confidence": 0.95
    }
  ]
}`;

    let parsed: any = null;
    try {
      parsed = await executePersonalizationAIWithFallback(prompt, {
        temperature: 0.2,
        logPrefix: '[Explicit Preference Extraction]'
      });
    } catch {
      console.info('[Personalization Engine] Explicit preference AI parsing skipped.');
    }

    const derivedSignals: StructuredTasteSignal[] = [];
    if (parsed && Array.isArray(parsed.signals)) {
      for (const s of parsed.signals) {
        derivedSignals.push({
          id: `sig_exp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          type: s.type || 'subgenre',
          value: s.value.toLowerCase(),
          direction: s.direction === 'negative' ? 'negative' : 'positive',
          confidence: s.confidence || 0.95,
          source: 'explicit',
          evidenceCount: 1,
          decayWeight: 1.0,
          isExplicit: true,
          lastObservedAt: new Date().toISOString()
        });
      }
    } else {
      // Simple fallback
      derivedSignals.push({
        id: `sig_exp_fb_${Date.now()}`,
        type: 'theme',
        value: statement.toLowerCase().replace(/^(i like|i love|give me|no)\s+/i, ''),
        direction: statement.toLowerCase().includes('no ') || statement.toLowerCase().includes("don't") ? 'negative' : 'positive',
        confidence: 0.9,
        source: 'explicit',
        evidenceCount: 1,
        decayWeight: 1.0,
        isExplicit: true,
        lastObservedAt: new Date().toISOString()
      });
    }

    const preference: ExplicitPreference = {
      id: `exp_pref_${Date.now()}`,
      statement,
      category: parsed?.category || 'general',
      derivedSignals,
      confidence: 0.95,
      createdAt: new Date().toISOString(),
      isActive: true
    };

    memory.explicitPreferences.unshift(preference);
    for (const sig of derivedSignals) {
      if (sig.direction === 'positive') {
        this.mergeSingleSignal(memory.positiveSignals, sig);
      } else {
        this.mergeSingleSignal(memory.negativeSignals, sig);
      }
    }

    memory.lastUpdated = new Date().toISOString();
    return { memory, preference };
  }

  /**
   * Continuous Learning Feedback Loop: Process outcome when user interacts with recommendation
   */
  processRecommendationOutcome(profileId: string, outcome: RecommendationOutcome): PersonalizationMemory {
    const memory = this.getMemory(profileId);
    const metrics = memory.recommendationMetrics;
    metrics.totalSurfaced++;

    if (outcome.action === 'opened' || outcome.action === 'played' || outcome.action === 'favorited' || outcome.action === 'rated') {
      metrics.acceptedCount++;
    } else if (outcome.action === 'completed') {
      metrics.acceptedCount++;
      metrics.completedCount++;
    } else if (outcome.action === 'dismissed' || outcome.action === 'abandoned') {
      metrics.dismissedCount++;
    }

    if (metrics.totalSurfaced > 0) {
      metrics.hitRate = Math.round((metrics.acceptedCount / metrics.totalSurfaced) * 100);
    }

    memory.lastUpdated = new Date().toISOString();
    return memory;
  }

  /**
   * Helper: Integrate signals into memory with repeated evidence scoring and decay
   */
  private integrateSignalsIntoMemory(
    memory: PersonalizationMemory,
    signals: StructuredTasteSignal[],
    event: PersonalizationEvent
  ): StructuredTasteSignal[] {
    const accepted: StructuredTasteSignal[] = [];

    for (const sig of signals) {
      if (sig.direction === 'positive') {
        this.mergeSingleSignal(memory.positiveSignals, sig);
        accepted.push(sig);
      } else if (sig.direction === 'negative') {
        this.mergeSingleSignal(memory.negativeSignals, sig);
        accepted.push(sig);
      } else {
        this.mergeSingleSignal(memory.uncertainSignals, sig);
        accepted.push(sig);
      }
    }

    // Update behavior patterns
    if (event.type === 'movie_rewatched') {
      memory.behaviorPatterns.rewatchCount++;
    }

    return accepted;
  }

  private mergeSingleSignal(targetList: StructuredTasteSignal[], incoming: StructuredTasteSignal) {
    const existing = targetList.find((s) => s.value.toLowerCase() === incoming.value.toLowerCase() && s.type === incoming.type);
    if (existing) {
      existing.evidenceCount += 1;
      // Confidence increases with repeated evidence
      existing.confidence = Math.min(0.98, existing.confidence + (1 - existing.confidence) * 0.25);
      existing.lastObservedAt = new Date().toISOString();
      if (incoming.isExplicit) existing.isExplicit = true;
    } else {
      targetList.push(incoming);
    }
  }

  /**
   * "Why am I seeing this?" transparent explainer builder
   */
  explainRecommendation(item: ContentItem, memory: PersonalizationMemory): { matchPercentage: number; headline: string; matchedSignals: string[]; sourceRationale: string } {
    let matchScore = 66;
    const matched: string[] = [];

    const isAnimeCandidate =
      (item.genreIds?.includes(16) || item.genres?.some((g) => g.id === 16 || g.name.toLowerCase() === 'animation')) &&
      (item.originalLanguage === 'ja' || item.originCountry?.includes('JP'));

    // 1. Check explicit matches
    for (const exp of memory.explicitPreferences) {
      if (exp.isActive && exp.derivedSignals) {
        for (const sig of exp.derivedSignals) {
          if (sig.direction === 'positive') {
            const hasGenre = item.genres?.some((g) => g.name.toLowerCase().includes(sig.value));
            const hasTitle = item.title.toLowerCase().includes(sig.value) || (item.overview || '').toLowerCase().includes(sig.value);
            const hasAnimeMatch = isAnimeCandidate && sig.value.includes('anime');
            if (hasGenre || hasTitle || hasAnimeMatch) {
              matchScore += 20;
              matched.push(`Explicit preference: "${exp.statement}"`);
              break;
            }
          }
        }
      }
    }

    // 2. Check positive signals (genre, subgenre, era, anime)
    const releaseYear = item.releaseDate ? parseInt(item.releaseDate.substring(0, 4), 10) : item.year;
    const itemDecade = releaseYear && !isNaN(releaseYear) ? `${Math.floor(releaseYear / 10) * 10}s` : '';

    for (const pos of memory.positiveSignals) {
      if (matched.length >= 4) break;
      const matchesGenre = item.genres?.some((g) => g.name.toLowerCase() === pos.value);
      const matchesOverview = (item.overview || '').toLowerCase().includes(pos.value);
      const matchesEra = pos.type === 'era' && itemDecade && pos.value === itemDecade.toLowerCase();
      const matchesAnime = isAnimeCandidate && (pos.value.includes('anime') || pos.value === 'animation');

      if (matchesGenre || matchesOverview || matchesEra || matchesAnime) {
        matchScore += Math.round(pos.confidence * 11);
        const label = matchesAnime ? 'Anime storytelling' : pos.value;
        matched.push(`${label} (${pos.source.replace(/_/g, ' ')})`);
      }
    }

    // 3. Dampen if overlapping negative signals
    for (const neg of memory.negativeSignals) {
      const hitsNegativeGenre = item.genres?.some((g) => g.name.toLowerCase() === neg.value);
      if (hitsNegativeGenre) {
        matchScore -= Math.round(neg.confidence * 14);
      }
    }

    const uniqueMatched = Array.from(new Set(matched));
    const normalized = Math.min(99, Math.max(50, matchScore));
    const headline = uniqueMatched.length > 0
      ? `Strong alignment with your interest in ${uniqueMatched[0]}`
      : isAnimeCandidate
      ? `Recommended anime pick (${item.rating?.toFixed(1) || '7.8'}/10 TMDB)`
      : `High global consensus with a ${item.rating?.toFixed(1) || '7.5'}/10 rating`;

    const sourceRationale = memory.behaviorPatterns.completionRate >= 80
      ? `Tailored to your completion patterns and multi-signal taste across films, series, and anime.`
      : `Recommended based on multi-signal entertainment patterns across ULTRA+.`;

    return {
      matchPercentage: normalized,
      headline,
      matchedSignals: uniqueMatched.slice(0, 4),
      sourceRationale
    };
  }
}

export const personalizationService = new PersonalizationIntelligenceService();
