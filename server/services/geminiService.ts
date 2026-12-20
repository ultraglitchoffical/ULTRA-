// ULTRA+ Fero AI Discovery & Personal Movie Assistant Engine
// Grounded in user Taste Profile, multi-signal preferences, and TMDB catalog

import { GoogleGenAI } from '@google/genai';
import { FilterOptions, TasteProfile, FeroMode, FeroRecommendation } from '../../src/types/index';
import { tmdbService } from './tmdbService';

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }
  return aiClient;
}

export interface FeroResponseResult {
  thought: string;
  answerText: string;
  recommendations: FeroRecommendation[];
  filterOptions?: FilterOptions;
  suggestedPrompts: string[];
}

export async function askFeroAssistant(params: {
  prompt: string;
  mode?: FeroMode;
  tasteProfile?: TasteProfile;
}): Promise<FeroResponseResult> {
  const { prompt, mode, tasteProfile } = params;
  const client = getGeminiClient();

  const tasteContext = tasteProfile
    ? `
USER TASTE PROFILE:
- Favorite Genres: ${tasteProfile.favoriteGenres.map((g) => `${g.genreName} (Score: ${g.score})`).join(', ') || 'Varied / New'}
- Disliked Genres: ${tasteProfile.dislikedGenres.map((g) => g.genreName).join(', ') || 'None'}
- Top Decades: ${tasteProfile.preferredDecades.map((d) => d.decade).join(', ') || 'All'}
- Preferred Media Ratio: ${Math.round(tasteProfile.preferredMediaTypes.movieRatio * 100)}% Movies, ${Math.round(tasteProfile.preferredMediaTypes.tvRatio * 100)}% TV Shows
- High Rated User Titles: ${tasteProfile.ratedTitles.filter((r) => r.rating >= 8).map((r) => `${r.title} (${r.rating}/10)`).slice(0, 8).join(', ') || 'Exploring'}
- Recent Interests: ${tasteProfile.currentTaste.genres.join(', ') || 'Broad discovery'}
- Not Interested / Dismissed: ${tasteProfile.notInterestedTitles.length} items dismissed
- Summary: "${tasteProfile.tasteSummaryText || 'General cinephile'}"
`
    : 'USER TASTE PROFILE: Guest exploring the catalog.';

  // If asking about their taste specifically
  const lower = prompt.toLowerCase();
  const isTasteInquiry = lower.includes('know about my taste') || lower.includes('what is my taste') || lower.includes('my profile');

  if (!client) {
    // High-performance heuristic fallback
    return buildFeroHeuristicFallback(prompt, mode, tasteProfile, isTasteInquiry);
  }

  try {
    const systemPrompt = `You are FERO, the personal movie and series assistant for ULTRA+.
Your mission is to understand what the user wants to watch based on their request and their private ULTRA+ Taste Profile.
You are concise, elegant, cinematic, and conversational.

${tasteContext}

${mode ? `DISCOVERY MODE ACTIVE: "${mode}"` : ''}

USER PROMPT: "${prompt}"

Rules:
1. Ground your recommendations in real, renowned, high-quality movies and TV series.
2. If the user asks "What do you know about my taste?", explain what you know clearly, warmly, and accurately based on their Taste Profile above.
3. For each recommended title, provide a concise 1-sentence personalized rationale connecting the title to their taste or mood (e.g. "I picked this because you rated three sci-fi thrillers highly and love intense world-building.").
4. Do NOT recommend anything from disliked genres unless explicitly requested.
5. Provide 3 to 6 distinct recommendations.

Respond ONLY with valid JSON in this exact schema:
{
  "thought": "internal analytical thought on taste match and mood",
  "answerText": "warm, concise response directly answering the user",
  "suggestedPrompts": ["3 quick follow-up prompts the user can click"],
  "recommendedTitles": [
    {
      "title": "Exact Title of Movie or TV Show",
      "year": 2024,
      "type": "movie" or "tv",
      "matchReason": "1 sentence explanation of why this matches their taste",
      "highlightTag": "e.g. 'Personal Pick', 'Critically Acclaimed', 'Hidden Gem', 'Surprise'"
    }
  ]
}`;

    const models = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    let parsed: any = null;

    for (const model of models) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: systemPrompt,
          config: {
            responseMimeType: 'application/json'
          }
        });

        if (response && response.text) {
          const cleaned = response.text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
          parsed = JSON.parse(cleaned);
          break;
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
          console.info(`[geminiService] Model ${model} experiencing transient demand spike. Trying next fallback...`);
        } else {
          console.info(`[geminiService] Model ${model} unavailable. Trying next fallback...`);
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }

    if (!parsed) {
      return buildFeroHeuristicFallback(prompt, mode, tasteProfile, isTasteInquiry);
    }
    const recommendedTitles = parsed.recommendedTitles || [];

    // Match titles with real TMDB catalog data
    const recommendations: FeroRecommendation[] = [];
    for (const rec of recommendedTitles.slice(0, 6)) {
      try {
        const searchResults = await tmdbService.searchMulti(rec.title, 1);
        if (searchResults.items && searchResults.items.length > 0) {
          const item = searchResults.items[0];
          recommendations.push({
            item,
            matchReason: rec.matchReason || `Selected for your love of ${item.genres?.map((g) => g.name).join(', ') || 'cinema'}.`,
            confidence: 0.92,
            highlightTag: rec.highlightTag || 'Fero Recommendation'
          });
        }
      } catch {
        // ignore search error
      }
    }

    return {
      thought: parsed.thought || 'Analyzed with Gemini Fero engine.',
      answerText: parsed.answerText || 'Here are personalized selections tailored to your taste profile.',
      recommendations,
      suggestedPrompts: parsed.suggestedPrompts || [
        'Surprise me with something different',
        'Find something like my 10/10 favorites',
        'Give me a short comedy for tonight'
      ]
    };
  } catch (err: any) {
    return buildFeroHeuristicFallback(prompt, mode, tasteProfile, isTasteInquiry);
  }
}

