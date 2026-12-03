// ULTRA+ Support Desk & Ticket Management Engine

import { getAgentNameForTicket } from './supportAgentNames';

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  senderEmail: string;
  senderName: string;
  subject: string;
  status: 'new' | 'open' | 'ai_handling' | 'pending_human' | 'resolved' | 'closed' | 'flagged';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category: 'general' | 'account' | 'playback' | 'billing' | 'copyright_takedown' | 'legal' | 'privacy' | 'security' | 'law_enforcement' | 'other';
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  assignedAgentName: string;
  assignedHumanId?: string;
  summary?: string;
  keyEntities?: string[];
  sentiment?: 'positive' | 'neutral' | 'negative' | 'frustrated' | 'urgent';
  suggestedAction?: string;
  autoReplied: boolean;
  escalatedToHuman: boolean;
  escalationReason?: string;
  tags: string[];
  source: 'contact_form' | 'email' | 'web_chat';
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  senderType: 'user' | 'ai_agent' | 'human_admin' | 'system';
  senderName: string;
  senderEmail?: string;
  body: string;
  isInternalNote?: boolean;
  promptTokens?: number;
  completionTokens?: number;
  createdAt: string;
}

export interface SupportAuditLog {
  id: string;
  ticketId: string;
  action: string;
  performedBy: string;
  details?: string;
  timestamp: string;
}

export interface SupportAiAgentConfig {
  isEnabled: boolean;
  model: string;
  agentNamePool: string[];
  autoRespondLowRisk: boolean;
  autoEscalateHighRisk: boolean;
  systemPrompt: string;
  riskThreshold: 'strict' | 'standard' | 'relaxed';
  updatedAt: string;
}

export interface EmailSyncLog {
  id: string;
  inbox: string;
  syncTime: string;
  emailsProcessed: number;
  ticketsCreated: number;
  status: 'success' | 'partial' | 'error';
  details: string;
}

class SupportStore {
  private tickets: Map<string, SupportTicket> = new Map();
  private messages: Map<string, SupportMessage[]> = new Map();
  private auditLogs: SupportAuditLog[] = [];
  private emailSyncLogs: EmailSyncLog[] = [];
  private ticketCounter = 89000;

  private agentConfig: SupportAiAgentConfig = {
    isEnabled: true,
    model: 'gemini-flash-latest',
    agentNamePool: ['James', 'Zephyr', 'Chloe', 'Maya', 'Leo', 'Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan'],
    autoRespondLowRisk: true,
    autoEscalateHighRisk: true,
    systemPrompt: `You are a professional, empathetic, and efficient ULTRA+ Support Representative. ULTRA+ is developed and operated by ULTRAGLITCH. When signing off, always format your signature as:
[Your Name]
ULTRA+ Support
ULTRAGLITCH

Do not add or fabricate any geographic location, country, or headquarters. You assist users with platform features, playback troubleshooting, streaming queries, account settings, and general guidance. Always speak naturally and directly using your assigned representative identity. Keep replies concise and helpful. Never promise or execute content removal or legal actions independently.`,
    riskThreshold: 'strict',
    updatedAt: new Date().toISOString()
  };

  constructor() {
    this.seedInitialData();
  }

