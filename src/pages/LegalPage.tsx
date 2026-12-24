// ULTRA+ Legal & Transparency Center
// Editorial institutional legal layout featuring the December 2026 Terms Overhaul (100 Provisions across Parts A–J),
// verbatim Archived August 2026 Edition (v2.4.0), Cookie Policy, Legal Review Register, and interactive intake.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileText,
  Shield,
  ShieldAlert,
  Layers,
  Bot,
  BarChart3,
  CheckCircle,
  Eye,
  Lock,
  Mail,
  HelpCircle,
  Search,
  Printer,
  Info,
  AlertTriangle,
  Globe2,
  Database,
  ClipboardCheck,
  History,
  ArrowUp,
  X,
  BookOpen,
  Scale
} from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';
import {
  ARCHIVED_TERMS_AUG_2026,
  GENERAL_LEGAL_DISCLAIMER,
  LEGAL_CONFIG_DEFAULTS,
  LEGAL_DOCUMENTS,
  LEGAL_REVIEW_REGISTER,
  ALL_DECEMBER_2026_PROVISIONS
} from '../data/legalContent';
import { LegalProvision, LegalTabKey } from '../types/legal';
import { CopyrightNoticeForm } from '../components/legal/CopyrightNoticeForm';
import { LegalFaqAccordion } from '../components/legal/LegalFaqAccordion';

interface LegalPageProps {
  initialTab?: LegalTabKey;
}

function getInitialParams(): { tab?: LegalTabKey; provision?: number; archive?: boolean } {
  try {
    const hash = window.location.hash || '';
    const hashQuery = hash.includes('?') ? hash.split('?')[1] : '';
    const searchStr = hashQuery || window.location.search.replace(/^\?/, '');
    const params = new URLSearchParams(searchStr);
    const tabRaw = params.get('tab') as LegalTabKey | null;
    const provRaw = params.get('provision');
    const archiveRaw = params.get('archive');
    return {
      tab: tabRaw && (LEGAL_DOCUMENTS[tabRaw] || tabRaw === 'faq') ? tabRaw : undefined,
      provision: provRaw ? Number(provRaw) : undefined,
      archive: archiveRaw === 'v2.4.0' || archiveRaw === 'aug2026'
    };
  } catch {
    return {};
  }
}

