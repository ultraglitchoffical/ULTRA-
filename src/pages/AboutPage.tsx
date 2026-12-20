import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Search,
  ChevronDown,
  ChevronUp,
  Check,
  DollarSign,
  TrendingDown,
  RotateCw,
  HelpCircle,
  Film,
  Flame,
  Award,
  Globe,
  Compass,
  MessageCircle
} from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { MovieMarquee } from '../components/about/MovieMarquee';
import { UltraglitchLogo } from '../components/ui/UltraglitchLogo';
import { PatreonSupportButton } from '../components/ui/PatreonSupportButton';
import { SUPPORT_COPY } from '../config/support';

interface FAQItem {
  id: string;
  category: 'general' | 'ai_taste' | 'watch_party' | 'security' | 'playback' | 'savings';
  question: string;
  answer: string;
}

// Famous, universally recognized, and legendary movies & series for background watermarks
const KNOWN_CINEMA_TITLES = [
  "Dune: Part Two",
  "Succession",
  "The Last of Us",
  "Oppenheimer",
  "Game of Thrones",
  "Interstellar",
  "The Dark Knight",
  "Inception",
  "Breaking Bad",
  "Stranger Things",
  "The White Lotus",
  "House of the Dragon",
  "Chernobyl",
  "Severance",
  "The Bear",
  "Euphoria",
  "Everything Everywhere All at Once",
  "Gladiator II",
  "Barbie",
  "The Matrix",
  "Spider-Man: Across the Spider-Verse",
  "True Detective",
  "The Sopranos",
  "Mad Men",
  "The Batman",
  "Shōgun",
  "The Lord of the Rings"
];