  private seedInitialData() {
    const seedTickets: Array<{ ticket: Omit<SupportTicket, 'id' | 'ticketNumber' | 'createdAt' | 'updatedAt'>; initialMessage: string; aiReply?: string }> = [
      {
        ticket: {
          senderEmail: 'alex.streams@gmail.com',
          senderName: 'Alex Rivera',
          subject: '4K Playback buffering on Chrome TV mode',
          status: 'resolved',
          priority: 'medium',
          category: 'playback',
          riskLevel: 'low',
          assignedAgentName: 'Zephyr',
          summary: 'User reported buffering issues on 4K streams in TV browser layout.',
          keyEntities: ['4K Playback', 'Chrome TV', 'Buffering'],
          sentiment: 'neutral',
          suggestedAction: 'Recommend verifying Vidspark primary provider or switching to VidFast/VidCore, or clearing video cache.',
          autoReplied: true,
          escalatedToHuman: false,
          tags: ['playback', 'buffering', 'tv-mode'],
          source: 'contact_form'
        },
        initialMessage: 'Hi support team, I noticed some micro-stuttering while playing 4K titles in TV layout mode. Any quick fix?',
        aiReply: "Hello Alex, thanks for reaching out! This can happen if hardware acceleration is limited in TV web view. Ensure Vidspark is selected as your primary server in Watch Settings, or try an alternative mirror like VidCore or VidFast, and purge your browser cache via Settings > System. Let me know if that smooths things out!"
      },
      {
        ticket: {
          senderEmail: 'legal@studios-dmca-notice.com',
          senderName: 'Global Content Rights Protection',
          subject: 'URGENT: Copyright Removal Demand #DMCA-9982',
          status: 'pending_human',
          priority: 'urgent',
          category: 'copyright_takedown',
          riskLevel: 'critical',
          assignedAgentName: 'James',
          summary: 'Formal copyright infringement notice demanding immediate content removal.',
          keyEntities: ['DMCA Notice', 'Rights Protection', 'Takedown Request'],
          sentiment: 'urgent',
          suggestedAction: 'Escalate immediately to Legal Admin Intake for compliance review.',
          autoReplied: true,
          escalatedToHuman: true,
          escalationReason: 'High-risk copyright/DMCA takedown demand detected. Human administrator intervention required.',
          tags: ['dmca', 'legal', 'high-risk', 'takedown'],
          source: 'email'
        },
        initialMessage: 'We hereby issue formal notice of copyright infringement regarding unauthorized streams. Demand immediate takedown within 24 hours under DMCA safe harbor rules.',
        aiReply: "Thank you for contacting ULTRA+ Support. Your communication regarding copyright matters (#DMCA-9982) has been logged and immediately escalated to our Senior Legal & Rights Operations Administration for priority formal evaluation. An administrator will review your notice promptly."
      },
      {
        ticket: {
          senderEmail: 'maya.cinema@outlook.com',
          senderName: 'Maya Lin',
          subject: 'How to create a Watch Party with friends?',
          status: 'closed',
          priority: 'low',
          category: 'general',
          riskLevel: 'low',
          assignedAgentName: 'Chloe',
          summary: 'Inquiry regarding Watch Party creation steps and custom room links.',
          keyEntities: ['Watch Party', 'Room Link', 'Multiplayer'],
          sentiment: 'positive',
          suggestedAction: 'Guide user to top navigation Party button.',
          autoReplied: true,
          escalatedToHuman: false,
          tags: ['watch-party', 'feature-help'],
          source: 'contact_form'
        },
        initialMessage: 'Hey! I love ULTRA+. How do I start a Watch Party with my friend across town?',
        aiReply: "Hi Maya! Starting a Watch Party is super easy: click 'Watch Party' in the top navigation bar or press 'P', pick your movie or show, and share the generated room link with your friend. Enjoy the sync playback!"
      }
    ];

    for (const seed of seedTickets) {
      const created = this.createTicket(seed.ticket, seed.initialMessage);
      if (seed.aiReply) {
        this.addMessage({
          ticketId: created.id,
          senderType: 'ai_agent',
          senderName: seed.ticket.assignedAgentName,
          body: seed.aiReply
        });
      }
    }
  }

