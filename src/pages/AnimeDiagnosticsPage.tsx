// ULTRA+ Development-Only Anime Detection & CineSrc Wave Diagnostics Console
// Strictly gated behind import.meta.env.DEV — never exposed in production user builds.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldAlert,
  ArrowLeft,
  Sparkles,
  Server,
  Clock,
  ExternalLink
} from 'lucide-react';
import type {
  AnimeDiagnosticEntry,
  AnimeDetectionResult,
  ContentItem
} from '../types/index';
import { api } from '../services/api';
import {
  animeDetectionService,
  shouldPrioritizeCineSrcWave,
  type AnimeDetectionInput
} from '../services/anime/animeDetectionService';
import {
  anilistMappingService,
  type AniListMappingResolution
} from '../services/anime/anilistMappingService';
import { useAnimeOverrideTick } from '../hooks/useAnimeDetection';
import { buildMovieUrl, buildEpisodeUrl } from '../services/playback/playbackService';
import { VIDY_DEFAULT_ACCENT_COLOR } from '../services/playback/VidyProvider';
import { CineSRCProgressAdapter } from '../services/playback/CineSRCProgressAdapter';
import {
  AnimeCineSrcSessionTracker,
  CINESRC_STAGE_TIMEOUT_MS,
  CINESRC_REMAINING_TIMEOUT_MS,
  resolveCineSrcPriorityParamForStage
} from '../services/playback/animeCineSrcFallback';
import type { AnimeCineSrcStage, AnimeServerStepDiagnostic } from '../types/index';
import { SECURE_SANDBOX_TOKENS, STANDARD_PERMISSIONS_POLICY } from '../services/playback/providerRegistry';

interface TestFixtureSpec {
  key: string;
  label: string;
  category: AnimeDiagnosticEntry['category'];
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  expectedClassification: 'anime' | 'non_anime' | 'uncertain';
  syntheticInput?: AnimeDetectionInput;
}

const DIAGNOSTIC_FIXTURES: TestFixtureSpec[] = [
  // Required 10 Anime Test Titles
  { key: 'tv:1429', label: 'Attack on Titan', category: 'anime_tv', tmdbId: 1429, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'tv:85937', label: 'Demon Slayer', category: 'anime_tv', tmdbId: 85937, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'tv:95479', label: 'Jujutsu Kaisen', category: 'anime_tv', tmdbId: 95479, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'tv:13916', label: 'Death Note', category: 'anime_tv', tmdbId: 13916, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'tv:31911', label: 'Fullmetal Alchemist: Brotherhood', category: 'anime_tv', tmdbId: 31911, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'tv:63926', label: 'One-Punch Man', category: 'anime_tv', tmdbId: 63926, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'tv:114410', label: 'Chainsaw Man', category: 'anime_tv', tmdbId: 114410, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'tv:120089', label: 'SPY x FAMILY', category: 'anime_tv', tmdbId: 120089, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'anime' },
  { key: 'movie:372058', label: 'Your Name', category: 'anime_movie', tmdbId: 372058, mediaType: 'movie', expectedClassification: 'anime' },
  { key: 'movie:129', label: 'Spirited Away', category: 'anime_movie', tmdbId: 129, mediaType: 'movie', expectedClassification: 'anime' },

  // Ordinary Movie Controls (including live-action Japanese films)
  { key: 'movie:693134', label: 'Dune: Part Two (Ordinary Movie)', category: 'ordinary_movie', tmdbId: 693134, mediaType: 'movie', expectedClassification: 'non_anime' },
  { key: 'movie:940721', label: 'Godzilla Minus One (JP Live-Action)', category: 'ordinary_movie', tmdbId: 940721, mediaType: 'movie', expectedClassification: 'non_anime' },
  { key: 'movie:976893', label: 'Perfect Days (JP Live-Action)', category: 'ordinary_movie', tmdbId: 976893, mediaType: 'movie', expectedClassification: 'non_anime' },

  // Ordinary TV Controls (including live-action Japanese TV)
  { key: 'tv:1396', label: 'Breaking Bad (Ordinary TV)', category: 'ordinary_tv', tmdbId: 1396, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'non_anime' },
  { key: 'tv:110316', label: 'Alice in Borderland (JP Live-Action TV)', category: 'ordinary_tv', tmdbId: 110316, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'non_anime' },

  // Western Animation Controls
  { key: 'tv:95557', label: 'INVINCIBLE (Western Animation TV)', category: 'western_animation', tmdbId: 95557, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'non_anime' },
  { key: 'movie:150540', label: 'Inside Out (Western Animation Film)', category: 'western_animation', tmdbId: 150540, mediaType: 'movie', expectedClassification: 'non_anime' },
  { key: 'tv:60625', label: 'Rick and Morty (Western Animation TV)', category: 'western_animation', tmdbId: 60625, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'non_anime' },
  { key: 'tv:202555', label: 'Scavengers Reign (Western Animation TV)', category: 'western_animation', tmdbId: 202555, mediaType: 'tv', seasonNumber: 1, episodeNumber: 1, expectedClassification: 'non_anime' },

  // Uncertain / Incomplete Metadata Controls
  {
    key: 'uncertain:anim-only',
    label: 'Uncertain Control (Animation Genre Only)',
    category: 'uncertain_control',
    tmdbId: 999001,
    mediaType: 'movie',
    expectedClassification: 'uncertain',
    syntheticInput: {
      tmdbId: 999001,
      type: 'movie',
      title: 'Ambiguous Animated Title',
      genres: [{ id: 16, name: 'Animation' }],
      genreIds: [16]
    }
  },
  {
    key: 'uncertain:ja-only',
    label: 'Uncertain Control (JP/ja Missing Genres)',
    category: 'uncertain_control',
    tmdbId: 999002,
    mediaType: 'tv',
    expectedClassification: 'uncertain',
    syntheticInput: {
      tmdbId: 999002,
      type: 'tv',
      title: 'Ambiguous Japanese Title',
      originalLanguage: 'ja',
      originCountry: ['JP'],
      genres: [],
      genreIds: []
    }
  }
];