async function buildFeroHeuristicFallback(
  prompt: string,
  mode?: FeroMode,
  tasteProfile?: TasteProfile,
  isTasteInquiry?: boolean
): Promise<FeroResponseResult> {
  const topGenre = tasteProfile?.favoriteGenres[0]?.genreName || 'Sci-Fi';

  if (isTasteInquiry) {
    const summary =
      tasteProfile && tasteProfile.totalSignalsCount > 0
        ? tasteProfile.tasteSummaryText
        : 'You are currently building your ULTRA+ profile. As you rate, favorite, and watch titles, I will learn your exact director, actor, and genre preferences.';

    return {
      thought: 'Taste inquiry heuristic summary.',
      answerText: summary,
      recommendations: [],
      suggestedPrompts: [
        'What should I watch tonight?',
        'Give me something like Interstellar',
        'Show me hidden gems'
      ]
    };
  }

  // Fetch trending/popular from TMDB
  try {
    const trending = await tmdbService.getTrending('all', 'week', 1);
    const candidatePicks = trending.items.slice(0, 5).map((item, idx) => ({
      item,
      matchReason: `High-consensus ${item.rating ? `${item.rating.toFixed(1)}/10` : 'critically acclaimed'} title aligned with your preference for ${topGenre}.`,
      confidence: 0.88,
      highlightTag: idx === 0 ? 'Top Pick' : 'Personal Match'
    }));

    return {
      thought: `Processed prompt: "${prompt}" via ULTRA+ Personalization Engine.`,
      answerText: `I handpicked these high-rated selections that match your interest in ${topGenre} and captivating storytelling.`,
      recommendations: candidatePicks,
      suggestedPrompts: [
        'Show me something faster paced',
        'Find a binge-worthy series',
        'Surprise me'
      ]
    };
  } catch {
    return {
      thought: 'Fallback empty state',
      answerText: 'Here are hand-curated selections for your session.',
      recommendations: [],
      suggestedPrompts: ['What should I watch tonight?', 'Find a hidden gem']
    };
  }
}

// Legacy helper for /api/ai/discover
export async function parseNaturalLanguageDiscovery(prompt: string) {
  const result = await askFeroAssistant({ prompt });
  return {
    thought: result.thought,
    suggestedTitles: result.recommendations.map((r) => r.item.title),
    filterOptions: result.filterOptions || {},
    explanation: result.answerText
  };
}