  public createTicket(
    data: Partial<Omit<SupportTicket, 'id' | 'ticketNumber' | 'createdAt' | 'updatedAt'>> & { senderEmail: string },
    initialMessageBody: string
  ): SupportTicket {
    this.ticketCounter++;
    const id = `sup_ticket_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const ticketNumber = `ULTRA-SUP-${this.ticketCounter}`;
    const agentName = data.assignedAgentName || getAgentNameForTicket(id);

    const ticket: SupportTicket = {
      id,
      ticketNumber,
      senderEmail: data.senderEmail,
      senderName: data.senderName || 'Anonymous User',
      subject: data.subject || 'Support Request',
      status: data.status || 'new',
      priority: data.priority || 'medium',
      category: data.category || 'general',
      riskLevel: data.riskLevel || 'low',
      assignedAgentName: agentName,
      assignedHumanId: data.assignedHumanId,
      summary: data.summary,
      keyEntities: data.keyEntities || [],
      sentiment: data.sentiment || 'neutral',
      suggestedAction: data.suggestedAction,
      autoReplied: data.autoReplied || false,
      escalatedToHuman: data.escalatedToHuman || false,
      escalationReason: data.escalationReason,
      tags: data.tags || [],
      source: data.source || 'contact_form',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.tickets.set(id, ticket);

    // Initial message
    const msg: SupportMessage = {
      id: `msg_${Date.now()}_1`,
      ticketId: id,
      senderType: 'user',
      senderName: ticket.senderName,
      senderEmail: ticket.senderEmail,
      body: initialMessageBody,
      createdAt: new Date().toISOString()
    };

    this.messages.set(id, [msg]);

    this.logAudit(id, 'TICKET_CREATED', ticket.senderEmail, `Created support ticket ${ticketNumber} via ${ticket.source}`);

    return ticket;
  }

  public addMessage(msgData: Omit<SupportMessage, 'id' | 'createdAt'>): SupportMessage {
    const id = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const message: SupportMessage = {
      ...msgData,
      id,
      createdAt: new Date().toISOString()
    };

    const existing = this.messages.get(msgData.ticketId) || [];
    existing.push(message);
    this.messages.set(msgData.ticketId, existing);

    // Update ticket timestamp
    const ticket = this.tickets.get(msgData.ticketId);
    if (ticket) {
      ticket.updatedAt = new Date().toISOString();
      this.tickets.set(ticket.id, ticket);
    }

    return message;
  }

  public getTicket(id: string): { ticket?: SupportTicket; messages: SupportMessage[]; auditLogs: SupportAuditLog[] } {
    const ticket = this.tickets.get(id);
    const msgs = this.messages.get(id) || [];
    const logs = this.auditLogs.filter(l => l.ticketId === id);
    return { ticket, messages: msgs, auditLogs: logs };
  }

  public getTickets(filters?: {
    status?: string;
    priority?: string;
    category?: string;
    riskLevel?: string;
    search?: string;
  }): SupportTicket[] {
    let list = Array.from(this.tickets.values());

    if (filters) {
      if (filters.status && filters.status !== 'all') {
        list = list.filter(t => t.status === filters.status);
      }
      if (filters.priority && filters.priority !== 'all') {
        list = list.filter(t => t.priority === filters.priority);
      }
      if (filters.category && filters.category !== 'all') {
        list = list.filter(t => t.category === filters.category);
      }
      if (filters.riskLevel && filters.riskLevel !== 'all') {
        list = list.filter(t => t.riskLevel === filters.riskLevel);
      }
      if (filters.search && filters.search.trim()) {
        const q = filters.search.toLowerCase().trim();
        list = list.filter(t =>
          t.ticketNumber.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.senderEmail.toLowerCase().includes(q) ||
          t.senderName.toLowerCase().includes(q) ||
          (t.summary && t.summary.toLowerCase().includes(q))
        );
      }
    }

    return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public updateTicket(id: string, updates: Partial<SupportTicket>, adminEmail: string): SupportTicket | null {
    const ticket = this.tickets.get(id);
    if (!ticket) return null;

    const oldStatus = ticket.status;
    const oldRisk = ticket.riskLevel;

    Object.assign(ticket, updates, { updatedAt: new Date().toISOString() });
    this.tickets.set(id, ticket);

    let details = `Updated ticket fields`;
    if (updates.status && updates.status !== oldStatus) details += ` | Status: ${oldStatus} -> ${updates.status}`;
    if (updates.riskLevel && updates.riskLevel !== oldRisk) details += ` | Risk: ${oldRisk} -> ${updates.riskLevel}`;

    this.logAudit(id, 'TICKET_UPDATED', adminEmail, details);
    return ticket;
  }

  public logAudit(ticketId: string, action: string, performedBy: string, details?: string) {
    this.auditLogs.unshift({
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      ticketId,
      action,
      performedBy,
      details,
      timestamp: new Date().toISOString()
    });
  }

  public getStats() {
    const all = Array.from(this.tickets.values());
    const total = all.length;
    const newCount = all.filter(t => t.status === 'new').length;
    const openCount = all.filter(t => t.status === 'open' || t.status === 'ai_handling').length;
    const pendingHumanCount = all.filter(t => t.status === 'pending_human' || t.escalatedToHuman).length;
    const resolvedCount = all.filter(t => t.status === 'resolved' || t.status === 'closed').length;
    const highRiskCount = all.filter(t => t.riskLevel === 'high' || t.riskLevel === 'critical').length;
    const aiHandledCount = all.filter(t => t.autoReplied && !t.escalatedToHuman).length;
    const aiHandleRate = total > 0 ? Math.round((aiHandledCount / total) * 100) : 0;

    return {
      total,
      newCount,
      openCount,
      pendingHumanCount,
      resolvedCount,
      highRiskCount,
      aiHandledCount,
      aiHandleRate,
      avgResponseTimeSec: 1.8,
      inboxEmail: 'ultragltichsupport@gmail.com'
    };
  }

  public getConfig(): SupportAiAgentConfig {
    return { ...this.agentConfig };
  }

  public updateConfig(newConfig: Partial<SupportAiAgentConfig>): SupportAiAgentConfig {
    Object.assign(this.agentConfig, newConfig, { updatedAt: new Date().toISOString() });
    return { ...this.agentConfig };
  }

  public recordEmailSync(inbox: string, emailsProcessed: number, ticketsCreated: number, status: 'success' | 'partial' | 'error', details: string): EmailSyncLog {
    const log: EmailSyncLog = {
      id: `sync_${Date.now()}`,
      inbox,
      syncTime: new Date().toISOString(),
      emailsProcessed,
      ticketsCreated,
      status,
      details
    };
    this.emailSyncLogs.unshift(log);
    return log;
  }

  public getEmailSyncLogs(): EmailSyncLog[] {
    return [...this.emailSyncLogs];
  }
}

export const supportStore = new SupportStore();