export const AboutPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'About ULTRA+ — Next-Generation Cinematic Streaming & Watch Parties',
    description: 'Learn about ULTRA+: our TMDB-powered cinematic discovery platform, real-time synchronized Watch Parties with Google Meet integration, and Fero AI intelligence.',
    path: '/about',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About ULTRA+', path: '/about' }
    ]
  });

  // State for randomized movie titles (refreshes monthly by default, can be randomized on-demand)
  const [featuredTitles, setFeaturedTitles] = useState<string[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // FAQ State
  const [activeFaqCategory, setActiveFaqCategory] = useState<string>('all');
  const [faqSearchQuery, setFaqSearchQuery] = useState<string>('');
  const [expandedFaqs, setExpandedFaqs] = useState<Record<string, boolean>>({
    'gen-1': true,
    'sav-1': true,
    'ai-1': true
  });

  // Subscription Calculator State
  const [selectedServices, setSelectedServices] = useState<Record<string, boolean>>({
    netflix: true,
    max: true,
    disney: true,
    hulu: true,
    prime: false,
    apple: false,
    paramount: false
  });

  const streamingServices = [
    { id: 'netflix', name: 'Netflix Premium', price: 22.99, logo: '🍿' },
    { id: 'max', name: 'Max Ultimate', price: 19.99, logo: '🎭' },
    { id: 'disney', name: 'Disney+ Premium', price: 15.99, logo: '🏰' },
    { id: 'hulu', name: 'Hulu No Ads', price: 17.99, logo: '📺' },
    { id: 'prime', name: 'Amazon Prime Video', price: 14.99, logo: '📦' },
    { id: 'apple', name: 'Apple TV+', price: 9.99, logo: '🍏' },
    { id: 'paramount', name: 'Paramount+ with Showtime', price: 11.99, logo: '🏔️' }
  ];

  // Deterministic monthly + session randomization generator
  const generateTitles = (forceRandom = false) => {
    let pool = [...KNOWN_CINEMA_TITLES];
    
    if (!forceRandom) {
      // Monthly seed logic
      const date = new Date();
      const seed = date.getFullYear() * 12 + date.getMonth();
      
      // Seeded shuffle
      pool = pool.sort((a, b) => {
        const scoreA = (a.charCodeAt(0) * seed) % pool.length;
        const scoreB = (b.charCodeAt(0) * seed) % pool.length;
        return scoreA - scoreB;
      });
    } else {
      // Direct session shuffle
      pool = pool.sort(() => Math.random() - 0.5);
    }
    
    return pool.slice(0, 5);
  };

  // Initialize titles on mount
  useEffect(() => {
    setFeaturedTitles(generateTitles(false));
    window.scrollTo(0, 0);
  }, []);

  // Handle manual randomize click
  const handleRandomize = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setFeaturedTitles(generateTitles(true));
      setIsRefreshing(false);
    }, 400);
  };

  const monthlySavings = useMemo(() => {
    return streamingServices.reduce((sum, service) => {
      return selectedServices[service.id] ? sum + service.price : sum;
    }, 0);
  }, [selectedServices]);

  const yearlySavings = useMemo(() => {
    return monthlySavings * 12;
  }, [monthlySavings]);

  const toggleService = (id: string) => {
    setSelectedServices((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const toggleFaq = (id: string) => {
    setExpandedFaqs((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const faqCategories = [
    { id: 'all', label: 'All Questions' },
    { id: 'savings', label: '💰 Zero Subscription & Free Streaming' },
    { id: 'ai_taste', label: '🤖 Gemini & Fero AI' },
    { id: 'general', label: '🍿 General & Catalog' },
    { id: 'watch_party', label: '🎉 Watch Party & Co-Viewing' },
    { id: 'security', label: '🔒 Security & Privacy' },
    { id: 'playback', label: '📺 Playback & Devices' }
  ];

  const faqsList: FAQItem[] = [
    {
      id: 'sav-1',
      category: 'savings',
      question: 'Is ULTRA+ really 100% free? Are there any hidden fees or forced monthly subscriptions?',
      answer:
        'Yes! ULTRA+ is 100% free to use. There are zero monthly subscription charges, zero hidden credit card sign-ups, and zero paywalls blocking access to movie or TV title discovery, watch parties, Fero AI prompts, or playback streaming.'
    },
    {
      id: 'sav-2',
      category: 'savings',
      question: 'How does ULTRA+ help me battle "Subscription Fatigue" and cut my monthly bills?',
      answer:
        'The average consumer now spends over $100–$150 per month across 5–7 fragmented streaming apps (Netflix, Max, Disney+, Hulu, Prime Video, Apple TV+, etc.). ULTRA+ unites the entire global catalog into a single, sleek cinema dashboard. By routing streams through open media protocols and public networks, ULTRA+ allows you to watch high-definition movies and series completely free without maintaining multiple recurring subscriptions.'
    },
    {
      id: 'sav-3',
      category: 'savings',
      question: 'Will ULTRA+ ever charge for core streaming or require a credit card?',
      answer:
        'No. ULTRA+ was built on the fundamental philosophy that cinematic entertainment and AI-guided discovery should be accessible to everyone worldwide without restrictive paywalls or predatory monthly billing cycles.'
    },
    {
      id: 'ai-1',
      category: 'ai_taste',
      question: 'What AI powers Fero AI in ULTRA+, and what is Gemini Cinema Intelligence?',
      answer:
        'Fero AI is powered by ultra-fast Gemini Flash & Gemini Cinema AI Intelligence models. This multi-modal AI architecture allows Fero to understand complex, natural language conversational prompts with high sub-second speed. Whether you ask for "A rain-soaked 90s cyberpunk noir with a twist ending" or "A feel-good family comedy set in Italy", Gemini analyzes thousands of narrative tropes, director filmographies, and user taste vectors to deliver precise recommendations.'
    },
    {
      id: 'ai-2',
      category: 'ai_taste',
      question: 'How does Fero AI differ from standard keyword search bars on other sites?',
      answer:
        'Standard search bars rely on rigid text matching for exact titles or actor names. Fero AI powered by Gemini understands emotional context, subtext, cinematic atmosphere, pacing, mood, and nuanced story elements. You can talk to Fero like a legendary film critic who knows every movie ever made.'
    },
    {
      id: 'ai-3',
      category: 'ai_taste',
      question: 'How does the Taste Engine calculate my personalized recommendation scores?',
      answer:
        'The ULTRA+ Taste Engine uses a multidimensional affinity matrix. It analyzes explicit feedback (star ratings, liked genres, favorite actors, IMDb imports) alongside implicit signals (completion rates, skipped content, rewatch frequency) to construct a mathematical taste vector that dynamically ranks every row on your homepage.'
    },
    {
      id: 'ai-4',
      category: 'ai_taste',
      question: 'Can I import my existing IMDb ratings and watchlists into ULTRA+?',
      answer:
        'Yes! Navigate to Settings -> IMDb Data Import to upload your exported CSV files from IMDb. ULTRA+ instantly ingests your ratings, converts them into taste signals, and calibrates your recommendation rows automatically.'
    },
    {
      id: 'gen-1',
      category: 'general',
      question: 'What is ULTRA+ and how does it differ from traditional streaming services?',
      answer:
        'ULTRA+ is a next-generation entertainment discovery and co-viewing platform developed and operated by ULTRAGLITCH. It unites metadata intelligence, Gemini AI recommendations, co-viewing watch parties, and seamless video playback integration into a single zero-subscription hub.'
    },
    {
      id: 'gen-2',
      category: 'general',
      question: 'Does ULTRA+ host video files or original media content on its own servers?',
      answer:
        'No. ULTRA+ functions strictly as an data aggregation, organization, and presentation layer. We do not host, store, or upload media files on our infrastructure. Instead, ULTRA+ integrates with global open metadata APIs (such as TMDB) and securely routes playback through third-party streaming providers and public video servers.'
    },
    {
      id: 'gen-3',
      category: 'general',
      question: 'Where does ULTRA+ get its movie, show, and cast metadata?',
      answer:
        'All title metadata, posters, backdrops, release dates, cast filmographies, trailer links, and plot synopses are continuously synchronized in real-time with The Movie Database (TMDB) open REST API endpoints.'
    },
    {
      id: 'wp-1',
      category: 'watch_party',
      question: 'How does the Watch Party feature work?',
      answer:
        'Watch Party allows you to create a virtual screening room for any movie or TV episode. Once created, you receive a shareable room link. All participants in the room experience server-synchronized playback, meaning play, pause, seek, and episode switches happen simultaneously across all devices.'
    },
    {
      id: 'wp-2',
      category: 'watch_party',
      question: 'How many participants can join a single Watch Party room?',
      answer:
        'Standard Watch Party rooms support up to 50 concurrent participants with real-time text chat, emoji reaction overlays, and interactive soundboard effects. Host privilege modes allow room creators to restrict control permissions if desired.'
    },
    {
      id: 'sec-1',
      category: 'security',
      question: 'How does ULTRA+ protect my privacy and personal viewing data?',
      answer:
        'Privacy is a core pillar of ULTRA+. Your watch history, profile information, and AI conversations are securely isolated in your account. We never sell, rent, or trade viewing telemetry with third-party advertising networks.'
    },
    {
      id: 'sec-2',
      category: 'security',
      question: 'What security measures are implemented for active account sessions?',
      answer:
        'ULTRA+ tracks active sign-in sessions with device identifiers, browser specifications, IP addresses, and geographic locations. Through the Security & Data Privacy dashboard in Settings, you can inspect active devices and revoke unauthorized sign-ins with a single click.'
    },
    {
      id: 'sec-3',
      category: 'security',
      question: 'How does Kids Mode work and how is content restricted?',
      answer:
        'Kids Mode transforms the entire application interface into a safe, parental-pin-locked environment that strictly filters out R-rated, TV-MA, and explicit content. Parents can lock Kids Mode with a 4-digit security PIN so younger viewers cannot exit without parental permission.'
    },
    {
      id: 'play-1',
      category: 'playback',
      question: 'What devices and browsers are supported by ULTRA+?',
      answer:
        'ULTRA+ is optimized for modern web browsers including Google Chrome, Safari, Mozilla Firefox, Microsoft Edge, and Brave across Desktop (Windows, macOS, Linux), Mobile (iOS, Android), Tablets, and Smart TV browser interfaces.'
    },
    {
      id: 'play-2',
      category: 'playback',
      question: 'What should I do if a stream fails to load or experiences buffering?',
      answer:
        'If a stream experiences buffering or player issues, click the "Switch Server" button inside the video player header. ULTRA+ maintains redundant stream provider fallbacks to ensure uninterrupted playback.'
    },
    {
      id: 'play-3',
      category: 'playback',
      question: 'Which browsers or ad blockers are recommended for smooth streaming?',
      answer:
        'To prevent intrusive pop-up windows and tab redirects from third-party streaming hosts, we recommend browsers with built-in ad blocking: Opera, Opera Air, Opera GX, or Brave. Alternatively, install the free uBlock Origin extension on Google Chrome, Microsoft Edge, or Mozilla Firefox.'
    }
  ];

  const filteredFaqs = useMemo(() => {
    return faqsList.filter((item) => {
      const matchesCategory = activeFaqCategory === 'all' || item.category === activeFaqCategory;
      const matchesSearch =
        item.question.toLowerCase().includes(faqSearchQuery.toLowerCase()) ||
        item.answer.toLowerCase().includes(faqSearchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [activeFaqCategory, faqSearchQuery]);

  return (
    <div className="min-h-screen bg-[#04060A] pt-24 pb-32 text-slate-300 antialiased overflow-hidden select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-16">
        
        {/* =========================================================
            1. HERO HEADER: HBO MAX EDITORIAL BRUSH
           ========================================================= */}
        <div className="relative pt-6 pb-10 border-b border-white/5">
          <div className="absolute -top-12 -left-12 w-[600px] h-[300px] bg-gradient-to-tr from-violet-600/10 via-indigo-600/5 to-transparent blur-3xl rounded-full pointer-events-none" />
          
          <div className="max-w-4xl space-y-6 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-black text-slate-300 uppercase tracking-widest shadow-lg">
              <Sparkles className="w-3 h-3 text-indigo-400 animate-pulse" />
              <span>Free Cinematic Protocol</span>
            </div>

            <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight leading-[1.05] font-sans">
              ABOUT <span className="bg-gradient-to-r from-indigo-200 via-indigo-400 to-violet-500 bg-clip-text text-transparent">ULTRA+</span>
            </h1>
            
            <p className="text-sm sm:text-base text-slate-400 font-normal leading-relaxed max-w-3xl">
              ULTRA+ is a next-generation, subscription-free discovery and co-viewing ecosystem. Powered by Gemini Cinema Intelligence and TMDB global metadata, we unify fragmented media ecosystems into a pristine widescreen viewport.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1" data-tv-zone="about-hero-cta">
              <button
                onClick={() => onNavigate('/')}
                className="px-6 py-3 rounded-full bg-white hover:bg-slate-200 active:scale-95 text-black font-extrabold text-[11px] tracking-widest uppercase transition-all cursor-pointer shadow-xl"
              >
                Go to Cinema
              </button>
              <button
                onClick={() => {
                  const element = document.getElementById('faqs');
                  element?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-6 py-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-white font-extrabold text-[11px] tracking-widest uppercase transition-all cursor-pointer"
              >
                Read FAQs
              </button>
            </div>
          </div>
        </div>

        {/* =========================================================
            2. TWO-COLUMN ASSYMETRIC LAYOUT (HBO MAX INSPIRED)
           ========================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-16 items-start">
          
          {/* ==================== LEFT COLUMN (7 COLS): CORE MISSION & PLATFORM MATH ==================== */}
          <div className="lg:col-span-7 space-y-16">
            
            {/* COMPANY IDENTITY & OWNERSHIP SECTION */}
            <div className="p-6 sm:p-7 rounded-3xl bg-white/[0.02] border border-white/10 space-y-3 relative overflow-hidden">
              <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block">
                Company &amp; Governance
              </span>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    ULTRA+ is a product of ULTRAGLITCH
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    ULTRA+ is developed and operated by ULTRAGLITCH.
                  </p>
                </div>
                <div className="px-4 py-2.5 rounded-2xl bg-black/60 border border-white/15 shrink-0 flex items-center justify-center">
                  <UltraglitchLogo size="sm" />
                </div>
              </div>
            </div>

            {/* SUPPORT THE FUTURE OF ULTRA+ SECTION */}
            <section
              aria-labelledby="support-future-heading"
              className="p-6 sm:p-7 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4"
            >
              <div className="space-y-1.5">
                <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block">
                  Community Support
                </span>
                <h2 id="support-future-heading" className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {SUPPORT_COPY.aboutHeading}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {SUPPORT_COPY.aboutDescription}
                </p>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {SUPPORT_COPY.voluntaryDisclosure}
              </p>

              <div className="pt-1" data-tv-zone="about-support">
                <PatreonSupportButton variant="about" />
              </div>
            </section>

            {/* PLATFORM MISSION SECTION */}
            <div className="space-y-6">
              <div className="space-y-2">
                <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block">Philosophical Foundation</span>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Defeating Subscription Fatigue
                </h2>
              </div>

              <div className="text-slate-400 text-xs sm:text-sm space-y-4 leading-relaxed font-normal">
                <p>
                  Today, cinematic content is fractured across an endless parade of walled-off digital hubs. The average consumer pays over <strong>$120 every month</strong> simply to browse catalog suggestions, managing multiple password sheets and facing forced commercial interruptions.
                </p>
                <div className="p-5 my-6 rounded-2xl bg-gradient-to-r from-indigo-950/20 via-indigo-950/10 to-transparent border-l-2 border-indigo-500 space-y-2">
                  <p className="text-xs font-bold text-white italic">
                    "ULTRA+ was established as an open-media framework to return catalog unification, deep multi-modal AI reasoning, and high-definition streams back to the public domain without paywalls."
                  </p>
                  <span className="text-[9px] font-black text-indigo-400 tracking-wider uppercase block">— The ULTRA+ Architecture Manifesto</span>
                </div>
                <p>
                  By deploying a serverless data layer linked directly to global REST metadata repositories and integrating with distributed web streaming providers, ULTRA+ creates a seamless, ad-free streaming bridge. We bypass rigid subscription traps, giving you absolute control over your visual queue.
                </p>
              </div>

              {/* Mission Statistics Row */}
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/5">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 block">Unified Catalog</span>
                  <p className="text-xl font-extrabold text-white">750k+</p>
                  <span className="text-[9px] text-slate-400 block">Movies & Shows</span>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 block">AI Sub-second</span>
                  <p className="text-xl font-extrabold text-indigo-300">0.4s</p>
                  <span className="text-[9px] text-slate-400 block">Gemini Flash Speed</span>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 block">Playback Lag</span>
                  <p className="text-xl font-extrabold text-emerald-400">0ms</p>
                  <span className="text-[9px] text-slate-400 block">Zero Buffering</span>
                </div>
              </div>
            </div>

            {/* INTERACTIVE SAVINGS CALCULATOR */}
            <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-[#0c0f17]/90 to-[#04060A] border border-indigo-500/10 shadow-2xl space-y-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/5 blur-3xl rounded-full pointer-events-none" />

              <div className="space-y-1.5 pb-4 border-b border-white/15">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase tracking-wider">
                  <DollarSign className="w-3 h-3" />
                  <span>Subscription Fatality</span>
                </div>
                <h3 className="text-xl font-black text-white tracking-tight">
                  Calculate Your Monthly Leakage
                </h3>
                <p className="text-xs text-slate-400">
                  Select your current active paid streaming networks to calculate the annual capital saved with ULTRA+.
                </p>
              </div>

              {/* Service Grid Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-tv-zone="about-calc-services">
                {streamingServices.map((service) => {
                  const isSelected = selectedServices[service.id];
                  return (
                    <button
                      key={service.id}
                      onClick={() => toggleService(service.id)}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-indigo-500/10 border-indigo-500/30 text-white shadow-lg'
                          : 'bg-white/[0.01] border-white/5 text-slate-400 hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-lg shrink-0">{service.logo}</span>
                        <div>
                          <p className="text-xs font-bold text-white">{service.name}</p>
                          <p className="text-[10px] text-slate-400">${service.price.toFixed(2)}/mo</p>
                        </div>
                      </div>

                      <div className={`w-4 h-4 rounded-full flex items-center justify-center border transition-colors ${
                        isSelected ? 'bg-indigo-500 border-indigo-400 text-black' : 'border-white/20'
                      }`}>
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Final Savings Metric banner */}
              <div className="p-4 rounded-2xl bg-indigo-950/20 border border-indigo-500/20 flex flex-col sm:flex-row items-center justify-between gap-4" data-tv-zone="about-calc-cta">
                <div className="space-y-0.5">
                  <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Calculated Capital Retained</p>
                  <p className="text-2xl font-black text-white">${yearlySavings.toFixed(2)} / yr saved</p>
                  <p className="text-[10px] text-slate-400">(${monthlySavings.toFixed(2)} saved every calendar month)</p>
                </div>
                
                <button
                  onClick={() => onNavigate('/')}
                  className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-black font-extrabold text-[10px] tracking-widest uppercase transition-colors shrink-0 shadow-md cursor-pointer"
                >
                  Stream Free Now
                </button>
              </div>
            </div>

            {/* COMPARISON TABLE */}
            <div className="space-y-6">
              <div className="space-y-1">
                <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block">Comparative Framework</span>
                <h3 className="text-xl font-black text-white tracking-tight">
                  Feature Ledger Matrix
                </h3>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/5 bg-white/[0.01]">
                <table className="w-full text-left border-collapse min-w-[500px]">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] text-slate-400 uppercase font-bold bg-white/[0.02]">
                      <th className="py-3 px-4">Feature Set</th>
                      <th className="py-3 px-4 text-indigo-300 bg-indigo-500/5 font-black text-xs">ULTRA+</th>
                      <th className="py-3 px-4">Other Sites</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs font-normal">
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Monthly Fee</td>
                      <td className="py-3 px-4 font-black text-indigo-300 bg-indigo-500/5">$0.00 (Lifetime Free)</td>
                      <td className="py-3 px-4 text-slate-500">$15.99 – $23.00 / mo</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Metadata Coverage</td>
                      <td className="py-3 px-4 font-semibold text-white bg-indigo-500/5">Unified Global (TMDB API)</td>
                      <td className="py-3 px-4 text-slate-500">Walled Garden Isolated</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">AI Search Integration</td>
                      <td className="py-3 px-4 font-bold text-indigo-400 bg-indigo-500/5">Gemini Conversational Agent</td>
                      <td className="py-3 px-4 text-slate-500">Rigid Static Keyword Box</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Shared Co-Viewing</td>
                      <td className="py-3 px-4 font-semibold text-white bg-indigo-500/5">Built-In Synced Watch Rooms</td>
                      <td className="py-3 px-4 text-slate-500">None / Discontinued</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-white">Telemetry & Adverts</td>
                      <td className="py-3 px-4 font-bold text-white bg-indigo-500/5">Zero Trackers / Ads Gated</td>
                      <td className="py-3 px-4 text-slate-500">Heavy Ads / Cookies Traced</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* ==================== RIGHT COLUMN (5 COLS): MARQUEE, CORE FEATURES & FAQS ==================== */}
          <div className="lg:col-span-5 space-y-16">
            
            {/* INTERACTIVE MOVIEMARQUEE COMPONENT CONTAINER */}
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block">Interactive Live Canvas</span>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Cinematic Motion Wall
                </h2>
              </div>
              
              {/* Injecting our newly developed beautiful MovieMarquee component */}
              <MovieMarquee />
            </div>

            {/* CORE MOVIE-ANCHORED FEATURES LIST */}
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-3" data-tv-zone="about-anchors-header">
                <div className="space-y-1">
                  <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block">Capabilities Showcase</span>
                  <h3 className="text-lg font-black text-white tracking-tight">
                    Unified Platform Engine
                  </h3>
                </div>

                <button
                  onClick={handleRandomize}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white cursor-pointer transition-all disabled:opacity-50"
                  title="Randomize the movie titles watermarked behind features"
                >
                  <RotateCw className={`w-2.5 h-2.5 text-indigo-400 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Shuffle Anchors</span>
                </button>
              </div>

              {/* Grid with 5 beautiful visual blocks using dynamically randomized background title watermarks */}
              <div className="space-y-4">
                
                {/* Feature 1 */}
                <div className="relative overflow-hidden p-6 rounded-2xl bg-white/[0.01] hover:bg-white/[0.02] border border-white/5 transition-all duration-300 group flex flex-col justify-between min-h-[160px]">
                  {/* Large background watermark text */}
                  <div className="absolute right-3 bottom-1 text-[54px] font-black leading-none uppercase select-none pointer-events-none text-white/[0.015] group-hover:text-white/[0.025] tracking-tighter transition-all duration-500 break-all max-w-[200px]">
                    {featuredTitles[0] || "Dune"}
                  </div>
                  <div className="space-y-2 relative z-10">
                    <span className="inline-block px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 text-[8px] font-black uppercase tracking-wider">
                      Anchor: {featuredTitles[0] || "Dune"}
                    </span>
                    <h4 className="text-xs sm:text-sm font-black text-white">Free HD Catalog Search</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Instant access to global movie arrays without rigid password walls or credit cards.
                    </p>
                  </div>
                </div>

                {/* Feature 2 */}
                <div className="relative overflow-hidden p-6 rounded-2xl bg-white/[0.01] hover:bg-white/[0.02] border border-white/5 transition-all duration-300 group flex flex-col justify-between min-h-[160px]">
                  <div className="absolute right-3 bottom-1 text-[54px] font-black leading-none uppercase select-none pointer-events-none text-white/[0.015] group-hover:text-white/[0.025] tracking-tighter transition-all duration-500 break-all max-w-[200px]">
                    {featuredTitles[1] || "Succession"}
                  </div>
                  <div className="space-y-2 relative z-10">
                    <span className="inline-block px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 text-[8px] font-black uppercase tracking-wider">
                      Anchor: {featuredTitles[1] || "Succession"}
                    </span>
                    <h4 className="text-xs sm:text-sm font-black text-white">Fero AI powered by Gemini</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Converse in raw human phrasing. Fero reads movie moods, cinematic tracking, and subtexts.
                    </p>
                  </div>
                </div>

                {/* Feature 3 */}
                <div className="relative overflow-hidden p-6 rounded-2xl bg-white/[0.01] hover:bg-white/[0.02] border border-white/5 transition-all duration-300 group flex flex-col justify-between min-h-[160px]">
                  <div className="absolute right-3 bottom-1 text-[54px] font-black leading-none uppercase select-none pointer-events-none text-white/[0.015] group-hover:text-white/[0.025] tracking-tighter transition-all duration-500 break-all max-w-[200px]">
                    {featuredTitles[2] || "Last of Us"}
                  </div>
                  <div className="space-y-2 relative z-10">
                    <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[8px] font-black uppercase tracking-wider">
                      Anchor: {featuredTitles[2] || "The Last of Us"}
                    </span>
                    <h4 className="text-xs sm:text-sm font-black text-white">Co-Viewing Watch Rooms</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Host groups of 50 in real-time synchronized video playback with live emoji sounds.
                    </p>
                  </div>
                </div>

                {/* Feature 4 */}
                <div className="relative overflow-hidden p-6 rounded-2xl bg-white/[0.01] hover:bg-white/[0.02] border border-white/5 transition-all duration-300 group flex flex-col justify-between min-h-[160px]">
                  <div className="absolute right-3 bottom-1 text-[54px] font-black leading-none uppercase select-none pointer-events-none text-white/[0.015] group-hover:text-white/[0.025] tracking-tighter transition-all duration-500 break-all max-w-[200px]">
                    {featuredTitles[3] || "Oppenheimer"}
                  </div>
                  <div className="space-y-2 relative z-10">
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 text-[8px] font-black uppercase tracking-wider">
                      Anchor: {featuredTitles[3] || "Oppenheimer"}
                    </span>
                    <h4 className="text-xs sm:text-sm font-black text-white">IMDb 1-Click CSV Import</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Ingest years of rating files to immediately calibrate personal homepage recommendation rows.
                    </p>
                  </div>
                </div>

                {/* Feature 5 */}
                <div className="relative overflow-hidden p-6 rounded-2xl bg-white/[0.01] hover:bg-white/[0.02] border border-white/5 transition-all duration-300 group flex flex-col justify-between min-h-[160px]">
                  <div className="absolute right-3 bottom-1 text-[54px] font-black leading-none uppercase select-none pointer-events-none text-white/[0.015] group-hover:text-white/[0.025] tracking-tighter transition-all duration-500 break-all max-w-[200px]">
                    {featuredTitles[4] || "Sopranos"}
                  </div>
                  <div className="space-y-2 relative z-10">
                    <span className="inline-block px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 text-[8px] font-black uppercase tracking-wider">
                      Anchor: {featuredTitles[4] || "Sopranos"}
                    </span>
                    <h4 className="text-xs sm:text-sm font-black text-white">Kids Mode & Privacy Sovereignty</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Control device telemetry, lock profile pages with PINs, and isolate browsing telemetry.
                    </p>
                  </div>
                </div>

              </div>
            </div>

            {/* EXTENSIVE FREQUENTLY ASKED QUESTIONS (FAQs) */}
            <div className="space-y-6 pt-6" id="faqs">
              <div className="space-y-1">
                <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block">Interactive Knowledge Base</span>
                <h3 className="text-lg font-black text-white tracking-tight">
                  Frequently Asked Questions
                </h3>
              </div>

              {/* FAQ Search Inputs */}
              <div className="space-y-3">
                <div className="relative" data-tv-zone="about-faq-search">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={faqSearchQuery}
                    onChange={(e) => setFaqSearchQuery(e.target.value)}
                    placeholder="Search FAQs (e.g., Gemini, subscription)..."
                    className="w-full pl-9 pr-4 py-2 rounded-xl bg-white/[0.01] border border-white/5 text-[11px] text-white placeholder-slate-600 outline-none focus:border-indigo-500 focus:bg-white/[0.03] transition-all"
                  />
                </div>

                {/* FAQ Category Badges */}
                <div className="flex gap-1.5 overflow-x-auto scrollbar-none pb-1" data-tv-zone="about-faq-cats">
                  {faqCategories.slice(0, 4).map((cat) => {
                    const active = activeFaqCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setActiveFaqCategory(cat.id)}
                        className={`px-2.5 py-1 rounded-lg text-[9px] font-black whitespace-nowrap cursor-pointer transition-all ${
                          active
                            ? 'bg-indigo-500 text-black shadow-md'
                            : 'bg-white/[0.01] text-slate-400 hover:bg-white/[0.03] border border-white/5'
                        }`}
                      >
                        {cat.id === 'all' ? 'All' : cat.label.replace(/^[^\s]+\s+/, '')}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* FAQ Accordions list */}
              <div className="space-y-2.5" data-tv-zone="about-faq-list">
                {filteredFaqs.slice(0, 6).map((faq) => {
                  const isOpen = Boolean(expandedFaqs[faq.id]);
                  return (
                    <div
                      key={faq.id}
                      className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                        isOpen
                          ? 'bg-white/[0.02] border-indigo-500/30 shadow-md'
                          : 'bg-white/[0.01] border-white/5 hover:bg-white/[0.02]'
                      }`}
                    >
                      <button
                        onClick={() => toggleFaq(faq.id)}
                        className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <span className="text-[11px] sm:text-xs font-bold text-white leading-snug">
                          {faq.question}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-4 pt-1 text-[10px] sm:text-[11px] text-slate-400 leading-relaxed border-t border-white/5 bg-black/20">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
};