export const LegalPage: React.FC<LegalPageProps> = ({ initialTab }) => {
  const initialUrlState = useMemo(() => getInitialParams(), []);

  const [activeTab, setActiveTab] = useState<LegalTabKey>(() => {
    if (initialUrlState.tab) return initialUrlState.tab;
    if (initialTab) return initialTab;
    return 'terms';
  });

  const [viewingArchive, setViewingArchive] = useState<boolean>(() => Boolean(initialUrlState.archive));
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | 'A' | 'B'>('all');
  const [jumpInput, setJumpInput] = useState('');
  const [highlightedProvision, setHighlightedProvision] = useState<number | null>(
    initialUrlState.provision && initialUrlState.provision >= 1 && initialUrlState.provision <= 100
      ? initialUrlState.provision
      : null
  );
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Sync activeTab if initialTab prop changes from router
  useEffect(() => {
    const parsed = getInitialParams();
    if (parsed.tab) {
      setActiveTab(parsed.tab);
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
    if (parsed.provision && parsed.provision >= 1 && parsed.provision <= 100) {
      setHighlightedProvision(parsed.provision);
    }
    if (parsed.archive !== undefined) {
      setViewingArchive(parsed.archive);
    }
  }, [initialTab]);

  // Monitor scroll depth for Back-to-Top button
  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 480);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const currentDoc =
    activeTab === 'terms' && viewingArchive
      ? ARCHIVED_TERMS_AUG_2026
      : LEGAL_DOCUMENTS[activeTab];

  const docTitle = currentDoc?.title || 'Legal FAQ';

  usePageSEO({
    title: `${docTitle} — ULTRA+ Legal Center`,
    description: `Official ${docTitle}, December 2026 legal framework, TMDB non-commercial compliance, and transparency disclosures for ULTRA+.`,
    path: `/${activeTab}`,
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Legal Center', path: '/legal' },
      ...(activeTab !== 'terms' ? [{ name: docTitle, path: `/${activeTab}` }] : [])
    ]
  });

  const scrollToElementById = useCallback((elementId: string, provNum?: number) => {
    window.setTimeout(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (provNum) {
          setHighlightedProvision(provNum);
        }
      }
    }, 60);
  }, []);

  // Scroll to deep-linked provision on initial load if requested
  useEffect(() => {
    if (activeTab === 'terms' && !viewingArchive && highlightedProvision) {
      scrollToElementById(`provision-${highlightedProvision}`, highlightedProvision);
    }
  }, [activeTab, viewingArchive, highlightedProvision, scrollToElementById]);

  useEffect(() => {
    if (!highlightedProvision) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeTab, viewingArchive]);

  const handleSelectTab = (tabId: LegalTabKey) => {
    setActiveTab(tabId);
    setSearchQuery('');
    setHighlightedProvision(null);
    if (tabId !== 'terms') {
      setViewingArchive(false);
    }
  };

  const handleCrossReferenceClick = (refText: string) => {
    const normalized = refText.toLowerCase();
    if (normalized.includes('privacy')) {
      handleSelectTab('privacy');
      return;
    }
    if (normalized.includes('cookie')) {
      handleSelectTab('cookies');
      return;
    }
    if (normalized.includes('copyright')) {
      handleSelectTab('copyright');
      return;
    }
    if (normalized.includes('acceptable use')) {
      handleSelectTab('acceptable-use');
      return;
    }
    if (normalized.includes('third-party')) {
      handleSelectTab('third-party');
      return;
    }
    if (normalized.includes('ai & fero')) {
      handleSelectTab('ai-guidance');
      return;
    }
    if (normalized.includes('personalization')) {
      handleSelectTab('personalization');
      return;
    }
    if (normalized.includes('transparency')) {
      handleSelectTab('transparency');
      return;
    }
    if (normalized.includes('security')) {
      handleSelectTab('security');
      return;
    }
    if (normalized.includes('support')) {
      handleSelectTab('support');
      return;
    }
    if (normalized.includes('review register')) {
      handleSelectTab('review-register');
      return;
    }
    if (normalized.includes('v2.4.0')) {
      setActiveTab('terms');
      setViewingArchive(true);
      setSearchQuery('');
      return;
    }
    const provMatch = refText.match(/\d+/);
    if (provMatch) {
      const targetNum = Number(provMatch[0]);
      if (targetNum >= 1 && targetNum <= 100) {
        setActiveTab('terms');
        setViewingArchive(false);
        setSearchQuery('');
        setGroupFilter('all');
        scrollToElementById(`provision-${targetNum}`, targetNum);
      }
    }
  };

  const handleJumpToProvision = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpInput.trim());
    if (!Number.isInteger(num) || num < 1 || num > 100) return;
    setActiveTab('terms');
    setViewingArchive(false);
    setSearchQuery('');
    setGroupFilter('all');
    scrollToElementById(`provision-${num}`, num);
  };

  const navItems: Array<{ id: LegalTabKey; label: string; icon: React.ElementType; meta?: string }> = [
    { id: 'terms', label: 'Terms & Conditions', icon: FileText, meta: 'Dec 2026 · 100' },
    { id: 'privacy', label: 'Privacy Policy', icon: Shield },
    { id: 'cookies', label: 'Cookie & Local Storage', icon: Database },
    { id: 'copyright', label: 'Copyright & Reporting', icon: ShieldAlert, meta: 'Intake' },
    { id: 'acceptable-use', label: 'Acceptable Use Policy', icon: CheckCircle },
    { id: 'third-party', label: 'Third-Party Services', icon: Layers },
    { id: 'ai-guidance', label: 'AI & Fero Guidance', icon: Bot },
    { id: 'personalization', label: 'Personalization & IMDb', icon: BarChart3 },
    { id: 'transparency', label: 'Transparency Center', icon: Eye },
    { id: 'security', label: 'Security Disclosure', icon: Lock },
    { id: 'support', label: 'Support & Contacts', icon: Mail },
    { id: 'review-register', label: 'Legal Review Register', icon: ClipboardCheck, meta: `${LEGAL_REVIEW_REGISTER.length} Open` },
    { id: 'faq', label: 'Legal FAQ', icon: HelpCircle, meta: '13 Q&A' }
  ];

  // Filtered Parts & Provisions for December 2026 Terms
  const filteredParts = useMemo(() => {
    if (!currentDoc?.parts) return [];
    const q = searchQuery.trim().toLowerCase();

    return currentDoc.parts
      .filter((part) => groupFilter === 'all' || part.group === groupFilter)
      .map((part) => {
        if (!q) return part;
        const matchingProvisions = part.provisions.filter((prov) => {
          const numMatch =
            String(prov.number) === q.replace(/^#/, '') ||
            `provision ${prov.number}`.includes(q) ||
            `§${prov.number}`.includes(q);
          const titleMatch = prov.title.toLowerCase().includes(q);
          const bodyMatch = prov.paragraphs.some((p) => p.toLowerCase().includes(q));
          const refMatch = prov.crossReferences?.some((r) => r.toLowerCase().includes(q));
          return numMatch || titleMatch || bodyMatch || refMatch;
        });
        return {
          ...part,
          provisions: matchingProvisions
        };
      })
      .filter((part) => part.provisions.length > 0);
  }, [currentDoc, searchQuery, groupFilter]);

  const visibleProvisionCount = useMemo(
    () => filteredParts.reduce((acc, part) => acc + part.provisions.length, 0),
    [filteredParts]
  );

  // Filtered standard policy sections
  const filteredSections = useMemo(() => {
    if (!currentDoc) return [];
    if (!searchQuery.trim()) return currentDoc.sections;
    const q = searchQuery.toLowerCase();
    return currentDoc.sections.filter((s) => {
      const matchTitle = s.title.toLowerCase().includes(q);
      const matchP = s.paragraphs.some((p) => p.toLowerCase().includes(q));
      const matchBullets = s.bulletPoints?.some((b) => b.toLowerCase().includes(q));
      const matchSubs = s.subsections?.some(
        (sub) =>
          sub.title.toLowerCase().includes(q) || sub.items.some((item) => item.toLowerCase().includes(q))
      );
      return matchTitle || matchP || matchBullets || matchSubs;
    });
  }, [currentDoc, searchQuery]);

  return (
    <div className="min-h-screen bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] pt-24 sm:pt-28 pb-32">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Institutional Header */}
        <header className="space-y-5 border-b border-[var(--ultra-border-subtle)] pb-7">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--ultra-text-tertiary)] flex items-center gap-2">
                <Scale className="w-3.5 h-3.5 text-[var(--ultra-accent)]" />
                <span>ULTRA+ Legal &amp; Compliance Framework</span>
                <span aria-hidden="true">·</span>
                <span>Operated by ULTRAGLITCH</span>
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-[var(--ultra-text-primary)] tracking-tight">
                ULTRA+ Legal Center
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] max-w-3xl leading-relaxed">
                Governing terms, non-commercial TMDB compliance disclosures, playback progress rules, privacy rights, and intellectual property procedures.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-end" data-tv-zone="legal-header-actions">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('terms');
                  setViewingArchive((prev) => !prev);
                  setSearchQuery('');
                  setHighlightedProvision(null);
                }}
                className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer ${
                  activeTab === 'terms' && viewingArchive
                    ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] border-transparent'
                    : 'bg-[var(--ultra-bg-secondary)] border-[var(--ultra-border-subtle)] text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>
                  {activeTab === 'terms' && viewingArchive
                    ? 'Return to December 2026 Edition'
                    : 'View Archived Aug 2026 (v2.4.0)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-lg bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs font-semibold text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors flex items-center gap-2 cursor-pointer"
                title="Print active document"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* General Legal Information Disclaimer (clean hairline note, no heavy border-l-4 stripe) */}
          <div className="pt-4 border-t border-[var(--ultra-border-subtle)] flex items-start gap-3 text-xs sm:text-sm text-[var(--ultra-text-secondary)]">
            <Info className="w-4 h-4 text-[var(--ultra-accent)] shrink-0 mt-0.5" />
            <p className="leading-relaxed max-w-4xl">
              <strong className="text-[var(--ultra-text-primary)] font-semibold">
                {GENERAL_LEGAL_DISCLAIMER.title}:{' '}
              </strong>
              {GENERAL_LEGAL_DISCLAIMER.text}
            </p>
          </div>
        </header>

        {/* Mobile Navigation Strip */}
        <nav aria-label="Legal Documents Navigation" className="lg:hidden flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none" data-tv-zone="legal-mobile-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                    : 'bg-[var(--ultra-bg-secondary)] text-[var(--ultra-text-secondary)] border border-[var(--ultra-border-subtle)] hover:text-[var(--ultra-text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Editorial Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Sticky Rail: Policy Selector & Interactive Table of Contents */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-24 space-y-6 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2">
            {/* Document Directory */}
            <div className="space-y-1 border-b border-[var(--ultra-border-subtle)] pb-5" data-tv-zone="legal-sidebar-nav">
              <h2 className="px-2 pb-2 text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--ultra-text-tertiary)]">
                Documents &amp; Disclosures
              </h2>
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-between gap-2 cursor-pointer text-left ${
                      isActive
                        ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                        : 'text-[var(--ultra-text-secondary)] hover:bg-white/[0.04] hover:text-[var(--ultra-text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.meta && (
                      <span
                        className={`text-[10px] font-mono shrink-0 ${
                          isActive ? 'opacity-90' : 'text-[var(--ultra-text-tertiary)]'
                        }`}
                      >
                        {item.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Table of Contents for December 2026 100 Provisions */}
            {activeTab === 'terms' && !viewingArchive && currentDoc?.parts && (
              <div className="space-y-3 border-b border-[var(--ultra-border-subtle)] pb-5" data-tv-zone="legal-sidebar-toc">
                <div className="flex items-center justify-between px-2">
                  <h2 className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--ultra-text-tertiary)] flex items-center gap-1.5">
                    <BookOpen className="w-3 h-3" />
                    <span>Table of Contents (Parts A–J)</span>
                  </h2>
                  <span className="text-[10px] font-mono text-[var(--ultra-text-tertiary)]">
                    1–100
                  </span>
                </div>

                {/* Jump to Provision Number */}
                <form onSubmit={handleJumpToProvision} className="flex gap-1.5 px-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    placeholder="Jump to § (1–100)"
                    aria-label="Jump to provision number 1 through 100"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] font-mono"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs font-semibold text-[var(--ultra-text-primary)] hover:border-[var(--ultra-accent)] transition-colors cursor-pointer"
                  >
                    Go
                  </button>
                </form>

                <div className="space-y-1">
                  {currentDoc.parts.map((part) => (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setGroupFilter('all');
                        scrollToElementById(part.id);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-md text-left hover:bg-white/[0.04] transition-colors flex items-baseline justify-between gap-2 cursor-pointer group"
                    >
                      <span className="text-[11px] text-[var(--ultra-text-secondary)] group-hover:text-[var(--ultra-text-primary)] leading-snug">
                        <span className="font-mono font-bold text-[var(--ultra-accent)] mr-1.5">
                          {part.code}.
                        </span>
                        {part.title.replace(/^Part [A-J] — /, '')}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--ultra-text-tertiary)] shrink-0">
                        §{part.provisionRange[0]}–{part.provisionRange[1]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Concise System Compliance Metadata */}
            <div className="px-2 space-y-2 text-[11px] text-[var(--ultra-text-tertiary)]">
              <div className="flex items-center gap-1.5 font-mono uppercase tracking-wider text-[10px]">
                <Globe2 className="w-3 h-3" />
                <span>Compliance Snapshot</span>
              </div>
              <p className="leading-relaxed text-[var(--ultra-text-secondary)]">
                Operated by ULTRAGLITCH under free non-commercial TMDB compliance principles. Formal corporate domicile &amp; TMDB written confirmation logged in Review Register.
              </p>
              <div className="pt-1 font-mono text-[10px] space-y-0.5">
                <div>Terms: {LEGAL_CONFIG_DEFAULTS.version}</div>
                <div>Archive: {LEGAL_CONFIG_DEFAULTS.archivedVersion}</div>
                <div>Desk: {LEGAL_CONFIG_DEFAULTS.contacts.legalEmail}</div>
              </div>
            </div>
          </aside>

          {/* Main Reading Canvas */}
          <main className="lg:col-span-8 max-w-3xl space-y-10">
            {activeTab === 'faq' ? (
              <div className="space-y-6">
                <div className="space-y-2 border-b border-[var(--ultra-border-subtle)] pb-5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--ultra-accent)]">
                    Transparent Knowledge Base
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-black text-[var(--ultra-text-primary)] tracking-tight">
                    Frequently Asked Legal &amp; Policy Questions
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
                    Clear explanations covering the December 2026 Terms overhaul, TMDB non-commercial compliance, CineSRC playback tracking, Fero AI, Patreon separation, and copyright intake.
                  </p>
                </div>
                <LegalFaqAccordion />
              </div>
            ) : currentDoc ? (
              <div className="space-y-8">
                {/* Editorial Document Header */}
                <div className="space-y-5 border-b border-[var(--ultra-border-subtle)] pb-7">
                  {/* Unboxed Institutional Metadata Strip */}
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs font-mono border-b border-[var(--ultra-border-subtle)] pb-4">
                    <div className="flex items-baseline gap-2">
                      <dt className="text-[var(--ultra-text-tertiary)] uppercase text-[10px] shrink-0">Version:</dt>
                      <dd className="text-[var(--ultra-text-primary)] font-semibold">{currentDoc.version}</dd>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <dt className="text-[var(--ultra-text-tertiary)] uppercase text-[10px] shrink-0">Status:</dt>
                      <dd className="text-[var(--ultra-accent)] font-semibold">
                        {currentDoc.status || 'Active'}
                      </dd>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <dt className="text-[var(--ultra-text-tertiary)] uppercase text-[10px] shrink-0">Effective:</dt>
                      <dd className="text-[var(--ultra-text-secondary)]">{currentDoc.effectiveDate}</dd>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <dt className="text-[var(--ultra-text-tertiary)] uppercase text-[10px] shrink-0">Reviewed:</dt>
                      <dd className="text-[var(--ultra-text-secondary)]">
                        {currentDoc.lastReviewed || currentDoc.lastUpdated}
                      </dd>
                    </div>
                  </dl>

                  <div className="space-y-2">
                    <h2 className="text-2xl sm:text-3xl font-black text-[var(--ultra-text-primary)] tracking-tight">
                      {currentDoc.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
                      {currentDoc.shortDescription}
                    </p>
                  </div>

                  {/* Archived v2.4.0 Notice */}
                  {activeTab === 'terms' && viewingArchive && currentDoc.archivedNotice && (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs sm:text-sm text-amber-200/90 space-y-2">
                      <p className="font-bold text-amber-300">Historical Reference Edition (v2.4.0 — August 2026)</p>
                      <p className="leading-relaxed">{currentDoc.archivedNotice}</p>
                    </div>
                  )}

                  {/* Scheduled Commencement & Non-Coercive Consent Banner (Terms December 2026 Edition) */}
                  {activeTab === 'terms' && !viewingArchive && (
                    <div className="p-4 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs text-[var(--ultra-text-secondary)] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[var(--ultra-text-primary)]">
                          Scheduled Commencement &amp; Genuine Consent Standard (Provisions 88 &amp; 100)
                        </span>
                        <span className="font-mono text-[10px] text-[var(--ultra-accent)]">
                          100 Provisions · Group A (1–85) + Group B (86–100)
                        </span>
                      </div>
                      <p className="leading-relaxed">
                        This December 2026 Edition is published in advance transparency status ahead of formal commencement. Viewing or continuing to browse ULTRA+ today does <strong>not</strong> record automatic or passive acceptance of these upcoming terms. All 100 provisions align with ULTRA+’s free, non-commercial TMDB operating model and link to open items in our{' '}
                        <button
                          type="button"
                          onClick={() => handleSelectTab('review-register')}
                          className="text-[var(--ultra-accent)] underline underline-offset-2 font-semibold cursor-pointer"
                        >
                          Legal &amp; Licensing Review Register
                        </button>
                        .
                      </p>
                    </div>
                  )}

                  {/* Search & Group Filters */}
                  <div className="space-y-3 pt-1" data-tv-zone="legal-filters">
                    <div className="relative">
                      <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ultra-text-tertiary)]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                          activeTab === 'terms' && !viewingArchive
                            ? 'Search across all 100 provisions by number (e.g. 42, 79), keyword, or topic (TMDB, Patreon, CineSRC, AI)...'
                            : `Filter sections within ${currentDoc.title}...`
                        }
                        className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs sm:text-sm text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search query"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ultra-text-tertiary)] hover:text-[var(--ultra-text-primary)] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {activeTab === 'terms' && !viewingArchive && (
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          {(
                            [
                              { id: 'all', label: 'All 100 Provisions' },
                              { id: 'A', label: 'Group A: Main (1–85)' },
                              { id: 'B', label: 'Group B: Supplementary (86–100)' }
                            ] as const
                          ).map((grp) => (
                            <button
                              key={grp.id}
                              type="button"
                              onClick={() => setGroupFilter(grp.id)}
                              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                                groupFilter === grp.id
                                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                                  : 'bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
                              }`}
                            >
                              {grp.label}
                            </button>
                          ))}
                        </div>
                        <span className="font-mono text-[11px] text-[var(--ultra-text-tertiary)]">
                          Showing {visibleProvisionCount} of {ALL_DECEMBER_2026_PROVISIONS.length} provisions
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* TERMS DECEMBER 2026 EDITION: STRUCTURED 100 PROVISIONS ACROSS PARTS A–J */}
                {activeTab === 'terms' && !viewingArchive && currentDoc.parts ? (
                  <div className="space-y-12">
                    {filteredParts.length === 0 ? (
                      <div className="py-12 text-center border border-[var(--ultra-border-subtle)] rounded-xl space-y-2">
                        <p className="text-sm font-semibold text-[var(--ultra-text-primary)]">
                          No provisions matched &ldquo;{searchQuery}&rdquo;.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setGroupFilter('all');
                          }}
                          className="text-xs font-semibold text-[var(--ultra-accent)] underline cursor-pointer"
                        >
                          Reset filters
                        </button>
                      </div>
                    ) : (
                      filteredParts.map((part, partIdx) => {
                        const prevPart = partIdx > 0 ? filteredParts[partIdx - 1] : null;
                        const isNewGroup = !prevPart || prevPart.group !== part.group;

                        return (
                          <div key={part.id} className="space-y-8">
                            {/* Group Divider Header */}
                            {isNewGroup && (
                              <div className="pt-2 pb-3 border-b-2 border-[var(--ultra-accent)]/40">
                                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--ultra-accent)] font-bold">
                                  {part.groupLabel}
                                </p>
                              </div>
                            )}

                            {/* Part Header */}
                            <section id={part.id} className="scroll-mt-24 space-y-6">
                              <div className="space-y-2 border-b border-[var(--ultra-border-subtle)] pb-4">
                                <div className="flex items-baseline justify-between gap-3">
                                  <h3 className="text-xl sm:text-2xl font-black text-[var(--ultra-text-primary)] tracking-tight">
                                    {part.title}
                                  </h3>
                                  <span className="font-mono text-xs text-[var(--ultra-text-tertiary)] shrink-0">
                                    § {part.provisionRange[0]}–{part.provisionRange[1]}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
                                  {part.summary}
                                </p>
                              </div>

                              {/* Editorial Hairline List of Provisions inside Part */}
                              <div className="divide-y divide-[var(--ultra-border-subtle)]">
                                {part.provisions.map((prov: LegalProvision) => {
                                  const isHighlighted = highlightedProvision === prov.number;
                                  return (
                                    <article
                                      key={prov.id}
                                      id={prov.id}
                                      className={`scroll-mt-24 py-6 first:pt-2 space-y-3 transition-colors ${
                                        isHighlighted
                                          ? 'bg-[var(--ultra-accent)]/[0.06] -mx-4 px-4 rounded-xl'
                                          : ''
                                      }`}
                                    >
                                      <div className="flex items-baseline gap-3">
                                        <span className="font-mono text-xs font-bold text-[var(--ultra-accent)] shrink-0">
                                          Provision {prov.number}
                                        </span>
                                        <h4 className="text-base sm:text-lg font-bold text-[var(--ultra-text-primary)] leading-snug">
                                          {prov.title}
                                        </h4>
                                      </div>

                                      <div className="space-y-3 text-sm text-[var(--ultra-text-secondary)] leading-[1.72]">
                                        {prov.paragraphs.map((para, pIdx) => (
                                          <p key={pIdx}>{para}</p>
                                        ))}
                                      </div>

                                      {prov.pendingLegalReview && (
                                        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2.5">
                                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                                          <div>
                                            <strong className="text-amber-300 font-semibold">
                                              Pending Human Legal Confirmation:{' '}
                                            </strong>
                                            <span>{prov.pendingLegalReview}</span>
                                          </div>
                                        </div>
                                      )}

                                      {prov.crossReferences && prov.crossReferences.length > 0 && (
                                        <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[var(--ultra-text-tertiary)]">
                                          <span className="uppercase tracking-wider">Cross-references:</span>
                                          {prov.crossReferences.map((ref, rIdx) => (
                                            <button
                                              key={rIdx}
                                              type="button"
                                              onClick={() => handleCrossReferenceClick(ref)}
                                              className="text-[var(--ultra-accent)] hover:underline cursor-pointer"
                                            >
                                              {ref}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </article>
                                  );
                                })}
                              </div>
                            </section>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  /* STANDARD DOCUMENTS, ARCHIVED v2.4.0 TERMS, & REVIEW REGISTER */
                  <div className="divide-y divide-[var(--ultra-border-subtle)]">
                    {filteredSections.map((section) => (
                      <section
                        key={section.id}
                        id={section.id}
                        className="scroll-mt-24 py-7 first:pt-1 space-y-4"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="text-lg sm:text-xl font-bold text-[var(--ultra-text-primary)]">
                            {section.title}
                          </h3>
                          {section.badge && (
                            <span className="font-mono text-[11px] text-[var(--ultra-accent)] shrink-0">
                              {section.badge}
                            </span>
                          )}
                        </div>

                        {section.paragraphs.map((p, idx) => (
                          <p
                            key={idx}
                            className="text-sm text-[var(--ultra-text-secondary)] leading-[1.72]"
                          >
                            {p}
                          </p>
                        ))}

                        {section.bulletPoints && section.bulletPoints.length > 0 && (
                          <ul className="space-y-2 text-sm text-[var(--ultra-text-secondary)] list-disc list-outside pl-5">
                            {section.bulletPoints.map((item, bIdx) => (
                              <li key={bIdx} className="leading-relaxed">
                                {item}
                              </li>
                            ))}
                          </ul>
                        )}

                        {section.subsections && (
                          <div className="space-y-4 pt-2">
                            {section.subsections.map((sub, sIdx) => (
                              <div
                                key={sIdx}
                                className="p-4 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] space-y-2"
                              >
                                <h4 className="font-bold text-xs sm:text-sm text-[var(--ultra-text-primary)]">
                                  {sub.title}
                                </h4>
                                <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--ultra-text-secondary)] list-disc list-outside pl-4">
                                  {sub.items.map((item, iIdx) => (
                                    <li key={iIdx} className="leading-relaxed">
                                      {item}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        )}

                        {section.callout && (
                          <div
                            className={`p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-3 mt-3 ${
                              section.callout.type === 'important'
                                ? 'bg-rose-500/10 border-rose-500/20 text-rose-200'
                                : section.callout.type === 'warning'
                                ? 'bg-amber-500/10 border-amber-500/20 text-amber-200'
                                : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-200'
                            }`}
                          >
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold block mb-0.5">{section.callout.title}</span>
                              <p className="leading-relaxed opacity-90">{section.callout.text}</p>
                            </div>
                          </div>
                        )}
                      </section>
                    ))}
                  </div>
                )}

                {/* Review Register Interactive Compliance Table */}
                {activeTab === 'review-register' && (
                  <div className="divide-y divide-[var(--ultra-border-subtle)] border-t border-[var(--ultra-border-subtle)]" data-tv-zone="legal-review-register">
                    {LEGAL_REVIEW_REGISTER.map((item) => (
                      <article key={item.id} className="py-6 space-y-2.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-mono text-xs text-[var(--ultra-accent)] font-bold">
                            {item.category}
                          </span>
                          <span className="font-mono text-[11px] text-amber-300">
                            {item.status}
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-[var(--ultra-text-primary)]">
                          {item.title}
                        </h3>
                        <p className="text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
                          {item.description}
                        </p>
                        <p className="text-xs sm:text-sm text-[var(--ultra-text-primary)]">
                          <strong>Required Action: </strong>
                          <span className="text-[var(--ultra-text-secondary)]">{item.actionRequired}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                          <span className="text-[var(--ultra-text-tertiary)]">Affected Terms:</span>
                          {item.provisionNumbers.map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() => handleCrossReferenceClick(`Provision ${num}`)}
                              className="text-[var(--ultra-accent)] hover:underline cursor-pointer"
                            >
                              Provision {num}
                            </button>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {/* Interactive Copyright Intake Form on Copyright Tab */}
                {activeTab === 'copyright' && (
                  <div className="pt-4">
                    <CopyrightNoticeForm />
                  </div>
                )}
              </div>
            ) : null}
          </main>
        </div>
      </div>

      {/* Back to Top Control */}
      {showBackToTop && (
        <div data-tv-zone="legal-back-to-top">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Back to top"
            className="fixed bottom-20 right-5 sm:bottom-8 sm:right-8 z-40 px-3.5 py-2.5 rounded-full bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs font-semibold text-[var(--ultra-text-primary)] shadow-lg hover:border-[var(--ultra-accent)] transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5 text-[var(--ultra-accent)]" />
            <span>Top</span>
          </button>
        </div>
      )}
    </div>
  );
};