function computeEntryUrl(spec: TestFixtureSpec, detection: AnimeDetectionResult): { embedUrl: string | null; waveEnabled: boolean } {
  if (spec.category === 'uncertain_control') {
    return { embedUrl: null, waveEnabled: false };
  }
  const waveEnabled = shouldPrioritizeCineSrcWave(detection);
  const provider =
    spec.mediaType === 'tv'
      ? 'cinesrc'
      : waveEnabled
      ? 'cinesrc'
      : 'cinezo';

  if (provider !== 'cinesrc') {
    // Non-anime movies stay on Cinezo by default; CineSrc Wave is disabled
    return {
      embedUrl: buildMovieUrl('cinezo', spec.tmdbId, undefined, { autoPlay: false }),
      waveEnabled: false
    };
  }

  const embedUrl =
    spec.mediaType === 'movie'
      ? buildMovieUrl('cinesrc', spec.tmdbId, undefined, {
          autoPlay: false,
          disableContinuePrompt: true,
          prioritizeServer: waveEnabled ? 'wave' : undefined
        })
      : buildEpisodeUrl('cinesrc', spec.tmdbId, spec.seasonNumber || 1, spec.episodeNumber || 1, undefined, {
          autoPlay: false,
          autoNext: false,
          disableContinuePrompt: true,
          prioritizeServer: waveEnabled ? 'wave' : undefined
        });

  return { embedUrl, waveEnabled };
}

