// ULTRA+ Operational Notification & Admin Audit Log Store

import { AdminAuditLog, SystemNotification } from '../../src/types/index';
import { TEMPORARY_AD_ANNOUNCEMENT } from '../../src/config/temporaryAdCampaign';

class AdminMessageStore {
  private auditLogs: AdminAuditLog[] = [];
  private userNotifications = new Map<string, SystemNotification[]>(); // key: userId or 'global'

  constructor() {
    this.logAudit({
      adminEmail: 'victoradesina418@gmail.com',
      action: 'SYSTEM_BOOTSTRAP',
      targetType: 'system',
      details: 'ULTRA+ Operational Notification & Security Audit System initialized',
      severity: 'low'
    });
    this.seedOfficialAnnouncements();
  }

  private seedOfficialAnnouncements(): void {
    const existing = this.userNotifications.get('global') || [];
    if (existing.some((n) => n.id === TEMPORARY_AD_ANNOUNCEMENT.id)) return;
    const entry: SystemNotification = {
      id: TEMPORARY_AD_ANNOUNCEMENT.id,
      type: 'info',
      category: 'important',
      title: TEMPORARY_AD_ANNOUNCEMENT.title,
      message: TEMPORARY_AD_ANNOUNCEMENT.summary,
      isRead: false,
      timestamp: TEMPORARY_AD_ANNOUNCEMENT.publishedAt,
      actionLabel: TEMPORARY_AD_ANNOUNCEMENT.actionLabel,
      actionLink: TEMPORARY_AD_ANNOUNCEMENT.actionLink,
      priority: 'high',
      expiresAt: TEMPORARY_AD_ANNOUNCEMENT.expiresAt
    };
    this.userNotifications.set('global', [entry, ...existing]);
  }

  // USER NOTIFICATIONS QUERY & MANAGEMENT
  addUserNotification(userId: string, notification: Omit<SystemNotification, 'id' | 'timestamp' | 'isRead'>): SystemNotification {
    const entry: SystemNotification = {
      ...notification,
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      isRead: false,
      timestamp: new Date().toISOString()
    };
    const existing = this.userNotifications.get(userId) || [];
    existing.unshift(entry);
    this.userNotifications.set(userId, existing.slice(0, 100));
    return entry;
  }

  getUserNotifications(userId: string = 'default'): SystemNotification[] {
    const globalNotifs = this.userNotifications.get('global') || [];
    const personalNotifs = this.userNotifications.get(userId) || [];

    const map = new Map<string, SystemNotification>();
    for (const n of [...personalNotifs, ...globalNotifs]) {
      if (!map.has(n.id)) {
        map.set(n.id, n);
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  markNotificationRead(notificationId: string, userId: string = 'default'): boolean {
    let found = false;
    const updateList = (list: SystemNotification[]) =>
      list.map((n) => {
        if (n.id === notificationId) {
          found = true;
          return { ...n, isRead: true };
        }
        return n;
      });

    if (this.userNotifications.has('global')) {
      this.userNotifications.set('global', updateList(this.userNotifications.get('global')!));
    }
    if (this.userNotifications.has(userId)) {
      this.userNotifications.set(userId, updateList(this.userNotifications.get(userId)!));
    }

    return found;
  }

  markAllNotificationsRead(userId: string = 'default'): void {
    const markAll = (list: SystemNotification[]) => list.map((n) => ({ ...n, isRead: true }));

    if (this.userNotifications.has('global')) {
      this.userNotifications.set('global', markAll(this.userNotifications.get('global')!));
    }
    if (this.userNotifications.has(userId)) {
      this.userNotifications.set(userId, markAll(this.userNotifications.get(userId)!));
    }
  }

  deleteNotification(notificationId: string, userId: string = 'default'): boolean {
    let deleted = false;
    const filterList = (list: SystemNotification[]) =>
      list.filter((n) => {
        if (n.id === notificationId) {
          deleted = true;
          return false;
        }
        return true;
      });

    if (this.userNotifications.has('global')) {
      this.userNotifications.set('global', filterList(this.userNotifications.get('global')!));
    }
    if (this.userNotifications.has(userId)) {
      this.userNotifications.set(userId, filterList(this.userNotifications.get(userId)!));
    }

    return deleted;
  }

  // AUDIT LOGGING
  logAudit(entry: Omit<AdminAuditLog, 'id' | 'timestamp'>): AdminAuditLog {
    const log: AdminAuditLog = {
      ...entry,
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString()
    };

    this.auditLogs.unshift(log);
    if (this.auditLogs.length > 500) this.auditLogs.pop();
    return log;
  }

  getAuditLogs(): AdminAuditLog[] {
    return [...this.auditLogs];
  }
}

export const adminMessageStore = new AdminMessageStore();
