// ULTRA+ Security & Session Store Management

import { SecuritySession, SecurityEventLog, UserSecurityPreferences } from '../../src/types/index';

class SessionStore {
  private sessions = new Map<string, SecuritySession[]>(); // key: userId
  private securityLogs: SecurityEventLog[] = [];
  private preferences = new Map<string, UserSecurityPreferences>(); // key: userId

  // Initialize or record session
  registerSession(userId: string, reqInfo: { ip?: string; userAgent?: string; deviceType?: 'desktop' | 'mobile' | 'tablet' | 'tv' }): SecuritySession {
    const existing = this.sessions.get(userId) || [];
    
    // Parse user agent
    const ua = reqInfo.userAgent || 'Web Browser';
    let deviceName = 'Chrome Web Browser';
    let browser = 'Chrome';
    let os = 'Linux / macOS';

    if (ua.includes('iPhone')) {
      deviceName = 'Apple iPhone';
      browser = 'Safari';
      os = 'iOS';
    } else if (ua.includes('Android')) {
      deviceName = 'Android Device';
      browser = 'Chrome Mobile';
      os = 'Android';
    } else if (ua.includes('iPad')) {
      deviceName = 'Apple iPad';
      browser = 'Safari';
      os = 'iPadOS';
    } else if (ua.includes('Macintosh')) {
      deviceName = 'MacBook / iMac';
      browser = 'Chrome / Safari';
      os = 'macOS';
    } else if (ua.includes('Windows')) {
      deviceName = 'Windows PC';
      browser = 'Edge / Chrome';
      os = 'Windows 11';
    }

    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newSession: SecuritySession = {
      id: sessionId,
      userId,
      deviceName,
      deviceType: reqInfo.deviceType || (ua.includes('Mobile') ? 'mobile' : 'desktop'),
      browser,
      os,
      ipAddress: reqInfo.ip || '127.0.0.1 (Cloud Sandbox)',
      location: 'United States (Encrypted CDN)',
      lastActiveAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      isCurrent: true,
      status: 'active'
    };

    // Mark previous current session as non-current
    const updatedSessions = existing.map((s) => ({ ...s, isCurrent: false }));
    updatedSessions.unshift(newSession);

    // Retain up to 10 sessions per user
    this.sessions.set(userId, updatedSessions.slice(0, 10));

    this.logSecurityEvent({
      userId,
      userEmail: 'active_user',
      eventType: 'signin',
      severity: 'low',
      details: `New active session created on ${deviceName} (${os})`,
      ipAddress: newSession.ipAddress,
      location: newSession.location
    });

    return newSession;
  }

  getSessions(userId: string): SecuritySession[] {
    const userSessions = this.sessions.get(userId) || [];
    if (userSessions.length === 0) {
      // Seed initial default current session if none
      const seeded = this.registerSession(userId, {});
      return [seeded];
    }
    return userSessions.filter((s) => s.status === 'active');
  }

  revokeSession(userId: string, sessionId: string): boolean {
    const userSessions = this.sessions.get(userId) || [];
    const session = userSessions.find((s) => s.id === sessionId);
    if (!session) return false;

    session.status = 'revoked';
    this.sessions.set(userId, userSessions);

    this.logSecurityEvent({
      userId,
      userEmail: 'user',
      eventType: 'session_revoked',
      severity: 'medium',
      details: `Terminated active session (${session.deviceName})`,
      ipAddress: session.ipAddress
    });

    return true;
  }

  revokeAllOtherSessions(userId: string, currentSessionId?: string): number {
    const userSessions = this.sessions.get(userId) || [];
    let revokedCount = 0;

    const updated = userSessions.map((s) => {
      if (s.id !== currentSessionId && s.status === 'active') {
        revokedCount++;
        return { ...s, status: 'revoked' as const };
      }
      return s;
    });

    this.sessions.set(userId, updated);

    this.logSecurityEvent({
      userId,
      userEmail: 'user',
      eventType: 'session_revoked',
      severity: 'high',
      details: `Signed out ${revokedCount} other active device sessions`,
    });

    return revokedCount;
  }

  // SECURITY EVENT LOGGING
  logSecurityEvent(event: Omit<SecurityEventLog, 'id' | 'timestamp'>): SecurityEventLog {
    const logItem: SecurityEventLog = {
      ...event,
      id: `sec_log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString()
    };
    this.securityLogs.unshift(logItem);
    if (this.securityLogs.length > 200) this.securityLogs.pop();
    return logItem;
  }

  getSecurityLogs(userId?: string): SecurityEventLog[] {
    if (!userId) return [...this.securityLogs];
    return this.securityLogs.filter((l) => l.userId === userId);
  }

  // USER SECURITY PREFERENCES
  getPreferences(userId: string): UserSecurityPreferences {
    if (!this.preferences.has(userId)) {
      const defaults: UserSecurityPreferences = {
        emailNotifications: true,
        productUpdates: true,
        recommendations: true,
        watchPartyInvites: true,
        newEpisodes: true,
        availabilityAlerts: true,
        feroAlerts: true,
        systemNotices: true,
        securityAlerts: true, // Mandatory
        twoFactorEnabled: false
      };
      this.preferences.set(userId, defaults);
    }
    return this.preferences.get(userId)!;
  }

  updatePreferences(userId: string, updates: Partial<UserSecurityPreferences>): UserSecurityPreferences {
    const current = this.getPreferences(userId);
    const updated: UserSecurityPreferences = {
      ...current,
      ...updates,
      securityAlerts: true // Always enforce mandatory security alerts
    };
    this.preferences.set(userId, updated);
    return updated;
  }
}

export const sessionStore = new SessionStore();
