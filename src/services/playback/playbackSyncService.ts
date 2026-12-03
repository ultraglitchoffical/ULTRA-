// ULTRA+ Playback Sync 2.0 & Verified Watch Time Tracker
// Multi-device progress synchronization, conflict resolution, accurate active watch time tracking, and checkpoint telemetry

import { PlaybackSyncEvent, WatchProgress } from '../../types/index';

interface ActiveSessionState {
  sessionId: string;
  profileId: string;
  contentId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  seasonNumber?: number;
  episodeNumber?: number;
  durationSeconds: number;
  currentPositionSeconds: number;
  isPlaying: boolean;
  activePlaybackSeconds: number; // Only ticks while actively playing & tab active
  lastCheckpointTimestamp: number;
  deviceId: string;
}

class PlaybackSyncService {
  private activeSessions: Map<string, ActiveSessionState> = new Map();
  private deviceId: string = '';

  constructor() {
    this.deviceId = this.getOrCreateDeviceId();
  }

  private getOrCreateDeviceId(): string {
    let id = localStorage.getItem('ultra_device_id');
    if (!id) {
      id = `dev_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      localStorage.setItem('ultra_device_id', id);
    }
    return id;
  }

  public getDeviceId(): string {
    return this.deviceId;
  }

  /**
   * Start or resume a playback tracking session
   */
  public startPlaybackSession(params: {
    profileId: string;
    contentId: number;
    mediaType: 'movie' | 'tv';
    title: string;
    durationSeconds: number;
    initialPositionSeconds?: number;
    seasonNumber?: number;
    episodeNumber?: number;
  }): string {
    const sessionId = `ps_${params.contentId}_${params.profileId}_${Date.now()}`;
    const initialPos = params.initialPositionSeconds || 0;

    const sessionState: ActiveSessionState = {
      sessionId,
      profileId: params.profileId,
      contentId: params.contentId,
      mediaType: params.mediaType,
      title: params.title,
      seasonNumber: params.seasonNumber,
      episodeNumber: params.episodeNumber,
      durationSeconds: Math.max(params.durationSeconds, 1),
      currentPositionSeconds: initialPos,
      isPlaying: true,
      activePlaybackSeconds: 0,
      lastCheckpointTimestamp: Date.now(),
      deviceId: this.deviceId
    };

    this.activeSessions.set(sessionId, sessionState);

    // Emit initial PLAY event
    this.recordEvent({
      profileId: params.profileId,
      contentId: params.contentId,
      mediaType: params.mediaType,
      title: params.title,
      seasonNumber: params.seasonNumber,
      episodeNumber: params.episodeNumber,
      playbackPosition: initialPos,
      duration: params.durationSeconds,
      percentageWatched: Math.min(100, Math.round((initialPos / (params.durationSeconds || 1)) * 100)),
      eventType: params.mediaType === 'tv' ? 'EPISODE_START' : 'PLAY',
      sessionId
    });

    return sessionId;
  }

  /**
   * Tick active playback time (called by video element or periodic interval when playing)
   */
  public updateProgress(
    sessionId: string,
    currentPositionSeconds: number,
    isPlaying: boolean = true
  ): WatchProgress | null {
    const session = this.activeSessions.get(sessionId);
    if (!session) return null;

    const now = Date.now();
    const timeDeltaSeconds = (now - session.lastCheckpointTimestamp) / 1000;
    session.lastCheckpointTimestamp = now;

    // Only count active watch time if actually playing and window is focused
    if (isPlaying && !document.hidden && timeDeltaSeconds > 0 && timeDeltaSeconds < 30) {
      session.activePlaybackSeconds += timeDeltaSeconds;
    }

    session.currentPositionSeconds = currentPositionSeconds;
    session.isPlaying = isPlaying;

    const percentage = Math.min(
      100,
      Math.max(0, Math.round((currentPositionSeconds / (session.durationSeconds || 1)) * 100))
    );
    const completed = percentage >= 90;

    const progress: WatchProgress = {
      contentId: session.contentId,
      tmdbId: session.contentId,
      type: session.mediaType,
      title: session.title,
      posterPath: null,
      backdropPath: null,
      seasonNumber: session.seasonNumber,
      episodeNumber: session.episodeNumber,
      currentTime: Math.round(currentPositionSeconds),
      duration: Math.round(session.durationSeconds),
      percentage,
      updatedAt: new Date().toISOString(),
      completed
    };

    return progress;
  }

  /**
   * End a playback session and return total verified watch time in seconds
   */
  public endPlaybackSession(sessionId: string): number {
    const session = this.activeSessions.get(sessionId);
    if (!session) return 0;

    const verifiedWatchTime = Math.round(session.activePlaybackSeconds);

    this.recordEvent({
      profileId: session.profileId,
      contentId: session.contentId,
      mediaType: session.mediaType,
      title: session.title,
      seasonNumber: session.seasonNumber,
      episodeNumber: session.episodeNumber,
      playbackPosition: Math.round(session.currentPositionSeconds),
      duration: Math.round(session.durationSeconds),
      percentageWatched: Math.min(
        100,
        Math.round((session.currentPositionSeconds / (session.durationSeconds || 1)) * 100)
      ),
      eventType: session.currentPositionSeconds >= session.durationSeconds * 0.9 ? 'COMPLETE' : 'STOP',
      sessionId
    });

    this.activeSessions.delete(sessionId);
    return verifiedWatchTime;
  }

  /**
   * Resolve multi-device conflict (chooses progress with newest timestamp)
   */
  public resolveConflict(existing: WatchProgress, incoming: WatchProgress): WatchProgress {
    const existingTime = new Date(existing.updatedAt).getTime();
    const incomingTime = new Date(incoming.updatedAt).getTime();

    if (incomingTime >= existingTime) {
      return incoming;
    }
    return existing;
  }

  private recordEvent(params: {
    profileId: string;
    contentId: number;
    mediaType: 'movie' | 'tv';
    title: string;
    seasonNumber?: number;
    episodeNumber?: number;
    playbackPosition: number;
    duration: number;
    percentageWatched: number;
    eventType: PlaybackSyncEvent['eventType'];
    sessionId: string;
  }) {
    const event: PlaybackSyncEvent = {
      id: `pse_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      profileId: params.profileId,
      contentId: params.contentId,
      mediaType: params.mediaType,
      title: params.title,
      seasonNumber: params.seasonNumber,
      episodeNumber: params.episodeNumber,
      playbackPosition: params.playbackPosition,
      duration: params.duration,
      percentageWatched: params.percentageWatched,
      eventType: params.eventType,
      timestamp: new Date().toISOString(),
      deviceId: this.deviceId,
      sessionId: params.sessionId
    };

    // Store recent events in local storage for analytics & Fero
    try {
      const stored = localStorage.getItem(`ultra_sync_events_${params.profileId}`);
      const events: PlaybackSyncEvent[] = stored ? JSON.parse(stored) : [];
      events.unshift(event);
      // Keep last 100 events
      localStorage.setItem(
        `ultra_sync_events_${params.profileId}`,
        JSON.stringify(events.slice(0, 100))
      );
    } catch {
      // Storage fallback
    }
  }
}

export const playbackSyncService = new PlaybackSyncService();
