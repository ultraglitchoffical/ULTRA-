// ULTRA+ Support Desk & AI Representative Operations Center

import React, { useState, useEffect } from 'react';
import {
  Inbox,
  ShieldAlert,
  Bot,
  UserCheck,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  MessageSquare,
  Clock,
  CheckCircle,
  XCircle,
  Tag,
  Send,
  Zap,
  Lock,
  UserX,
  FileText,
  Mail,
  Sliders,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  Flame,
  Check,
  Flag,
  ArrowRight,
  User
} from 'lucide-react';
import {
  supportService,
  SupportTicket,
  SupportMessage,
  SupportAuditLog,
  SupportStats,
  SupportAgentConfig
} from '../../services/supportService';
import { useAuth } from '../../context/AuthContext';
import { AdminKnowledgeBase } from './AdminKnowledgeBase';

export const AdminSupportDesk: React.FC = () => {
  const { user } = useAuth();
  const currentAdminEmail = user?.email || 'ultragltichsupport@gmail.com';

  const [activeTab, setActiveTab] = useState<'tickets' | 'kb' | 'config' | 'sync'>('tickets');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [stats, setStats] = useState<SupportStats | null>(null);
  const [agentConfig, setAgentConfig] = useState<SupportAgentConfig | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketDetails, setTicketDetails] = useState<{ ticket: SupportTicket; messages: SupportMessage[]; auditLogs: SupportAuditLog[] } | null>(null);

  // Quick Queue Navigation Tabs: 'OPEN' | 'URGENT' | 'AI_HANDLED' | 'TAKEDOWNS' | 'PENDING_HUMAN' | 'FLAGGED' | 'RESOLVED' | 'ALL'
  const [navTab, setNavTab] = useState<'OPEN' | 'URGENT' | 'AI_HANDLED' | 'TAKEDOWNS' | 'PENDING_HUMAN' | 'FLAGGED' | 'RESOLVED' | 'ALL'>('OPEN');

  // Additional Filters
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Reply state
  const [replyText, setReplyText] = useState<string>('');
  const [isInternalNote, setIsInternalNote] = useState<boolean>(false);
  const [isSubmittingReply, setIsSubmittingReply] = useState<boolean>(false);

  // Syncing state
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Loading states
  const [isLoadingTickets, setIsLoadingTickets] = useState<boolean>(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);

  // Config form
  const [promptInput, setPromptInput] = useState<string>('');
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);

  const loadTicketsAndStats = async () => {
    try {
      setIsLoadingTickets(true);
      const [fetchedTickets, fetchedStats, fetchedConfig] = await Promise.all([
        supportService.fetchTickets({
          category: categoryFilter,
          search: searchQuery
        }),
        supportService.fetchStats(),
        supportService.fetchAgentConfig()
      ]);

      setTickets(fetchedTickets);
      setStats(fetchedStats);
      setAgentConfig(fetchedConfig);
      setPromptInput(fetchedConfig.systemPrompt);
    } catch (err) {
      console.error('Failed to load support desk data:', err);
    } finally {
      setIsLoadingTickets(false);
    }
  };

  useEffect(() => {
    loadTicketsAndStats();
  }, [categoryFilter]);

  useEffect(() => {
    if (selectedTicketId) {
      loadTicketDetails(selectedTicketId);
    } else {
      setTicketDetails(null);
    }
  }, [selectedTicketId]);

  const loadTicketDetails = async (id: string) => {
    try {
      setIsLoadingDetails(true);
      const details = await supportService.fetchTicketDetails(id);
      setTicketDetails(details);
    } catch (err) {
      console.error('Failed to load ticket details:', err);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleSendReply = async () => {
    if (!selectedTicketId || !replyText.trim()) return;
    try {
      setIsSubmittingReply(true);
      const adminName = user?.name || 'Platform Admin';
      await supportService.sendReply(selectedTicketId, replyText.trim(), isInternalNote, adminName, currentAdminEmail);
      setReplyText('');
      await loadTicketDetails(selectedTicketId);
      await loadTicketsAndStats();
    } catch (err) {
      alert('Failed to send reply');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleUpdateStatus = async (newStatus: SupportTicket['status']) => {
    if (!selectedTicketId) return;
    try {
      await supportService.updateTicket(selectedTicketId, { status: newStatus }, currentAdminEmail);
      await loadTicketDetails(selectedTicketId);
      await loadTicketsAndStats();
    } catch (err) {
      alert('Failed to update ticket status');
    }
  };

  const handleUpdateRisk = async (newRisk: SupportTicket['riskLevel']) => {
    if (!selectedTicketId) return;
    try {
      const isEscalated = newRisk === 'high' || newRisk === 'critical';
      await supportService.updateTicket(selectedTicketId, {
        riskLevel: newRisk,
        escalatedToHuman: isEscalated,
        status: isEscalated ? 'pending_human' : undefined
      }, currentAdminEmail);
      await loadTicketDetails(selectedTicketId);
      await loadTicketsAndStats();
    } catch (err) {
      alert('Failed to update risk level');
    }
  };

  const handleTriggerAi = async () => {
    if (!selectedTicketId) return;
    try {
      setIsLoadingDetails(true);
      await supportService.triggerAiResponse(selectedTicketId);
      await loadTicketDetails(selectedTicketId);
      await loadTicketsAndStats();
    } catch (err) {
      alert('Failed to trigger AI agent response');
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleSyncInbox = async () => {
    try {
      setIsSyncing(true);
      setSyncMessage(null);
      const result = await supportService.syncEmailInbox();
      setSyncMessage(`Synced ${result.inbox}. Processed ${result.emailsProcessed} incoming emails.`);
      await loadTicketsAndStats();
    } catch (err) {
      setSyncMessage('Failed to sync email inbox.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!agentConfig) return;
    try {
      setIsSavingConfig(true);
      const updated = await supportService.updateAgentConfig({
        systemPrompt: promptInput,
        isEnabled: agentConfig.isEnabled,
        riskThreshold: agentConfig.riskThreshold
      });
      setAgentConfig(updated);
      alert('AI Agent configuration updated successfully');
    } catch (err) {
      alert('Failed to save config');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleApplyPreset = (presetText: string) => {
    setReplyText(prev => prev ? `${prev}\n\n${presetText}` : presetText);
  };

  // Filter tickets by Navigation Tab + Search Query
  const filteredTickets = tickets.filter(t => {
    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        t.ticketNumber.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.senderName.toLowerCase().includes(q) ||
        t.senderEmail.toLowerCase().includes(q) ||
        (t.summary && t.summary.toLowerCase().includes(q));
      if (!match) return false;
    }

    // Navigation Tab filter
    switch (navTab) {
      case 'OPEN':
        return t.status === 'new' || t.status === 'open' || t.status === 'pending_human' || t.status === 'ai_handling';
      case 'URGENT':
        return t.priority === 'urgent' || t.riskLevel === 'high' || t.riskLevel === 'critical';
      case 'AI_HANDLED':
        return t.status === 'ai_handling' || t.autoReplied;
      case 'TAKEDOWNS':
        return t.category === 'copyright_takedown' || t.category === 'legal' || t.tags.includes('dmca') || t.tags.includes('takedown');
      case 'PENDING_HUMAN':
        return t.status === 'pending_human' || t.escalatedToHuman;
      case 'FLAGGED':
        return t.riskLevel === 'critical' || t.tags.includes('prompt_injection') || t.tags.includes('security');
      case 'RESOLVED':
        return t.status === 'resolved' || t.status === 'closed';
      case 'ALL':
      default:
        return true;
    }
  });

  // Calculate live tab counts
  const counts = {
    OPEN: tickets.filter(t => t.status === 'new' || t.status === 'open' || t.status === 'pending_human' || t.status === 'ai_handling').length,
    URGENT: tickets.filter(t => t.priority === 'urgent' || t.riskLevel === 'high' || t.riskLevel === 'critical').length,
    AI_HANDLED: tickets.filter(t => t.status === 'ai_handling' || t.autoReplied).length,
    TAKEDOWNS: tickets.filter(t => t.category === 'copyright_takedown' || t.category === 'legal' || t.tags.includes('dmca') || t.tags.includes('takedown')).length,
    PENDING_HUMAN: tickets.filter(t => t.status === 'pending_human' || t.escalatedToHuman).length,
    FLAGGED: tickets.filter(t => t.riskLevel === 'critical' || t.tags.includes('prompt_injection') || t.tags.includes('security')).length,
    RESOLVED: tickets.filter(t => t.status === 'resolved' || t.status === 'closed').length,
    ALL: tickets.length
  };

  const getRiskBadgeColor = (risk: string) => {
    switch (risk) {
      case 'critical': return 'bg-red-950/80 text-red-400 border-red-600/60 animate-pulse';
      case 'high': return 'bg-rose-950/60 text-rose-300 border-rose-600/40';
      case 'medium': return 'bg-amber-950/50 text-amber-300 border-amber-600/40';
      default: return 'bg-emerald-950/40 text-emerald-300 border-emerald-600/30';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'new': return { label: 'NEW', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' };
      case 'open': return { label: 'OPEN', color: 'bg-sky-500/20 text-sky-400 border-sky-500/30' };
      case 'ai_handling': return { label: 'AI ACTIVE', color: 'bg-purple-500/20 text-purple-300 border-purple-500/30' };
      case 'pending_human': return { label: 'HUMAN ESCALATED', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
      case 'resolved': return { label: 'RESOLVED', color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' };
      case 'closed': return { label: 'CLOSED', color: 'bg-zinc-800 text-zinc-400 border-zinc-700' };
      default: return { label: status.toUpperCase(), color: 'bg-zinc-800 text-zinc-300 border-zinc-700' };
    }
  };

  return (
    <div id="admin-support-desk" className="space-y-6 text-zinc-100 font-sans">
      {/* Top Banner / Support Desk Control Bar */}
      <div id="support-desk-header" className="p-6 rounded-2xl bg-zinc-900/90 border border-zinc-800/80 backdrop-blur-xl shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-32 bg-purple-600/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-700 flex items-center justify-center shadow-lg shadow-purple-900/20 shrink-0">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold tracking-tight text-white">Support Desk & AI Triage Operations</h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950/80 text-emerald-400 border border-emerald-600/40">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  Live Support Queue
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-zinc-400 mt-1 flex-wrap">
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-purple-400" />
                  Support Inbox: <strong className="text-zinc-200 font-mono ml-1">ultragltichsupport@gmail.com</strong>
                </span>
                <span className="text-zinc-600">•</span>
                <span className="text-zinc-400">
                  Authorized Admins: <strong className="text-purple-300 font-mono">victoradesina418@gmail.com</strong>, <strong className="text-purple-300 font-mono">ultragltichsupport@gmail.com</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              id="sync-inbox-btn"
              onClick={handleSyncInbox}
              disabled={isSyncing}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 transition-all duration-200 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Syncing Gmail...' : 'Sync Email Inbox'}
            </button>

            <div className="flex bg-zinc-950 p-1 rounded-xl border border-zinc-800">
              <button
                onClick={() => setActiveTab('tickets')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'tickets' ? 'bg-purple-600 text-white shadow-md' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Ticket Workspace
              </button>
              <button
                onClick={() => setActiveTab('kb')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'kb' ? 'bg-purple-600 text-white shadow-md' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Knowledge Base
              </button>
              <button
                onClick={() => setActiveTab('config')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'config' ? 'bg-purple-600 text-white shadow-md' : 'text-zinc-400 hover:text-white'
                }`}
              >
                AI Agent Settings
              </button>
            </div>
          </div>
        </div>

        {syncMessage && (
          <div className="mt-4 p-2.5 rounded-xl bg-purple-950/40 border border-purple-800/40 text-xs text-purple-200 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-purple-400" />
            {syncMessage}
          </div>
        )}

        {/* Live Metrics Grid */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6 pt-6 border-t border-zinc-800/80">
            <div className="p-3 rounded-xl bg-zinc-950/50 border border-zinc-800/60">
              <p className="text-[10px] text-zinc-400 uppercase tracking-wider">Total Tickets</p>
              <p className="text-xl font-bold text-white mt-1">{stats.total}</p>
            </div>
            <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-900/40">
              <p className="text-[10px] text-purple-300 uppercase tracking-wider">AI Auto-Handle Rate</p>
              <p className="text-xl font-bold text-purple-400 mt-1">{stats.aiHandleRate}%</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-900/40">
              <p className="text-[10px] text-amber-300 uppercase tracking-wider">Pending Human</p>
              <p className="text-xl font-bold text-amber-400 mt-1">{stats.pendingHumanCount}</p>
            </div>
            <div className="p-3 rounded-xl bg-red-950/20 border border-red-900/40">
              <p className="text-[10px] text-red-300 uppercase tracking-wider">High/Critical Risk</p>
              <p className="text-xl font-bold text-red-400 mt-1">{stats.highRiskCount}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-900/40">
              <p className="text-[10px] text-emerald-300 uppercase tracking-wider">Resolved</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">{stats.resolvedCount}</p>
            </div>
            <div className="p-3 rounded-xl bg-zinc-950/50 border border-zinc-800/60">
              <p className="text-[10px] text-zinc-400 uppercase tracking-wider">Avg Response Time</p>
              <p className="text-xl font-bold text-zinc-200 mt-1">{stats.avgResponseTimeSec}s</p>
            </div>
          </div>
        )}
      </div>

      {activeTab === 'kb' ? (
        <AdminKnowledgeBase />
      ) : activeTab === 'config' ? (
        /* AI Agent Configuration Screen */
        <div className="p-6 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-purple-400" />
                AI Support Agent Identity & Safety Configuration
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Customize model parameters, system prompts, prompt injection defense, and representative name assignment behavior.
              </p>
            </div>
            <button
              onClick={handleSaveConfig}
              disabled={isSavingConfig}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-lg transition-all cursor-pointer"
            >
              {isSavingConfig ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">AI Agent Automation</span>
                  <input
                    type="checkbox"
                    checked={agentConfig?.isEnabled}
                    onChange={(e) => setAgentConfig(prev => prev ? { ...prev, isEnabled: e.target.checked } : null)}
                    className="w-4 h-4 rounded bg-zinc-900 border-zinc-700 text-purple-600 focus:ring-purple-500"
                  />
                </div>
                <p className="text-xs text-zinc-400">When enabled, incoming inquiries are automatically triaged and responded to by AI representatives.</p>
              </div>

              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                <label className="text-xs font-semibold text-zinc-200 block">AI Gemini Model Alias</label>
                <input
                  type="text"
                  disabled
                  value="gemini-flash-latest (with High-Demand Fallback)"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-purple-300 font-mono"
                />
              </div>

              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                <label className="text-xs font-semibold text-zinc-200 block">Risk & Legal Escalation Threshold</label>
                <select
                  value={agentConfig?.riskThreshold}
                  onChange={(e) => setAgentConfig(prev => prev ? { ...prev, riskThreshold: e.target.value as any } : null)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-200"
                >
                  <option value="strict">Strict (Auto-escalate all legal, copyright, privacy & security topics)</option>
                  <option value="standard">Standard (Escalate high risk + explicit DMCA demands)</option>
                  <option value="relaxed">Relaxed (Escalate critical security vulnerabilities only)</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <label className="text-xs font-semibold text-zinc-200 block">AI System Directive Prompt</label>
                <textarea
                  rows={8}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  className="w-full p-3 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 font-mono focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <span className="text-xs font-semibold text-zinc-200 block">Representative Identity Pool</span>
                <p className="text-[11px] text-zinc-400">Stable agent names assigned deterministically per ticket:</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {agentConfig?.agentNamePool.map((name) => (
                    <span key={name} className="px-2 py-0.5 rounded-md bg-purple-950/60 text-purple-300 border border-purple-800/40 text-[11px]">
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Main Support Ticket Workspace with Navigation Tabs & Placeholder View */
        <div className="space-y-4">
          {/* REQUIRED NAVIGATION TABS (OPEN, URGENT, AI_HANDLED, PENDING_HUMAN, FLAGGED, RESOLVED, ALL) */}
          <div id="support-nav-tabs" className="flex items-center gap-2 p-1.5 rounded-2xl bg-zinc-900/90 border border-zinc-800/90 overflow-x-auto scrollbar-none shadow-lg">
            <button
              onClick={() => setNavTab('OPEN')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'OPEN'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Inbox className="w-4 h-4 text-purple-300" />
              <span>OPEN</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'OPEN' ? 'bg-purple-950 text-purple-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.OPEN}
              </span>
            </button>

            <button
              onClick={() => setNavTab('URGENT')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'URGENT'
                  ? 'bg-rose-600 text-white shadow-lg shadow-rose-900/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Flame className="w-4 h-4 text-rose-300" />
              <span>URGENT</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'URGENT' ? 'bg-rose-950 text-rose-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.URGENT}
              </span>
            </button>

            <button
              onClick={() => setNavTab('AI_HANDLED')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'AI_HANDLED'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Bot className="w-4 h-4 text-indigo-300" />
              <span>AI_HANDLED</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'AI_HANDLED' ? 'bg-indigo-950 text-indigo-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.AI_HANDLED}
              </span>
            </button>

            <button
              onClick={() => setNavTab('TAKEDOWNS')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'TAKEDOWNS'
                  ? 'bg-red-700 text-white shadow-lg shadow-red-900/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-red-300" />
              <span>Takedowns</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'TAKEDOWNS' ? 'bg-red-950 text-red-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.TAKEDOWNS}
              </span>
            </button>

            <button
              onClick={() => setNavTab('PENDING_HUMAN')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'PENDING_HUMAN'
                  ? 'bg-amber-600 text-white shadow-lg shadow-amber-900/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <UserCheck className="w-4 h-4 text-amber-300" />
              <span>PENDING_HUMAN</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'PENDING_HUMAN' ? 'bg-amber-950 text-amber-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.PENDING_HUMAN}
              </span>
            </button>

            <button
              onClick={() => setNavTab('FLAGGED')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'FLAGGED'
                  ? 'bg-red-600 text-white shadow-lg shadow-red-900/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-red-300" />
              <span>FLAGGED</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'FLAGGED' ? 'bg-red-950 text-red-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.FLAGGED}
              </span>
            </button>

            <button
              onClick={() => setNavTab('RESOLVED')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'RESOLVED'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <CheckCircle className="w-4 h-4 text-emerald-300" />
              <span>RESOLVED</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'RESOLVED' ? 'bg-emerald-950 text-emerald-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.RESOLVED}
              </span>
            </button>

            <button
              onClick={() => setNavTab('ALL')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                navTab === 'ALL'
                  ? 'bg-zinc-700 text-white shadow-lg'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Tag className="w-4 h-4 text-zinc-300" />
              <span>ALL</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${navTab === 'ALL' ? 'bg-zinc-900 text-zinc-200' : 'bg-zinc-800 text-zinc-300'}`}>
                {counts.ALL}
              </span>
            </button>
          </div>

          {/* Two Column Workspace: Ticket List + Individual View Placeholder or Details */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[660px]">
            {/* Left Column: Ticket List */}
            <div className="lg:col-span-5 space-y-4">
              {/* Filter Controls */}
              <div className="p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search ticket #, subject, sender email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs"
                  >
                    <option value="all">All Support Categories</option>
                    <option value="copyright_takedown">Copyright / DMCA Takedowns</option>
                    <option value="legal">Legal & Law Enforcement</option>
                    <option value="playback">Playback & Streaming Issues</option>
                    <option value="account">Account & Authentication</option>
                    <option value="billing">Billing & Subscriptions</option>
                    <option value="privacy">Privacy & Data Security</option>
                    <option value="general">General Inquiries</option>
                  </select>
                </div>
              </div>

              {/* Ticket Cards Stream */}
              <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1 scrollbar-thin">
                {isLoadingTickets ? (
                  <div className="p-12 text-center text-xs text-zinc-500 flex flex-col items-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-purple-400" />
                    <span>Loading tickets from queue...</span>
                  </div>
                ) : filteredTickets.length === 0 ? (
                  <div className="p-12 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-900/50 border border-zinc-800/80 flex flex-col items-center gap-3">
                    <Inbox className="w-8 h-8 text-zinc-600" />
                    <span>No tickets match the current tab filter ({navTab}).</span>
                    <button
                      onClick={() => { setNavTab('ALL'); setSearchQuery(''); setCategoryFilter('all'); }}
                      className="px-3 py-1.5 rounded-lg bg-purple-600/20 text-purple-300 text-[11px] font-semibold border border-purple-500/30 hover:bg-purple-600/30 transition-all cursor-pointer"
                    >
                      Reset All Filters
                    </button>
                  </div>
                ) : (
                  filteredTickets.map((t) => {
                    const statusBadge = getStatusBadge(t.status);
                    const isSelected = selectedTicketId === t.id;

                    return (
                      <div
                        key={t.id}
                        onClick={() => setSelectedTicketId(t.id)}
                        className={`p-4 rounded-xl border transition-all cursor-pointer relative overflow-hidden ${
                          isSelected
                            ? 'bg-purple-950/40 border-purple-500/70 shadow-lg shadow-purple-950/50 ring-1 ring-purple-500/30'
                            : 'bg-zinc-900/80 border-zinc-800/80 hover:bg-zinc-800/70 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="font-mono text-[11px] font-bold text-purple-300">{t.ticketNumber}</span>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusBadge.color}`}>
                              {statusBadge.label}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getRiskBadgeColor(t.riskLevel)}`}>
                              {t.riskLevel.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        <h4 className="text-xs font-bold text-white line-clamp-1 mb-1">{t.subject}</h4>

                        <p className="text-[11px] text-zinc-400 line-clamp-2 mb-2">
                          {t.summary || 'Click to view full thread history and AI triage details.'}
                        </p>

                        <div className="flex items-center justify-between pt-2 border-t border-zinc-800/60 text-[10px] text-zinc-500">
                          <span className="text-zinc-300 font-medium truncate max-w-[160px]">{t.senderName} ({t.senderEmail})</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Bot className="w-3 h-3 text-purple-400" />
                            Rep: <strong className="text-purple-300">{t.assignedAgentName}</strong>
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Selected Ticket Workspace OR Individual Ticket View Placeholder */}
            <div className="lg:col-span-7 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between shadow-2xl relative overflow-hidden">
              {isLoadingDetails ? (
                <div className="flex flex-col items-center justify-center h-full py-24 text-xs text-zinc-400 gap-3">
                  <RefreshCw className="w-7 h-7 animate-spin text-purple-400" />
                  <span>Loading individual ticket details & thread history...</span>
                </div>
              ) : !selectedTicketId || !ticketDetails?.ticket ? (
                /* PLACEHOLDER LAYOUT FOR INDIVIDUAL TICKET VIEWS */
                <div id="individual-ticket-placeholder" className="flex flex-col items-center justify-center text-center py-16 px-6 h-full space-y-6">
                  <div className="relative">
                    <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-purple-600/30 to-indigo-600/30 border border-purple-500/30 flex items-center justify-center shadow-2xl shadow-purple-900/40">
                      <Bot className="w-10 h-10 text-purple-300" />
                    </div>
                    <div className="absolute -top-1 -right-1 w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    </div>
                  </div>

                  <div className="max-w-md space-y-2">
                    <h3 className="text-lg font-bold text-white tracking-tight">Select an Inquiry for Individual Ticket View</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Choose any ticket from the queue on the left to inspect conversation logs, AI Gemini triage summaries, prompt injection defense flags, and respond as a human administrator.
                    </p>
                  </div>

                  {/* Feature Capabilities Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-lg text-left pt-4">
                    <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-purple-300">
                        <Sparkles className="w-3.5 h-3.5" />
                        AI Triage
                      </div>
                      <p className="text-[11px] text-zinc-400">Gemini models auto-summarize intent and suggest responses.</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Security Defense
                      </div>
                      <p className="text-[11px] text-zinc-400">Prompt injection filtering and risk escalation alerts.</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                        <UserCheck className="w-3.5 h-3.5" />
                        Human Override
                      </div>
                      <p className="text-[11px] text-zinc-400">Send manual replies, internal notes, or reassign agents.</p>
                    </div>
                  </div>

                  {filteredTickets.length > 0 && (
                    <button
                      onClick={() => setSelectedTicketId(filteredTickets[0].id)}
                      className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-lg shadow-purple-900/30 flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <span>Open First Ticket ({filteredTickets[0].ticketNumber})</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                /* ACTIVE INDIVIDUAL TICKET DETAILED WORKSPACE */
                <div id="individual-ticket-workspace" className="space-y-6 flex-1 flex flex-col justify-between">
                  <div>
                    {/* Header Controls */}
                    <div className="pb-4 border-b border-zinc-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-purple-300 px-2.5 py-1 rounded-lg bg-purple-950/80 border border-purple-800/60 shadow-sm">
                            {ticketDetails.ticket.ticketNumber}
                          </span>
                          <span className="text-xs text-zinc-300 font-mono flex items-center gap-1">
                            <Mail className="w-3 h-3 text-purple-400" />
                            {ticketDetails.ticket.senderEmail}
                          </span>
                        </div>

                        {/* Status & Risk Quick Selectors */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <select
                            value={ticketDetails.ticket.status}
                            onChange={(e) => handleUpdateStatus(e.target.value as any)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-semibold text-zinc-200 cursor-pointer"
                          >
                            <option value="new">Mark New</option>
                            <option value="open">Mark Open</option>
                            <option value="ai_handling">AI Handling</option>
                            <option value="pending_human">Escalate to Human</option>
                            <option value="resolved">Mark Resolved</option>
                            <option value="closed">Mark Closed</option>
                          </select>

                          <select
                            value={ticketDetails.ticket.riskLevel}
                            onChange={(e) => handleUpdateRisk(e.target.value as any)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-semibold text-rose-300 cursor-pointer"
                          >
                            <option value="low">Risk: Low</option>
                            <option value="medium">Risk: Medium</option>
                            <option value="high">Risk: High</option>
                            <option value="critical">Risk: Critical</option>
                          </select>

                          <button
                            onClick={() => setSelectedTicketId(null)}
                            title="Close individual ticket view"
                            className="p-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-white">{ticketDetails.ticket.subject}</h3>
                        <span className="text-xs text-purple-300 font-medium bg-purple-950/40 border border-purple-800/40 px-2 py-0.5 rounded-md">
                          Representative: <strong>{ticketDetails.ticket.assignedAgentName}</strong>
                        </span>
                      </div>

                      {/* AI Triage Intelligence Card */}
                      <div className="p-4 rounded-xl bg-zinc-950 border border-purple-900/40 space-y-2 shadow-inner">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-purple-300 font-bold flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-purple-400" />
                            AI Gemini Triage Assessment
                          </span>
                          <span className="text-zinc-400 text-[11px]">
                            Category: <strong className="text-zinc-200 uppercase">{ticketDetails.ticket.category}</strong>
                          </span>
                        </div>

                        <p className="text-xs text-zinc-300 leading-relaxed">{ticketDetails.ticket.summary}</p>

                        {ticketDetails.ticket.suggestedAction && (
                          <div className="text-[11px] text-indigo-300 bg-indigo-950/30 p-2 rounded-lg border border-indigo-900/40">
                            <strong>Suggested Next Action:</strong> {ticketDetails.ticket.suggestedAction}
                          </div>
                        )}

                        {ticketDetails.ticket.escalationReason && (
                          <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-800/60 text-xs text-red-200 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                            <span><strong>Security / Risk Flag:</strong> {ticketDetails.ticket.escalationReason}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Message Thread */}
                    <div className="py-4 space-y-3 max-h-[340px] overflow-y-auto pr-1 scrollbar-thin">
                      {ticketDetails.messages.map((m) => {
                        const isAi = m.senderType === 'ai_agent';
                        const isAdmin = m.senderType === 'human_admin';
                        const isUser = m.senderType === 'user';
                        const isNote = m.isInternalNote;

                        return (
                          <div
                            key={m.id}
                            className={`p-3.5 rounded-xl text-xs space-y-1.5 border shadow-md transition-all ${
                              isNote
                                ? 'bg-amber-950/30 border-amber-800/50 text-amber-200 ml-6'
                                : isAdmin
                                ? 'bg-emerald-950/20 border-emerald-800/50 text-zinc-200 ml-6'
                                : isAi
                                ? 'bg-purple-950/25 border-purple-800/50 text-zinc-200 ml-6'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-200 mr-6'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono border-b border-zinc-800/50 pb-1">
                              <span className="font-bold flex items-center gap-1.5">
                                {isAi && <Bot className="w-3.5 h-3.5 text-purple-400" />}
                                {isAdmin && <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}
                                {isUser && <User className="w-3.5 h-3.5 text-blue-400" />}
                                {m.senderName} {m.senderEmail ? `(${m.senderEmail})` : ''}
                              </span>
                              <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>

                            <div className="whitespace-pre-wrap leading-relaxed text-zinc-200 font-sans">{m.body}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reply Composer & Quick Response Presets */}
                  <div className="pt-4 border-t border-zinc-800 space-y-3">
                    {/* Quick Response Presets Bar */}
                    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 text-[11px]">
                      <span className="text-zinc-500 font-medium shrink-0 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-purple-400" /> Presets:
                      </span>
                      <button
                        onClick={() => handleApplyPreset("Thank you for contacting ULTRA+ Support. We have received your inquiry and our technical team is investigating.")}
                        className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 hover:border-purple-500 text-zinc-300 whitespace-nowrap cursor-pointer"
                      >
                        Technical Receipt
                      </button>
                      <button
                        onClick={() => handleApplyPreset("Regarding your DMCA / copyright request, please submit full proof of authorization to ultragltichsupport@gmail.com for formal intake.")}
                        className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 hover:border-purple-500 text-zinc-300 whitespace-nowrap cursor-pointer"
                      >
                        Copyright Intake
                      </button>
                      <button
                        onClick={() => handleApplyPreset("Your account status and subscription privileges have been verified and updated.")}
                        className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 hover:border-purple-500 text-zinc-300 whitespace-nowrap cursor-pointer"
                      >
                        Account Verified
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <label className="flex items-center gap-2 cursor-pointer text-zinc-300">
                        <input
                          type="checkbox"
                          checked={isInternalNote}
                          onChange={(e) => setIsInternalNote(e.target.checked)}
                          className="w-4 h-4 rounded bg-zinc-950 border-zinc-800 text-amber-600 focus:ring-amber-500"
                        />
                        <span>Add as Internal Admin Note</span>
                      </label>

                      <button
                        onClick={handleTriggerAi}
                        className="text-xs text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Trigger AI Agent Auto-Reply
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <textarea
                        rows={3}
                        placeholder={isInternalNote ? "Write internal note for platform administrators..." : `Write customer response from ${currentAdminEmail}...`}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        className="flex-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-purple-500"
                      />

                      <button
                        onClick={handleSendReply}
                        disabled={isSubmittingReply || !replyText.trim()}
                        className={`px-5 rounded-xl text-xs font-bold text-white flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                          isInternalNote ? 'bg-amber-600 hover:bg-amber-500' : 'bg-purple-600 hover:bg-purple-500'
                        }`}
                      >
                        <Send className="w-4 h-4" />
                        {isSubmittingReply ? 'Sending...' : 'Send'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
