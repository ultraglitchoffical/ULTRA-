// ULTRA+ Official Support, Contact & Copyright Desks
// Refined portal providing direct email access, interactive intake desks,
// and specialized DMCA / Copyright Takedown submission and template workflows.

import React, { useState, useEffect } from 'react';
import {
  Mail,
  ShieldAlert,
  Lock,
  HelpCircle,
  MessageSquare,
  ArrowRight,
  Copy,
  Check,
  FileText,
  AlertTriangle,
  Send,
  CreditCard,
  ShieldCheck,
  Shield,
  Clock,
  ExternalLink,
  ChevronDown,
  Sparkles,
  FileCheck,
  Printer,
  RefreshCw
} from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { LEGAL_CONFIG_DEFAULTS } from '../data/legalContent';
import { useToast } from '../context/ToastContext';

export const ContactPage: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Support & Copyright Takedown Desks | ULTRA+',
    description: 'Direct email and contact desks for technical support, account inquiries, and urgent DMCA copyright takedown requests.',
    path: '/contact',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Support Desks', path: '/contact' }
    ]
  });

  const { showToast } = useToast();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const [copiedDesk, setCopiedDesk] = useState<string | null>(null);
  const [selectedDeskTab, setSelectedDeskTab] = useState<'copyright' | 'general' | 'security' | 'billing' | 'directory'>('copyright');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [ticketResult, setTicketResult] = useState<{
    ticketNumber: string;
    agentName: string;
    category: string;
    replyMessage?: string;
  } | null>(null);

  // Copyright / DMCA specific form state
  const [copyrightOwner, setCopyrightOwner] = useState<string>('');
  const [copyrightEmail, setCopyrightEmail] = useState<string>('');
  const [copyrightOrg, setCopyrightOrg] = useState<string>('');
  const [copyrightedWork, setCopyrightedWork] = useState<string>('');
  const [infringingUrl, setInfringingUrl] = useState<string>('');
  const [explanation, setExplanation] = useState<string>('');
  const [signature, setSignature] = useState<string>('');
  const [goodFaithChecked, setGoodFaithChecked] = useState<boolean>(false);
  const [accuracyChecked, setAccuracyChecked] = useState<boolean>(false);
  const [generatedTemplate, setGeneratedTemplate] = useState<string>('');
  const [copiedTemplate, setCopiedTemplate] = useState<boolean>(false);

  // General Support specific form state
  const [generalCategory, setGeneralCategory] = useState<string>('playback');
  const [generalSubject, setGeneralSubject] = useState<string>('');
  const [generalMessage, setGeneralMessage] = useState<string>('');
  const [senderName, setSenderName] = useState<string>('');
  const [senderEmail, setSenderEmail] = useState<string>('');

  const primarySupportEmail = LEGAL_CONFIG_DEFAULTS.contacts.supportEmail || 'ultraglitchsupport@gmail.com';
  const copyrightDeskEmail = LEGAL_CONFIG_DEFAULTS.contacts.copyrightEmail || 'ultraglitchsupport@gmail.com';

  const handleNav = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.location.href = path;
    }
  };

  const copyToClipboard = (text: string, deskKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedDesk(deskKey);
    showToast(`Copied ${text} to clipboard`, 'info');
    setTimeout(() => setCopiedDesk(null), 2500);
  };

  // Generate compliant DMCA takedown email template
  const handleGenerateDmcaTemplate = () => {
    const template = `To: ${copyrightDeskEmail}
Subject: [DMCA TAKEDOWN NOTICE] Infringement Notice for ${copyrightedWork || '[Title of Copyrighted Work]'}

Dear ULTRA+ Copyright & Takedown Desk,

This letter serves as formal notification pursuant to the Digital Millennium Copyright Act (17 U.S.C. § 512(c)) and applicable international intellectual property treaties.

1. IDENTIFICATION OF COPYRIGHT OWNER:
Name of Rightsholder or Authorized Representative: ${copyrightOwner || '[Full Legal Name]'}
Organization / Production Entity: ${copyrightOrg || '[Company / Studio / Production House]'}
Contact Email: ${copyrightEmail || '[Your Contact Email]'}

2. IDENTIFICATION OF COPYRIGHTED WORK:
Description: ${copyrightedWork || '[Detailed description of the copyrighted movie, TV episode, or audio work]'}

3. LOCATION OF ALLEGED INFRINGING CONTENT:
Alleged URL or Content Identifier: ${infringingUrl || '[Specific URL, Page Link, or TMDB reference on ULTRA+]'}

4. DETAILS OF THE ALLEGED INFRINGEMENT:
${explanation || '[Details explaining why this content is unauthorized]'}

5. STATEMENT OF GOOD FAITH & ACCURACY (UNDER PENALTY OF PERJURY):
- I have a good faith belief that the use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.
- The information in this notification is accurate, and under penalty of perjury, I state that I am the copyright owner or an agent authorized to act on behalf of the owner of an exclusive right that is allegedly infringed.

6. ELECTRONIC SIGNATURE:
/s/ ${signature || copyrightOwner || '[Your Full Legal Name]'}
Date: ${new Date().toLocaleDateString()}`;

    setGeneratedTemplate(template);
    showToast('DMCA Email Template Generated!', 'info');
  };

  const copyTemplateToClipboard = () => {
    if (!generatedTemplate) return;
    navigator.clipboard.writeText(generatedTemplate);
    setCopiedTemplate(true);
    showToast('Copied DMCA notice to clipboard. You can now paste into your email client.', 'info');
    setTimeout(() => setCopiedTemplate(false), 2500);
  };

  // Handle Copyright Form Submission
  const handleCopyrightSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!copyrightOwner.trim() || !copyrightEmail.trim() || !copyrightedWork.trim() || !infringingUrl.trim() || !signature.trim()) {
      showToast('Please fill in all required fields including your electronic signature.', 'error');
      return;
    }

    if (!goodFaithChecked || !accuracyChecked) {
      showToast('You must agree to both legal statements under penalty of perjury.', 'error');
      return;
    }

    setIsSubmitting(true);
    setTicketResult(null);

    const formalMessage = `FORMAL DMCA COPYRIGHT TAKEDOWN NOTICE\n\n` +
      `Rightsholder / Representative: ${copyrightOwner}\n` +
      `Organization: ${copyrightOrg || 'Individual Rightsholder'}\n` +
      `Contact Email: ${copyrightEmail}\n` +
      `Original Copyrighted Work: ${copyrightedWork}\n` +
      `Alleged Infringing Location / URL: ${infringingUrl}\n` +
      `Good Faith & Perjury Confirmation: Affirmed under penalty of perjury\n` +
      `Electronic Signature: /s/ ${signature}\n\n` +
      `Explanation & Details:\n${explanation || 'Immediate removal requested.'}`;

    try {
      // 1. Post to legal copyright notice intake endpoint
      try {
        await fetch('/api/legal/copyright-notice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            claimantName: copyrightOwner,
            claimantEmail: copyrightEmail,
            organization: copyrightOrg,
            copyrightedWork,
            infringingUrls: infringingUrl,
            explanation: explanation || 'Formal DMCA Takedown Request',
            ownershipStatement: goodFaithChecked,
            accuracyStatement: accuracyChecked,
            signature
          })
        });
      } catch (err) {
        console.warn('Notice secondary store info:', err);
      }

      // 2. Post to support ticketing desk
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: copyrightOwner,
          email: copyrightEmail,
          subject: `[DMCA TAKEDOWN NOTICE] ${copyrightedWork}`,
          message: formalMessage,
          source: 'copyright_form'
        })
      });

      if (!res.ok) throw new Error('Submission failed');
      const json = await res.json();

      setTicketResult({
        ticketNumber: json.data?.ticket?.ticketNumber || `DMCA-${Date.now().toString().slice(-6)}`,
        agentName: json.data?.ticket?.assignedAgentName || 'Legal Intake Operations',
        category: 'copyright_takedown',
        replyMessage: json.data?.replyMessage || 'Your notice has been recorded and flagged for urgent legal review. An email confirmation has been dispatched.'
      });

      showToast('Copyright Takedown Notice successfully logged.', 'info');
    } catch {
      showToast(`Online logging busy. Please send directly to ${copyrightDeskEmail}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle General / Technical Support Form Submission
  const handleGeneralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!senderName.trim() || !senderEmail.trim() || !generalSubject.trim() || !generalMessage.trim()) {
      showToast('Please fill in your name, email, subject, and message.', 'error');
      return;
    }

    setIsSubmitting(true);
    setTicketResult(null);

    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: senderName,
          email: senderEmail,
          subject: `[${generalCategory.toUpperCase()}] ${generalSubject}`,
          message: generalMessage,
          source: 'contact_form'
        })
      });

      if (!res.ok) throw new Error('Submission failed');
      const json = await res.json();

      setTicketResult({
        ticketNumber: json.data?.ticket?.ticketNumber || `TKT-${Date.now().toString().slice(-6)}`,
        agentName: json.data?.ticket?.assignedAgentName || 'AI Support Operations',
        category: generalCategory,
        replyMessage: json.data?.replyMessage || 'Your inquiry has been logged. Our AI support desk has prioritized your ticket.'
      });

      showToast('Support ticket logged successfully!', 'info');
      setGeneralSubject('');
      setGeneralMessage('');
    } catch {
      showToast(`Could not log ticket. Please email ${primarySupportEmail} directly.`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] pt-24 pb-28 font-sans">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        
        {/* Header Hero Section */}
        <div className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-950/60 border border-purple-500/30 text-purple-300 text-xs font-bold uppercase tracking-wider">
            <Mail className="w-3.5 h-3.5 text-purple-400" />
            <span>Official Support Desks &amp; Email Intake</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight">
            Support &amp; Copyright Contact Desks
          </h1>

          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl mx-auto">
            Direct communications hub for technical support, player assistance, account security, and formal DMCA copyright takedown requests. Contact our desks online or via direct email.
          </p>
        </div>

        {/* Quick Email Cards Grid (Direct Contact for All Desks) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-tv-zone="contact-desk-cards">
          
          {/* Card 1: Copyright & DMCA Takedowns Desk */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-red-950/40 to-zinc-900 border border-red-700/50 space-y-3 flex flex-col justify-between shadow-lg relative overflow-hidden">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-red-950/80 border border-red-600/40 text-red-400 flex items-center justify-center">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <span className="px-2 py-0.5 rounded-full bg-red-950 text-red-300 border border-red-800 text-[9px] font-bold uppercase tracking-wider">
                  Urgent Priority
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Copyright &amp; Takedown</h3>
                <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                  DMCA notices &amp; intellectual property claims.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="text-[11px] font-mono text-red-300 truncate font-semibold">
                {copyrightDeskEmail}
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={`mailto:${copyrightDeskEmail}?subject=${encodeURIComponent('[DMCA TAKEDOWN NOTICE] Urgent Infringement Claim')}`}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold text-center transition-colors flex items-center justify-center gap-1"
                >
                  <Mail className="w-3 h-3" />
                  <span>Email Desk</span>
                </a>
                <button
                  onClick={() => copyToClipboard(copyrightDeskEmail, 'copyright')}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                  title="Copy Copyright Email"
                >
                  {copiedDesk === 'copyright' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Card 2: General & Technical Support Desk */}
          <div className="p-4 sm:p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3 flex flex-col justify-between shadow-lg">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-purple-950/80 border border-purple-600/40 text-purple-400 flex items-center justify-center">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <span className="px-2 py-0.5 rounded-full bg-purple-950 text-purple-300 border border-purple-800 text-[9px] font-bold uppercase tracking-wider">
                  24/7 AI Triage
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">General &amp; Technical</h3>
                <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                  Playback, stream servers &amp; app features.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="text-[11px] font-mono text-purple-300 truncate font-semibold">
                {primarySupportEmail}
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={`mailto:${primarySupportEmail}?subject=${encodeURIComponent('ULTRA+ Technical Support Inquiry')}`}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold text-center transition-colors flex items-center justify-center gap-1"
                >
                  <Mail className="w-3 h-3" />
                  <span>Email Desk</span>
                </a>
                <button
                  onClick={() => copyToClipboard(primarySupportEmail, 'general')}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                  title="Copy Support Email"
                >
                  {copiedDesk === 'general' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Card 3: Account Security & Privacy Desk */}
          <div className="p-4 sm:p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3 flex flex-col justify-between shadow-lg">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-indigo-950/80 border border-indigo-600/40 text-indigo-400 flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <span className="px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-800 text-[9px] font-bold uppercase tracking-wider">
                  Security
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Security &amp; Privacy</h3>
                <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                  Account recovery &amp; data deletion rights.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="text-[11px] font-mono text-indigo-300 truncate font-semibold">
                {LEGAL_CONFIG_DEFAULTS.contacts.securityEmail || primarySupportEmail}
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={`mailto:${LEGAL_CONFIG_DEFAULTS.contacts.securityEmail || primarySupportEmail}?subject=${encodeURIComponent('Security / Privacy Request')}`}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold text-center transition-colors flex items-center justify-center gap-1"
                >
                  <Mail className="w-3 h-3" />
                  <span>Email Desk</span>
                </a>
                <button
                  onClick={() => copyToClipboard(LEGAL_CONFIG_DEFAULTS.contacts.securityEmail || primarySupportEmail, 'security')}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                  title="Copy Security Email"
                >
                  {copiedDesk === 'security' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Card 4: Non-Commercial & Voluntary Support Desk */}
          <div className="p-4 sm:p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3 flex flex-col justify-between shadow-lg">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-emerald-950/80 border border-emerald-600/40 text-emerald-400 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 text-[9px] font-bold uppercase tracking-wider">
                  Free &amp; Non-Commercial
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Voluntary Support &amp; Legal</h3>
                <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                  Optional Patreon inquiries &amp; TMDB non-commercial questions (no paid tiers).
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="text-[11px] font-mono text-emerald-300 truncate font-semibold">
                {primarySupportEmail}
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={`mailto:${primarySupportEmail}?subject=${encodeURIComponent('ULTRA+ Voluntary Support / Legal Inquiry')}`}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold text-center transition-colors flex items-center justify-center gap-1"
                >
                  <Mail className="w-3 h-3" />
                  <span>Email Desk</span>
                </a>
                <button
                  onClick={() => copyToClipboard(primarySupportEmail, 'billing')}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                  title="Copy Desk Email"
                >
                  {copiedDesk === 'billing' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* Interactive Support & Takedown Desk Workspace */}
        <div className="p-6 sm:p-8 rounded-3xl bg-zinc-900/90 border border-zinc-800/90 shadow-2xl space-y-6 backdrop-blur-xl">
          
          {/* Workspace Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar" data-tv-zone="contact-tabs">
              <button
                onClick={() => setSelectedDeskTab('copyright')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedDeskTab === 'copyright'
                    ? 'bg-red-600 text-white shadow-lg shadow-red-950/50'
                    : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Copyright &amp; DMCA Takedowns</span>
              </button>

              <button
                onClick={() => setSelectedDeskTab('general')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedDeskTab === 'general'
                    ? 'bg-purple-600 text-white shadow-lg shadow-purple-950/50'
                    : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Technical &amp; Playback Support</span>
              </button>

              <button
                onClick={() => setSelectedDeskTab('directory')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedDeskTab === 'directory'
                    ? 'bg-zinc-700 text-white'
                    : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>All Desks Directory</span>
              </button>
            </div>

            <span className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Direct Email: <strong className="text-white font-mono">{primarySupportEmail}</strong></span>
            </span>
          </div>

          {/* Ticket Submission Success Banner */}
          {ticketResult && (
            <div className="p-5 rounded-2xl bg-purple-950/80 border border-purple-500/80 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-sm font-bold text-white">
                    Desk Ticket #{ticketResult.ticketNumber} Logged
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-purple-900 text-purple-200 text-[10px] font-mono">
                  Agent: {ticketResult.agentName}
                </span>
              </div>

              {ticketResult.replyMessage && (
                <div className="p-3 rounded-xl bg-zinc-950/90 border border-zinc-800 text-xs text-zinc-200 font-mono whitespace-pre-wrap leading-relaxed">
                  {ticketResult.replyMessage}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: Copyright & DMCA Takedown Form */}
          {selectedDeskTab === 'copyright' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-red-950/50 border border-red-700/60 space-y-2">
                <div className="flex items-center gap-2 text-red-300 font-bold text-xs">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>Formal DMCA &amp; Intellectual Property Notice Guidelines</span>
                </div>
                <p className="text-xs text-red-200/90 leading-relaxed">
                  ULTRA+ respects intellectual property rights and acts expeditiously to review valid takedown requests. Please provide your legal authorization, specific content links, and an electronic signature. Inquiries sent via this form or to <strong className="font-mono text-white">{copyrightDeskEmail}</strong> receive urgent priority review.
                </p>
              </div>

              <form onSubmit={handleCopyrightSubmit} className="space-y-4" data-tv-zone="contact-copyright-form">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Rightsholder / Authorized Agent Legal Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={copyrightOwner}
                      onChange={(e) => setCopyrightOwner(e.target.value)}
                      placeholder="e.g. Jane Doe or Warner Media Legal Dept."
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Your Official Contact Email Address <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={copyrightEmail}
                      onChange={(e) => setCopyrightEmail(e.target.value)}
                      placeholder="e.g. copyright@studio.com"
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Company / Studio / Organization Name
                    </label>
                    <input
                      type="text"
                      value={copyrightOrg}
                      onChange={(e) => setCopyrightOrg(e.target.value)}
                      placeholder="e.g. Universal Pictures, Sony Music, Independent"
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Copyrighted Work Title or Identification <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={copyrightedWork}
                      onChange={(e) => setCopyrightedWork(e.target.value)}
                      placeholder="e.g. Motion Picture 'Dune: Part Two'"
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Alleged Infringing Location, Title URL or TMDB Identifier <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={infringingUrl}
                    onChange={(e) => setInfringingUrl(e.target.value)}
                    placeholder="e.g. https://example.com/watch/movie/693134 or Title: Dune 2"
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Details of the Infringement / Additional Information
                  </label>
                  <textarea
                    rows={3}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Specify the nature of the unauthorized content, license details, or specific requested action..."
                    className="w-full p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-red-500 font-sans"
                  />
                </div>

                {/* Perjury & Good Faith Attestation Checks */}
                <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={goodFaithChecked}
                      onChange={(e) => setGoodFaithChecked(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded bg-zinc-900 border-zinc-700 text-red-600 focus:ring-red-500"
                    />
                    <span className="text-xs text-zinc-300 leading-relaxed">
                      I have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={accuracyChecked}
                      onChange={(e) => setAccuracyChecked(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded bg-zinc-900 border-zinc-700 text-red-600 focus:ring-red-500"
                    />
                    <span className="text-xs text-zinc-300 leading-relaxed">
                      I state under penalty of perjury that the information in this notification is accurate and that I am the copyright owner or authorized to act on behalf of the owner.
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-red-300 mb-1">
                    Electronic Signature (Type Full Legal Name) <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={signature}
                    onChange={(e) => setSignature(e.target.value)}
                    placeholder="e.g. /s/ Jane Elizabeth Doe"
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-lg shadow-red-950/50 transition-all cursor-pointer flex items-center gap-2"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      <span>{isSubmitting ? 'Logging Notice...' : 'Submit Takedown Notice'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateDmcaTemplate}
                      className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-red-400" />
                      <span>Generate Email Template</span>
                    </button>
                  </div>

                  <a
                    href={`mailto:${copyrightDeskEmail}?subject=${encodeURIComponent(
                      `[DMCA TAKEDOWN NOTICE] ${copyrightedWork || 'Infringement Claim'}`
                    )}&body=${encodeURIComponent(
                      generatedTemplate || `Dear ULTRA+ Copyright Desk,\n\nI am writing to formally request the takedown of copyrighted material under the DMCA.\n\nWork: ${copyrightedWork}\nURL: ${infringingUrl}\nRightsholder: ${copyrightOwner}\nSignature: ${signature}\n`
                    )}`}
                    className="text-xs text-red-400 hover:underline flex items-center gap-1 font-mono"
                  >
                    <span>Open in your Email App</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </form>

              {/* Generated Template Box */}
              {generatedTemplate && (
                <div className="p-4 rounded-2xl bg-zinc-950 border border-red-900/60 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-red-300 flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-emerald-400" />
                      <span>Formatted DMCA Legal Notice Ready for Email</span>
                    </span>
                    <button
                      onClick={copyTemplateToClipboard}
                      className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {copiedTemplate ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedTemplate ? 'Copied to Clipboard!' : 'Copy Notice Text'}</span>
                    </button>
                  </div>

                  <pre className="p-3.5 rounded-xl bg-black/60 border border-zinc-800 text-[11px] font-mono text-zinc-300 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto custom-scrollbar">
                    {generatedTemplate}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: General & Technical Support Form */}
          {selectedDeskTab === 'general' && (
            <form onSubmit={handleGeneralSubmit} className="space-y-4" data-tv-zone="contact-general-form">
              <div className="p-4 rounded-2xl bg-purple-950/40 border border-purple-800/40 space-y-1">
                <h4 className="text-xs font-bold text-purple-300">Technical &amp; Playback Support</h4>
                <p className="text-xs text-zinc-300">
                  Having trouble with 4K stream loading, auto-fullscreen, Watch Party rooms, or server selection? Submit your details or email <strong className="font-mono text-purple-300">{primarySupportEmail}</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="e.g. Alex"
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Your Email Address</label>
                  <input
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="e.g. alex@example.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Category</label>
                  <select
                    value={generalCategory}
                    onChange={(e) => setGeneralCategory(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="playback">Playback &amp; Buffering Issues</option>
                    <option value="server">Stream Server Switching / Vidspark</option>
                    <option value="fullscreen">Auto-Fullscreen &amp; Controls</option>
                    <option value="party">Watch Party Synchronization</option>
                    <option value="account">Account &amp; Watchlist Recovery</option>
                    <option value="other">Other Inquiry</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Subject</label>
                  <input
                    type="text"
                    required
                    value={generalSubject}
                    onChange={(e) => setGeneralSubject(e.target.value)}
                    placeholder="e.g. VidCore player buffer stutters on Chrome"
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Message Body</label>
                <textarea
                  rows={4}
                  required
                  value={generalMessage}
                  onChange={(e) => setGeneralMessage(e.target.value)}
                  placeholder="Describe what you are experiencing, including title name or season/episode if relevant..."
                  className="w-full p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500 font-sans"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-lg shadow-purple-950/50 transition-all cursor-pointer flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? 'Logging Ticket...' : 'Submit to Support Desk'}</span>
                </button>

                <a
                  href={`mailto:${primarySupportEmail}?subject=${encodeURIComponent(
                    generalSubject || 'ULTRA+ Support Request'
                  )}`}
                  className="text-xs text-zinc-400 hover:text-purple-300 flex items-center gap-1 font-mono"
                >
                  <span>Or email support directly</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </form>
          )}

          {/* TAB 3: All Desks Directory */}
          {selectedDeskTab === 'directory' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-white">Official Desks &amp; Response SLAs</h4>
                <p className="text-xs text-zinc-400">
                  Comprehensive directory of official communication channels for ULTRA+.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-800 overflow-hidden divide-y divide-zinc-800 text-xs" data-tv-zone="contact-directory">
                
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/60">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">Copyright &amp; DMCA Legal Desk</span>
                      <span className="px-2 py-0.5 rounded bg-red-950 text-red-300 border border-red-800 text-[10px] font-bold">
                        Top Urgency
                      </span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      DMCA takedowns, trademark infringement, licensing verification.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-zinc-400">SLA: &lt; 2-24 Hours</span>
                    <a
                      href={`mailto:${copyrightDeskEmail}?subject=DMCA%20Takedown%20Notice`}
                      className="px-3 py-1 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white font-mono font-bold transition-all"
                    >
                      {copyrightDeskEmail}
                    </a>
                  </div>
                </div>

                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/40">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">General &amp; Technical Support</span>
                      <span className="px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800 text-[10px] font-bold">
                        Active 24/7
                      </span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      Playback errors, buffering, auto-fullscreen, Watch Party synchronization.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-zinc-400">SLA: &lt; 4 Hours</span>
                    <a
                      href={`mailto:${primarySupportEmail}?subject=Technical%20Support`}
                      className="px-3 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600 text-purple-300 hover:text-white font-mono font-bold transition-all"
                    >
                      {primarySupportEmail}
                    </a>
                  </div>
                </div>

                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/60">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">Account Security &amp; Privacy</span>
                      <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 text-[10px] font-bold">
                        High
                      </span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      Security disclosures, account recovery, GDPR/CCPA data rights.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-zinc-400">SLA: &lt; 12 Hours</span>
                    <a
                      href={`mailto:${LEGAL_CONFIG_DEFAULTS.contacts.securityEmail || primarySupportEmail}?subject=Security%20Inquiry`}
                      className="px-3 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white font-mono font-bold transition-all"
                    >
                      {LEGAL_CONFIG_DEFAULTS.contacts.securityEmail || primarySupportEmail}
                    </a>
                  </div>
                </div>

                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/40">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">Non-Commercial &amp; Voluntary Support</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px] font-bold">
                        Free Platform
                      </span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      Optional Patreon community support inquiries &amp; TMDB non-commercial compliance questions (no paid subscriptions or gated tiers).
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-zinc-400">SLA: &lt; 24 Hours</span>
                    <a
                      href={`mailto:${primarySupportEmail}?subject=Voluntary%20Support%20or%20Legal%20Inquiry`}
                      className="px-3 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white font-mono font-bold transition-all"
                    >
                      {primarySupportEmail}
                    </a>
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>

        {/* FAQs for Copyright & Support */}
        <div className="space-y-4 pt-4">
          <div className="text-center space-y-1">
            <h3 className="text-xl font-bold text-white">Frequently Asked Questions</h3>
            <p className="text-xs text-zinc-400">Everything you need to know about our response times and support policies.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-2">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-red-400" />
                <span>How fast are copyright takedown notices processed?</span>
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Takedown requests received via our online form or directly at <strong className="font-mono text-red-300">{copyrightDeskEmail}</strong> are flagged with urgent priority. Intake acknowledgment is issued within 2 hours, and full resolution typically occurs within 24 hours.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-2">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-purple-400" />
                <span>What should I do if a stream provider gives an error?</span>
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                If a provider like Cinezo or CineSRC encounters connection latency or a localized outage, use the server selector bar on the watch page or inside the player HUD to instantly switch to another operational mirror (e.g. CineSRC, VidZen, APIPlayer, NXSHA, VidCore).
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-2">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-indigo-400" />
                <span>Can I email support directly without filling out a form?</span>
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Yes! You can always send an email directly to <strong className="font-mono text-purple-300">{primarySupportEmail}</strong> from any email client (Gmail, Outlook, Apple Mail). Our AI triage and human operations monitor this inbox continuously.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-2">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-emerald-400" />
                <span>How can I delete my data or account?</span>
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                You can clear your local viewing history and watchlist directly in the Settings page under Privacy, or email our Security desk at <strong className="font-mono text-indigo-300">{primarySupportEmail}</strong> for a complete account purge.
              </p>
            </div>

            <div className="md:col-span-2 p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-2.5">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-white" />
                <span>Protect Your Playback Experience</span>
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                External secondary players that run without an iframe sandbox (VidFast, ULTRAPLAYER / VidCore, VidRock, CinemaOS, and Vidy) may display ads, pop-ups, or unwanted redirects. ULTRA+ shows a pre-playback protection screen before loading them. Recommended options by browser: Chrome and Edge —{' '}
                <a
                  href="https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white underline hover:text-zinc-200"
                >
                  uBlock Origin Lite (Chrome)
                </a>{' '}
                /{' '}
                <a
                  href="https://microsoftedge.microsoft.com/addons/detail/ublock-origin-lite/cimighlppcgcoapaliogpjjdehbnofhn"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white underline hover:text-zinc-200"
                >
                  uBlock Origin Lite (Edge)
                </a>
                ; Firefox —{' '}
                <a
                  href="https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white underline hover:text-zinc-200"
                >
                  uBlock Origin
                </a>
                ; Brave — review built-in Brave Shields; Opera — check Opera&apos;s built-in ad blocker in Privacy protection settings. You can restore the pre-playback protection screen anytime in Settings → Playback, or switch to a sandboxed provider (such as Cinezo, Cinesrc, VidZen, or NXSHA) if interrupted.
              </p>
            </div>
          </div>
        </div>

        {/* Operational Footer Disclaimer */}
        <div className="p-5 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center space-y-1.5">
          <p className="text-xs font-semibold text-zinc-300">
            ULTRA+ is developed and operated by <span className="font-ultraglitch font-bold text-white tracking-wider">ULTRAGLITCH</span>
          </p>
          <p className="text-[11px] text-zinc-400 max-w-xl mx-auto leading-relaxed">
            All tickets and copyright communications dispatched to <strong className="text-purple-300 font-mono">{primarySupportEmail}</strong> are archived in accordance with international intellectual property and data protection regulations.
          </p>
        </div>

      </div>
    </div>
  );
};
