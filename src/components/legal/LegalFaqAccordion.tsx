// ULTRA+ Legal & Platform Transparency FAQ Accordion
// Interactive search, category filters, and clear transparent answers

import React, { useState, useMemo } from 'react';
import { ChevronDown, Search, HelpCircle, Sparkles, Filter } from 'lucide-react';
import { LEGAL_FAQS } from '../../data/legalContent';
import { LegalFAQ } from '../../types/legal';

export const LegalFaqAccordion: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [openItems, setOpenItems] = useState<Set<string>>(() => new Set(['faq-1', 'faq-2']));

  const categories = [
    { id: 'all', label: 'All Questions' },
    { id: 'december_2026', label: 'December 2026 Overhaul' },
    { id: 'ownership', label: 'Ownership & Hosting' },
    { id: 'tmdb_imdb', label: 'TMDB & IMDb' },
    { id: 'providers', label: 'Playback Providers' },
    { id: 'free_access', label: 'Free Access & Patreon' },
    { id: 'fero_ai', label: 'Fero AI' },
    { id: 'copyright', label: 'Copyright Reports' },
    { id: 'privacy_data', label: 'Privacy & Data' }
  ];

  const filteredFaqs = useMemo(() => {
    return LEGAL_FAQS.filter(faq => {
      const matchesCategory = selectedCategory === 'all' || faq.category === selectedCategory;
      const matchesQuery =
        searchQuery.trim() === '' ||
        faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
        faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesQuery;
    });
  }, [searchQuery, selectedCategory]);

  const toggleItem = (id: string) => {
    setOpenItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3" data-tv-zone="legal-faq-search">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ultra-text-tertiary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search legal questions (e.g. copyright, TMDB, Patreon, servers)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs sm:text-sm text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
          />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none" data-tv-zone="legal-faq-cats">
        {categories.map(cat => {
          const isActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] shadow-md'
                  : 'bg-[var(--ultra-bg-secondary)] text-[var(--ultra-text-secondary)] border border-[var(--ultra-border-subtle)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* FAQ Items */}
      {filteredFaqs.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-tertiary)]">
          <HelpCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-medium">No matching legal questions found.</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="mt-3 text-xs text-[var(--ultra-accent)] hover:underline font-bold"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-3" data-tv-zone="legal-faq-list">
          {filteredFaqs.map(faq => {
            const isOpen = openItems.has(faq.id);
            return (
              <div
                key={faq.id}
                className="rounded-2xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] overflow-hidden transition-all duration-200"
              >
                <button
                  onClick={() => toggleItem(faq.id)}
                  className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-white/[0.02] transition-colors"
                >
                  <span className="font-bold text-xs sm:text-sm text-[var(--ultra-text-primary)] leading-snug">
                    {faq.question}
                  </span>
                  <div
                    className={`w-7 h-7 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] flex items-center justify-center shrink-0 text-[var(--ultra-text-secondary)] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[var(--ultra-accent)]' : ''
                    }`}
                  >
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 pt-1 text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed border-t border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)]/50">
                    <p className="mt-3">{faq.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