export const AnimeDiagnosticsPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  if (!import.meta.env.DEV) {
    return null;
  }

  const overrideTick = useAnimeOverrideTick();
  const [entries, setEntries] = useState<AnimeDiagnosticEntry[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [activeProbeKey, setActiveProbeKey] = useState<string | null>(null);
  const [probeUrl, setProbeUrl] = useState<string | null>(null);
  const [probeSpec, setProbeSpec] = useState<TestFixtureSpec | null>(null);
  const [probeStage, setProbeStage] = useState<AnimeCineSrcStage>('wave');
  const [isBatchProbing, setIsBatchProbing] = useState(false);
  const [vidyMappings, setVidyMappings] = useState<Record<string, AniListMappingResolution>>({});
  const [isResolvingVidy, setIsResolvingVidy] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const adapterRef = useRef<CineSRCProgressAdapter | null>(null);
  const trackerRef = useRef<AnimeCineSrcSessionTracker | null>(null);
  const probeStartRef = useRef<number>(0);
  const itemsCacheRef = useRef<Map<string, ContentItem | AnimeDetectionInput>>(new Map());

  const runDetectionSuite = useCallback(async () => {
    setIsEvaluating(true);
    const results: AnimeDiagnosticEntry[] = await Promise.all(
      DIAGNOSTIC_FIXTURES.map(async (spec) => {
        try {
          let input: AnimeDetectionInput | ContentItem;
          if (spec.syntheticInput) {
            input = spec.syntheticInput;
          } else if (itemsCacheRef.current.has(spec.key)) {
            input = itemsCacheRef.current.get(spec.key)!;
          } else {
            const fetched =
              spec.mediaType === 'movie'
                ? await api.getMovieDetails(spec.tmdbId)
                : await api.getTVDetails(spec.tmdbId);
            input = fetched;
            itemsCacheRef.current.set(spec.key, fetched);
          }

          const detection = animeDetectionService.detectFromItem(input);
          const { embedUrl, waveEnabled } = computeEntryUrl(spec, detection);

          return {
            key: spec.key,
            label: spec.label,
            category: spec.category,
            tmdbId: spec.tmdbId,
            mediaType: spec.mediaType,
            seasonNumber: spec.seasonNumber,
            episodeNumber: spec.episodeNumber,
            title: ('title' in input && input.title) ? input.title : spec.label,
            detection,
            wavePrioritisationEnabled: waveEnabled,
            embedUrl,
            selectedCineSrcServer: 'unavailable',
            playerLoadingStatus: 'idle',
            playbackStatus: 'untested',
            error: null,
            loadingDurationMs: null,
            observedEvents: [],
            sessionDiagnostics: null
          };
        } catch (err: any) {
          return {
            key: spec.key,
            label: spec.label,
            category: spec.category,
            tmdbId: spec.tmdbId,
            mediaType: spec.mediaType,
            seasonNumber: spec.seasonNumber,
            episodeNumber: spec.episodeNumber,
            title: spec.label,
            detection: null,
            wavePrioritisationEnabled: false,
            embedUrl: null,
            selectedCineSrcServer: 'unavailable',
            playerLoadingStatus: 'error',
            playbackStatus: 'error',
            error: err?.message || 'Metadata fetch failed',
            loadingDurationMs: null,
            observedEvents: [],
            sessionDiagnostics: null
          };
        }
      })
    );
    setEntries(results);
    setIsEvaluating(false);
  }, []);

  const runVidyAniListSuite = useCallback(async () => {
    setIsResolvingVidy(true);
    const nextMap: Record<string, AniListMappingResolution> = {};
    for (const spec of DIAGNOSTIC_FIXTURES) {
      if (spec.category !== 'anime_tv' && spec.category !== 'anime_movie') continue;
      const cachedItem = itemsCacheRef.current.get(spec.key) as ContentItem | undefined;
      if (!cachedItem) continue;
      const detection = animeDetectionService.detectFromItem(cachedItem);
      if (detection.classification !== 'anime') continue;
      const resolution = await anilistMappingService.resolveAniListId({
        tmdbId: spec.tmdbId,
        type: spec.mediaType,
        title: cachedItem.title || spec.label,
        originalTitle: cachedItem.originalTitle,
        releaseDate: cachedItem.releaseDate,
        seasonNumber: spec.seasonNumber,
        episodeNumber: spec.episodeNumber,
        isConfirmedAnime: true
      });
      nextMap[spec.key] = resolution;
    }
    setVidyMappings(nextMap);
    setIsResolvingVidy(false);
  }, []);

  useEffect(() => {
    void runDetectionSuite().then(() => runVidyAniListSuite());
  }, [runDetectionSuite, runVidyAniListSuite]);

  // Re-evaluate entries immediately when manual overrides change
  useEffect(() => {
    if (overrideTick === 0) return;
    setEntries((prev) =>
      prev.map((entry) => {
        const spec = DIAGNOSTIC_FIXTURES.find((f) => f.key === entry.key);
        const cachedInput = itemsCacheRef.current.get(entry.key) || spec?.syntheticInput;
        if (!spec || !cachedInput) return entry;
        const detection = animeDetectionService.detectFromItem(cachedInput);
        const { embedUrl, waveEnabled } = computeEntryUrl(spec, detection);
        return {
          ...entry,
          detection,
          wavePrioritisationEnabled: waveEnabled,
          embedUrl
        };
      })
    );
  }, [overrideTick]);

  const updateEntry = useCallback((key: string, patch: Partial<AnimeDiagnosticEntry> | ((curr: AnimeDiagnosticEntry) => Partial<AnimeDiagnosticEntry>)) => {
    setEntries((prev) =>
      prev.map((e) => {
        if (e.key !== key) return e;
        const resolved = typeof patch === 'function' ? patch(e) : patch;
        return { ...e, ...resolved };
      })
    );
  }, []);

  const buildStageProbeUrl = useCallback(
    (spec: TestFixtureSpec, waveEnabled: boolean, stage: AnimeCineSrcStage): string => {
      const prioritizeServer = waveEnabled ? resolveCineSrcPriorityParamForStage(stage) : undefined;
      return spec.mediaType === 'movie'
        ? buildMovieUrl('cinesrc', spec.tmdbId, undefined, {
            autoPlay: true,
            disableContinuePrompt: true,
            prioritizeServer
          })
        : buildEpisodeUrl('cinesrc', spec.tmdbId, spec.seasonNumber || 1, spec.episodeNumber || 1, undefined, {
            autoPlay: true,
            autoNext: false,
            disableContinuePrompt: true,
            prioritizeServer
          });
    },
    []
  );

  const stopProbe = useCallback(() => {
    adapterRef.current?.destroy();
    adapterRef.current = null;
    trackerRef.current = null;
    setActiveProbeKey(null);
    setProbeUrl(null);
    setProbeSpec(null);
  }, []);

  const startProbe = useCallback(
    (entry: AnimeDiagnosticEntry) => {
      const spec = DIAGNOSTIC_FIXTURES.find((f) => f.key === entry.key);
      if (!spec || spec.category === 'uncertain_control') return;

      const tracker = new AnimeCineSrcSessionTracker({
        tmdbId: spec.tmdbId,
        mediaType: spec.mediaType,
        seasonNumber: spec.seasonNumber,
        episodeNumber: spec.episodeNumber,
        animeFallbackActive: entry.wavePrioritisationEnabled
      });
      trackerRef.current = tracker;
      const initialSnap = tracker.getSnapshot();
      const initialUrl = buildStageProbeUrl(spec, entry.wavePrioritisationEnabled, initialSnap.activeStage);

      adapterRef.current?.destroy();
      adapterRef.current = null;

      probeStartRef.current = performance.now();
      setProbeStage(initialSnap.activeStage);
      setActiveProbeKey(entry.key);
      setProbeSpec(spec);
      setProbeUrl(initialUrl);

      updateEntry(entry.key, {
        playerLoadingStatus: 'loading',
        playbackStatus: 'untested',
        error: null,
        selectedCineSrcServer: 'unavailable',
        loadingDurationMs: null,
        observedEvents: [],
        sessionDiagnostics: initialSnap
      });
    },
    [buildStageProbeUrl, updateEntry]
  );

  // Attach CineSRCProgressAdapter + Wave -> Orbit -> Aurora -> Remaining fallback to live diagnostic iframe
  useEffect(() => {
    if (!activeProbeKey || !probeSpec || !probeUrl || !iframeRef.current) return;

    const targetKey = activeProbeKey;
    const tracker = trackerRef.current;
    const isAnimeProbe = Boolean(tracker?.getSnapshot().animeFallbackActive);

    const advanceDiagnosticStageIfNeeded = (nextStage: AnimeCineSrcStage) => {
      if (!isAnimeProbe) return;
      setProbeStage(nextStage);
      if (nextStage === 'exhausted') {
        const snap = tracker?.getSnapshot() || null;
        updateEntry(targetKey, {
          playerLoadingStatus: 'error',
          playbackStatus: 'unavailable',
          error: snap?.failureReasons.join(' | ') || 'All CineSrc anime servers failed',
          sessionDiagnostics: snap
        });
        return;
      }
      setProbeUrl(buildStageProbeUrl(probeSpec, true, nextStage));
    };

    const adapter = new CineSRCProgressAdapter({
      tmdbId: probeSpec.tmdbId,
      type: probeSpec.mediaType,
      seasonNumber: probeSpec.seasonNumber,
      episodeNumber: probeSpec.episodeNumber,
      getIframeElement: () => iframeRef.current,
      checkpointIntervalMs: 5000,
      onCheckpoint: () => {},
      onReady: () => {
        tracker?.handleReady();
        const ms = Math.round(performance.now() - probeStartRef.current);
        updateEntry(targetKey, (curr) => ({
          playerLoadingStatus: 'ready',
          loadingDurationMs: curr.loadingDurationMs ?? ms,
          playbackStatus: curr.playbackStatus === 'untested' ? 'unavailable' : curr.playbackStatus,
          observedEvents: Array.from(new Set([...curr.observedEvents, 'cinesrc:ready'])),
          sessionDiagnostics: tracker?.getSnapshot() || curr.sessionDiagnostics
        }));
      },
      onLoadedMetadata: (dur) => {
        tracker?.handleLoadedMetadata(dur);
        const ms = Math.round(performance.now() - probeStartRef.current);
        updateEntry(targetKey, (curr) => ({
          playerLoadingStatus: 'ready',
          loadingDurationMs: curr.loadingDurationMs ?? ms,
          observedEvents: Array.from(new Set([...curr.observedEvents, 'cinesrc:loadedmetadata'])),
          sessionDiagnostics: tracker?.getSnapshot() || curr.sessionDiagnostics
        }));
      },
      onPlay: () => {
        tracker?.handlePlay();
        updateEntry(targetKey, (curr) => ({
          playbackStatus: 'playing',
          observedEvents: Array.from(new Set([...curr.observedEvents, 'cinesrc:play'])),
          sessionDiagnostics: tracker?.getSnapshot() || curr.sessionDiagnostics
        }));
      },
      onTimeUpdate: (pos) => {
        tracker?.handleTimeUpdate(pos);
        const snap = tracker?.getSnapshot();
        if (snap?.playbackConfirmed) {
          updateEntry(targetKey, (curr) => ({
            playbackStatus: 'playing',
            observedEvents: Array.from(new Set([...curr.observedEvents, 'cinesrc:timeupdate'])),
            sessionDiagnostics: snap
          }));
        }
      },
      onSourceUsed: (sourceId) => {
        const res = tracker?.handleSourceUsed(sourceId);
        const snap = tracker?.getSnapshot() || null;
        updateEntry(targetKey, (curr) => ({
          selectedCineSrcServer: snap?.finalServerUsed && snap.finalServerUsed !== 'unavailable' ? snap.finalServerUsed : sourceId || 'unavailable',
          observedEvents: Array.from(new Set([...curr.observedEvents, `cinesrc:sourceused:${sourceId}`])),
          sessionDiagnostics: snap
        }));
        if (res?.shouldAdvance) {
          advanceDiagnosticStageIfNeeded(res.nextStage);
        }
      },
      onError: (msg) => {
        const res = tracker?.handleError(msg);
        const snap = tracker?.getSnapshot() || null;
        updateEntry(targetKey, (curr) => ({
          playerLoadingStatus: res?.shouldAdvance ? 'loading' : 'error',
          playbackStatus: res?.shouldAdvance ? 'untested' : 'error',
          error: snap?.failureReasons.join(' | ') || msg,
          observedEvents: Array.from(new Set([...curr.observedEvents, 'cinesrc:error'])),
          sessionDiagnostics: snap
        }));
        if (res?.shouldAdvance) {
          advanceDiagnosticStageIfNeeded(res.nextStage);
        }
      }
    });

    adapterRef.current = adapter;

    const timeoutMs =
      probeStage === 'remaining' ? CINESRC_REMAINING_TIMEOUT_MS : CINESRC_STAGE_TIMEOUT_MS;
    const timeout = window.setTimeout(() => {
      if (tracker && isAnimeProbe) {
        const res = tracker.handleTimeout(timeoutMs);
        const snap = tracker.getSnapshot();
        updateEntry(targetKey, (curr) => ({
          loadingDurationMs: curr.loadingDurationMs ?? Math.round(performance.now() - probeStartRef.current),
          sessionDiagnostics: snap,
          error: snap.failureReasons.length > 0 ? snap.failureReasons.join(' | ') : curr.error
        }));
        if (res.shouldAdvance) {
          advanceDiagnosticStageIfNeeded(res.nextStage);
          return;
        }
      }
      updateEntry(targetKey, (curr) => {
        if (curr.playerLoadingStatus === 'loading') {
          return {
            playerLoadingStatus: 'loaded',
            playbackStatus: curr.playbackStatus === 'untested' ? 'unavailable' : curr.playbackStatus,
            loadingDurationMs: Math.round(performance.now() - probeStartRef.current),
            error: curr.error || 'CineSrc ready event timed out (cross-origin or provider blocked)'
          };
        }
        return {};
      });
    }, timeoutMs);

    return () => {
      window.clearTimeout(timeout);
      adapter.destroy();
      if (adapterRef.current === adapter) adapterRef.current = null;
    };
  }, [activeProbeKey, probeSpec, probeUrl, probeStage, buildStageProbeUrl, updateEntry]);

  const runBatchProbe = async () => {
    if (isBatchProbing) return;
    setIsBatchProbing(true);
    const eligible = entries.filter((e) => e.category !== 'uncertain_control');
    for (const item of eligible) {
      startProbe(item);
      await new Promise((r) => setTimeout(r, 4500));
    }
    setIsBatchProbing(false);
  };

  const passCount = entries.filter((e) => {
    const spec = DIAGNOSTIC_FIXTURES.find((f) => f.key === e.key);
    if (!spec || !e.detection) return false;
    const expectedWave = spec.expectedClassification === 'anime';
    return e.detection.classification === spec.expectedClassification && e.wavePrioritisationEnabled === expectedWave;
  }).length;

  return (
    <div className="min-h-screen bg-[#07080B] text-slate-100 pt-24 pb-24 px-4 sm:px-8 max-w-[1500px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300">
            <ShieldAlert className="w-4 h-4" />
            <span>Development Diagnostics Only (import.meta.env.DEV)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Anime Detection &amp; CineSrc Priority Diagnostics
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Validates TMDB-based anime classification, strict priority fallback (<code>Wave → Orbit → Aurora → Remaining</code> via <code>prioritize=true&amp;lastserver=...</code>), and confirmed playback telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5" data-tv-zone="anime-diag-actions">
          <button
            onClick={() => onNavigate('/')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to App</span>
          </button>
          <button
            onClick={() => void runDetectionSuite()}
            disabled={isEvaluating}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isEvaluating ? 'animate-spin' : ''}`} />
            <span>Re-run Detection</span>
          </button>
          <button
            onClick={() => void runVidyAniListSuite()}
            disabled={isResolvingVidy || entries.length === 0}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isResolvingVidy ? 'animate-spin' : ''}`} />
            <span>{isResolvingVidy ? 'Resolving AniList...' : 'Verify Vidy AniList IDs'}</span>
          </button>
          <button
            onClick={() => void runBatchProbe()}
            disabled={isBatchProbing || entries.length === 0}
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isBatchProbing ? 'Probing CineSrc...' : 'Probe All on CineSrc'}</span>
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Classification Matrix</div>
          <div className="text-xl font-black text-white mt-1 tabular-nums">
            {passCount} / {entries.length} Passed
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Anime Confirmed (Wave ON)</div>
          <div className="text-xl font-black text-sky-300 mt-1 tabular-nums">
            {entries.filter((e) => e.detection?.classification === 'anime').length} / 10
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Controls Blocked from Wave</div>
          <div className="text-xl font-black text-emerald-300 mt-1 tabular-nums">
            {entries.filter((e) => e.category !== 'anime_tv' && e.category !== 'anime_movie' && !e.wavePrioritisationEnabled).length} / 11
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Wave Reported via sourceused</div>
          <div className="text-xl font-black text-white mt-1 tabular-nums">
            {entries.filter((e) => e.selectedCineSrcServer.toLowerCase() === 'wave').length}
          </div>
        </div>
      </div>

      {/* Live Embedded CineSrc Probe Container */}
      {probeUrl && probeSpec && (
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-sky-500/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <Server className="w-4 h-4 text-sky-300" />
              <span className="font-bold text-white">Live CineSrc Embed Probe: {probeSpec.label}</span>
              <span className="font-mono text-slate-400 break-all">{probeUrl}</span>
            </div>
            <button
              onClick={stopProbe}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Stop Probe
            </button>
          </div>
          <div className="aspect-video max-h-[320px] w-full rounded-xl overflow-hidden bg-black border border-slate-800">
            <iframe
              key={`${activeProbeKey}_${probeUrl}`}
              ref={iframeRef}
              src={probeUrl}
              title={`CineSrc Probe ${probeSpec.label}`}
              className="w-full h-full border-0"
              sandbox={SECURE_SANDBOX_TOKENS}
              allow={STANDARD_PERMISSIONS_POLICY}
              allowFullScreen
              onLoad={() => {
                if (activeProbeKey) {
                  const ms = Math.round(performance.now() - probeStartRef.current);
                  updateEntry(activeProbeKey, (curr) => ({
                    playerLoadingStatus: curr.playerLoadingStatus === 'ready' ? 'ready' : 'loaded',
                    loadingDurationMs: curr.loadingDurationMs ?? ms
                  }));
                }
              }}
            />
          </div>
        </div>
      )}

      {/* Diagnostics Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-x-auto" data-tv-zone="anime-diag-table">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px]">
              <th className="py-3 px-3">Title</th>
              <th className="py-3 px-3">TMDB ID</th>
              <th className="py-3 px-3">Media Type</th>
              <th className="py-3 px-3">Detection</th>
              <th className="py-3 px-3">Confidence</th>
              <th className="py-3 px-3">Priority Policy</th>
              <th className="py-3 px-3">Vidy Route / AniList</th>
              <th className="py-3 px-3">Initial → Final Server</th>
              <th className="py-3 px-3">Wave / Orbit / Aurora</th>
              <th className="py-3 px-3">Playback &amp; Manual</th>
              <th className="py-3 px-3">Duration</th>
              <th className="py-3 px-3">Failure Reasons</th>
              <th className="py-3 px-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {entries.map((entry) => {
              const spec = DIAGNOSTIC_FIXTURES.find((f) => f.key === entry.key);
              const matchesExpected = Boolean(spec && entry.detection?.classification === spec.expectedClassification);
              const isProbingThis = activeProbeKey === entry.key;
              const vidyMap = vidyMappings[entry.key];
              let vidyPreviewUrl: string | null = null;
              if (spec && spec.category !== 'uncertain_control') {
                try {
                  if (entry.detection?.classification === 'anime') {
                    if (vidyMap?.status === 'resolved' && vidyMap.anilistId) {
                      vidyPreviewUrl =
                        spec.mediaType === 'movie'
                          ? buildMovieUrl('vidy', spec.tmdbId, undefined, {
                              autoPlay: false,
                              isAnime: true,
                              anilistId: vidyMap.anilistId,
                              vidyColor: VIDY_DEFAULT_ACCENT_COLOR
                            })
                          : buildEpisodeUrl('vidy', spec.tmdbId, spec.seasonNumber || 1, spec.episodeNumber || 1, undefined, {
                              autoPlay: false,
                              autoNext: true,
                              isAnime: true,
                              anilistId: vidyMap.anilistId,
                              vidyColor: VIDY_DEFAULT_ACCENT_COLOR
                            });
                    }
                  } else {
                    vidyPreviewUrl =
                      spec.mediaType === 'movie'
                        ? buildMovieUrl('vidy', spec.tmdbId, undefined, {
                            autoPlay: false,
                            vidyColor: VIDY_DEFAULT_ACCENT_COLOR
                          })
                        : buildEpisodeUrl('vidy', spec.tmdbId, spec.seasonNumber || 1, spec.episodeNumber || 1, undefined, {
                            autoPlay: false,
                            autoNext: true,
                            vidyColor: VIDY_DEFAULT_ACCENT_COLOR
                          });
                  }
                } catch {
                  vidyPreviewUrl = null;
                }
              }

              return (
                <tr key={entry.key} className="hover:bg-slate-800/30 align-top">
                  <td className="py-3 px-3 font-bold text-white min-w-[170px]">
                    <div className="flex items-center gap-1.5">
                      {matchesExpected ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      )}
                      <span>{entry.title}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 font-normal mt-0.5">{entry.category}</div>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-300">{entry.tmdbId}</td>
                  <td className="py-3 px-3 uppercase font-mono text-slate-300">{entry.mediaType}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                        entry.detection?.classification === 'anime'
                          ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                          : entry.detection?.classification === 'non_anime'
                          ? 'bg-slate-800 text-slate-300 border border-slate-700'
                          : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                      }`}
                    >
                      {entry.detection?.classification || 'error'}
                      {entry.detection?.isManualOverride && ' (Override)'}
                    </span>
                  </td>
                  <td className="py-3 px-3 uppercase font-mono text-slate-200">
                    {entry.detection ? `${entry.detection.confidence} (${entry.detection.score})` : 'n/a'}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`font-bold ${
                        entry.wavePrioritisationEnabled ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {entry.wavePrioritisationEnabled ? 'Wave→Orbit→Aurora' : 'Standard (Off)'}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-[10px] max-w-[220px]">
                    {entry.detection?.classification === 'anime' ? (
                      vidyMap?.status === 'resolved' && vidyMap.anilistId ? (
                        <div className="space-y-0.5">
                          <div className="text-emerald-300 font-bold">
                            AniList #{vidyMap.anilistId} {vidyMap.fromCache ? '(Cache)' : ''}
                          </div>
                          <div className="text-slate-400 truncate" title={vidyPreviewUrl || ''}>
                            /anime/{vidyMap.anilistId}/{entry.episodeNumber || 1}
                          </div>
                        </div>
                      ) : vidyMap?.status === 'unresolved' ? (
                        <span className="text-red-300">Unresolved ({vidyMap.failureReason})</span>
                      ) : (
                        <span className="text-slate-500">Pending AniList check...</span>
                      )
                    ) : vidyPreviewUrl ? (
                      <div className="text-slate-400">
                        {entry.mediaType === 'movie'
                          ? `/movie/${entry.tmdbId}`
                          : `/tv/${entry.tmdbId}/${entry.seasonNumber || 1}/${entry.episodeNumber || 1}`}
                      </div>
                    ) : (
                      <span className="text-slate-500">Blocked / Uncertain</span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono">
                    <div className="text-slate-300">
                      <span className="text-slate-500">init:</span>{' '}
                      {entry.sessionDiagnostics?.initialServerAttempted || (entry.wavePrioritisationEnabled ? 'wave' : 'default')}
                    </div>
                    <div
                      className={
                        entry.selectedCineSrcServer.toLowerCase() === 'wave'
                          ? 'text-emerald-300 font-bold'
                          : entry.selectedCineSrcServer.toLowerCase() === 'orbit' || entry.selectedCineSrcServer.toLowerCase() === 'aurora'
                          ? 'text-sky-300 font-bold'
                          : 'text-slate-400'
                      }
                    >
                      <span className="text-slate-500 font-normal">final:</span> {entry.selectedCineSrcServer}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[10px] space-y-0.5 min-w-[175px]">
                    {entry.sessionDiagnostics ? (
                      <>
                        {(['waveResult', 'orbitResult', 'auroraResult'] as const).map((field) => {
                          const step: AnimeServerStepDiagnostic = entry.sessionDiagnostics![field];
                          return (
                            <div key={field} className="flex items-center justify-between gap-2">
                              <span className="text-slate-400">{step.label}:</span>
                              <span
                                className={
                                  step.status === 'playing'
                                    ? 'text-emerald-400 font-bold'
                                    : step.status === 'failed' || step.status === 'unavailable'
                                    ? 'text-red-300'
                                    : step.status === 'attempting' || step.status === 'loaded_unconfirmed' || step.status === 'metadata_ready'
                                    ? 'text-sky-300'
                                    : 'text-slate-500'
                                }
                              >
                                {step.status}
                              </span>
                            </div>
                          );
                        })}
                      </>
                    ) : (
                      <span className="text-slate-500">untested</span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono text-[10px] space-y-0.5">
                    <div className="text-slate-200">{entry.playerLoadingStatus}</div>
                    <div className={entry.playbackStatus === 'playing' ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                      {entry.playbackStatus}
                    </div>
                    <div className="text-slate-500">
                      manual: {entry.sessionDiagnostics?.userManuallyChangedServer ? 'yes' : 'no'}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-300 whitespace-nowrap">
                    {entry.loadingDurationMs !== null ? `${entry.loadingDurationMs} ms` : '—'}
                  </td>
                  <td className="py-3 px-3 text-red-300 max-w-[200px]">
                    {entry.error ? <span className="line-clamp-3">{entry.error}</span> : <span className="text-slate-600">None</span>}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="flex flex-col gap-1.5">
                      {entry.category !== 'uncertain_control' && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => startProbe(entry)}
                            className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                              isProbingThis
                                ? 'bg-sky-400 text-black'
                                : 'bg-white/15 hover:bg-white/25 text-white'
                            }`}
                          >
                            {isProbingThis ? 'Probing...' : 'Probe CineSrc'}
                          </button>
                          <button
                            onClick={() =>
                              onNavigate(
                                entry.mediaType === 'tv'
                                  ? `/watch/tv/${entry.tmdbId}/${entry.seasonNumber || 1}/${entry.episodeNumber || 1}`
                                  : `/watch/movie/${entry.tmdbId}`
                              )
                            }
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                            title="Open in WatchPage"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() =>
                              onNavigate(
                                entry.mediaType === 'tv'
                                  ? `/watch/tv/${entry.tmdbId}/${entry.seasonNumber || 1}/${entry.episodeNumber || 1}?provider=vidy`
                                  : `/watch/movie/${entry.tmdbId}?provider=vidy`
                              )
                            }
                            className="px-1.5 py-0.5 rounded bg-emerald-900/70 hover:bg-emerald-800 text-[9px] font-bold text-emerald-200 cursor-pointer"
                            title="Open on Vidy in WatchPage"
                          >
                            Vidy
                          </button>
                        </div>
                      )}
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => animeDetectionService.clearManualOverride(entry.mediaType, entry.tmdbId)}
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] font-bold text-slate-300 cursor-pointer"
                        >
                          Auto
                        </button>
                        <button
                          onClick={() => animeDetectionService.setManualOverride(entry.mediaType, entry.tmdbId, 'anime', 'Dev diagnostic override')}
                          className="px-1.5 py-0.5 rounded bg-sky-900/70 hover:bg-sky-800 text-[9px] font-bold text-sky-200 cursor-pointer"
                        >
                          +Anime
                        </button>
                        <button
                          onClick={() => animeDetectionService.setManualOverride(entry.mediaType, entry.tmdbId, 'non_anime', 'Dev diagnostic override')}
                          className="px-1.5 py-0.5 rounded bg-amber-900/70 hover:bg-amber-800 text-[9px] font-bold text-amber-200 cursor-pointer"
                        >
                          +Non
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
