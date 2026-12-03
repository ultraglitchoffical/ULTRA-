// ULTRA+ Support Desk Client Service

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

export interface SupportStats {
  total: number;
  newCount: number;
  openCount: number;
  pendingHumanCount: number;
  resolvedCount: number;
  highRiskCount: number;
  aiHandledCount: number;
  aiHandleRate: number;
  avgResponseTimeSec: number;
  inboxEmail: string;
}

export interface SupportAgentConfig {
  isEnabled: boolean;
  model: string;
  agentNamePool: string[];
  autoRespondLowRisk: boolean;
  autoEscalateHighRisk: boolean;
  systemPrompt: string;
  riskThreshold: 'strict' | 'standard' | 'relaxed';
  updatedAt: string;
}

export const supportService = {
  async submitContactForm(data: { name: string; email: string; subject: string; message: string; source?: string }) {
    const res = await fetch('/api/support/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error('Failed to submit support request');
    const json = await res.json();
    return json.data;
  },

  async fetchTickets(filters?: { status?: string; priority?: string; category?: string; riskLevel?: string; search?: string }) {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.priority) params.set('priority', filters.priority);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.riskLevel) params.set('riskLevel', filters.riskLevel);
    if (filters?.search) params.set('search', filters.search);

    const res = await fetch(`/api/support/tickets?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch tickets');
    const json = await res.json();
    return json.data as SupportTicket[];
  },

  async fetchTicketDetails(id: string) {
    const res = await fetch(`/api/support/tickets/${id}`);
    if (!res.ok) throw new Error('Failed to fetch ticket details');
    const json = await res.json();
    return json.data as { ticket: SupportTicket; messages: SupportMessage[]; auditLogs: SupportAuditLog[] };
  },

  async sendReply(id: string, message: string, isInternalNote: boolean = false, adminName: string = 'Admin Operations', adminEmail: string = 'ultragltichsupport@gmail.com') {
    const res = await fetch(`/api/support/tickets/${id}/reply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': adminEmail
      },
      body: JSON.stringify({ message, isInternalNote, adminName, adminEmail })
    });
    if (!res.ok) throw new Error('Failed to send reply');
    const json = await res.json();
    return json.data as SupportMessage;
  },

  async updateTicket(id: string, updates: Partial<SupportTicket>, adminEmail: string = 'ultragltichsupport@gmail.com') {
    const res = await fetch(`/api/support/tickets/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': adminEmail
      },
      body: JSON.stringify(updates)
    });
    if (!res.ok) throw new Error('Failed to update ticket');
    const json = await res.json();
    return json.data as SupportTicket;
  },

  async triggerAiResponse(id: string) {
    const res = await fetch(`/api/support/tickets/${id}/ai-respond`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to trigger AI response');
    const json = await res.json();
    return json.data as { replyMessage: string; ticket: SupportTicket };
  },

  async fetchStats(): Promise<SupportStats> {
    const res = await fetch('/api/support/stats');
    if (!res.ok) throw new Error('Failed to fetch support stats');
    const json = await res.json();
    return json.data;
  },

  async fetchAgentConfig(): Promise<SupportAgentConfig> {
    const res = await fetch('/api/support/agent-config');
    if (!res.ok) throw new Error('Failed to fetch agent config');
    const json = await res.json();
    return json.data;
  },

  async updateAgentConfig(config: Partial<SupportAgentConfig>): Promise<SupportAgentConfig> {
    const res = await fetch('/api/support/agent-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    });
    if (!res.ok) throw new Error('Failed to update agent config');
    const json = await res.json();
    return json.data;
  },

  async syncEmailInbox() {
    const res = await fetch('/api/support/email-sync', { method: 'POST' });
    if (!res.ok) throw new Error('Failed email sync');
    const json = await res.json();
    return json.data;
  }
};
