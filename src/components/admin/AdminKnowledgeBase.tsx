// Internal Knowledge Base Administration Component
// Allows authorized administrators to create, edit, and delete support procedure articles

import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Tag,
  Edit2,
  Trash2,
  Save,
  X,
  Sparkles,
  Bot,
  ShieldAlert,
  Tv,
  Scale,
  UserCheck,
  CreditCard,
  Shield,
  FileText,
  Check,
  Filter,
  RefreshCw,
  HelpCircle
} from 'lucide-react';
import { knowledgeBaseService, KbArticleItem } from '../../services/knowledgeBaseService';
import { useAuth } from '../../context/AuthContext';

export const AdminKnowledgeBase: React.FC = () => {
  const { user } = useAuth();
  const currentAdminEmail = user?.email || 'victoradesina418@gmail.com';

  const [articles, setArticles] = useState<KbArticleItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Modal / Form state
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);

  const [formTitle, setFormTitle] = useState<string>('');
  const [formCategory, setFormCategory] = useState<KbArticleItem['category']>('PLAYBACK');
  const [formContent, setFormContent] = useState<string>('');
  const [formSummary, setFormSummary] = useState<string>('');
  const [formTags, setFormTags] = useState<string>('');
  const [formIsAiEnabled, setFormIsAiEnabled] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const loadArticles = async () => {
    try {
      setIsLoading(true);
      const fetched = await knowledgeBaseService.fetchArticles(selectedCategory, searchQuery);
      setArticles(fetched);
    } catch (err) {
      console.error('Failed to load KB articles:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadArticles();
  }, [selectedCategory]);

  const handleOpenCreateModal = () => {
    setEditingArticleId(null);
    setFormTitle('');
    setFormCategory('PLAYBACK');
    setFormContent('');
    setFormSummary('');
    setFormTags('');
    setFormIsAiEnabled(true);
    setIsEditorOpen(true);
  };

  const handleOpenEditModal = (article: KbArticleItem) => {
    setEditingArticleId(article.id);
    setFormTitle(article.title);
    setFormCategory(article.category);
    setFormContent(article.content);
    setFormSummary(article.summary || '');
    setFormTags(article.tags ? article.tags.join(', ') : '');
    setFormIsAiEnabled(article.isAiEnabled);
    setIsEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) return;

    try {
      setIsSaving(true);
      const parsedTags = formTags.split(',').map(t => t.trim()).filter(Boolean);

      if (editingArticleId) {
        await knowledgeBaseService.updateArticle(editingArticleId, {
          title: formTitle.trim(),
          category: formCategory,
          content: formContent.trim(),
          summary: formSummary.trim() || formTitle.trim(),
          tags: parsedTags,
          isAiEnabled: formIsAiEnabled
        });
      } else {
        await knowledgeBaseService.createArticle({
          title: formTitle.trim(),
          category: formCategory,
          content: formContent.trim(),
          summary: formSummary.trim() || formTitle.trim(),
          tags: parsedTags,
          isAiEnabled: formIsAiEnabled,
          createdBy: currentAdminEmail
        });
      }

      setIsEditorOpen(false);
      await loadArticles();
    } catch (err) {
      alert('Failed to save Knowledge Base article');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Are you sure you want to delete article "${title}"?`)) return;
    try {
      await knowledgeBaseService.deleteArticle(id);
      await loadArticles();
    } catch (err) {
      alert('Failed to delete article');
    }
  };

  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case 'PLAYBACK':
        return { label: 'PLAYBACK', color: 'bg-sky-950/80 text-sky-300 border-sky-700/50', icon: Tv };
      case 'LEGAL':
        return { label: 'LEGAL', color: 'bg-rose-950/80 text-rose-300 border-rose-700/50', icon: Scale };
      case 'TAKEDOWNS':
        return { label: 'TAKEDOWNS', color: 'bg-red-950/80 text-red-300 border-red-700/50', icon: ShieldAlert };
      case 'ACCOUNTS':
        return { label: 'ACCOUNTS', color: 'bg-purple-950/80 text-purple-300 border-purple-700/50', icon: UserCheck };
      case 'BILLING':
        return { label: 'BILLING', color: 'bg-emerald-950/80 text-emerald-300 border-emerald-700/50', icon: CreditCard };
      case 'SECURITY':
        return { label: 'SECURITY', color: 'bg-amber-950/80 text-amber-300 border-amber-700/50', icon: Shield };
      default:
        return { label: 'GENERAL', color: 'bg-zinc-800 text-zinc-300 border-zinc-700', icon: HelpCircle };
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Header & Controls */}
      <div className="p-6 rounded-2xl bg-zinc-900/90 border border-zinc-800/80 backdrop-blur-xl shadow-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-300 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Internal Knowledge Base & Procedure Desk</h3>
              <p className="text-xs text-zinc-400">
                Authoritative support procedures referenced by Gemini AI agents and human administrators.
              </p>
            </div>
          </div>

          <button
            onClick={handleOpenCreateModal}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/30 flex items-center gap-2 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New KB Article</span>
          </button>
        </div>

        {/* Category Selector Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
            {['ALL', 'PLAYBACK', 'TAKEDOWNS', 'LEGAL', 'ACCOUNTS', 'BILLING', 'SECURITY', 'GENERAL'].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-purple-600 text-white shadow-md'
                    : 'bg-zinc-950/80 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search KB procedures, tags, content..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-purple-500"
            />
          </div>
        </div>
      </div>

      {/* Article Cards Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-zinc-500 flex flex-col items-center gap-2">
          <RefreshCw className="w-6 h-6 animate-spin text-purple-400" />
          <span>Loading knowledge base articles...</span>
        </div>
      ) : articles.length === 0 ? (
        <div className="p-12 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-900/50 border border-zinc-800 flex flex-col items-center gap-3">
          <BookOpen className="w-8 h-8 text-zinc-600" />
          <span>No Knowledge Base articles found matching category "{selectedCategory}".</span>
          <button
            onClick={handleOpenCreateModal}
            className="px-3.5 py-2 rounded-xl bg-purple-600/20 text-purple-300 font-semibold border border-purple-500/30 text-xs hover:bg-purple-600/30 transition-all cursor-pointer"
          >
            Create First Article
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {articles.map((art) => {
            const badge = getCategoryBadge(art.category);
            const IconComp = badge.icon;

            return (
              <div
                key={art.id}
                className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 hover:border-zinc-700 transition-all flex flex-col justify-between shadow-lg relative group overflow-hidden"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1.5 ${badge.color}`}>
                      <IconComp className="w-3 h-3" />
                      {badge.label}
                    </span>

                    <div className="flex items-center gap-2">
                      {art.isAiEnabled ? (
                        <span className="px-2 py-0.5 rounded-md bg-purple-950/80 text-purple-300 border border-purple-800/60 text-[10px] font-bold flex items-center gap-1">
                          <Bot className="w-3 h-3 text-purple-400" /> AI Grounding Active
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-400 text-[10px]">
                          Human Admin Only
                        </span>
                      )}

                      <button
                        onClick={() => handleOpenEditModal(art)}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-purple-600/30 text-zinc-300 hover:text-purple-300 transition-all cursor-pointer"
                        title="Edit Article"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleDelete(art.id, art.title)}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-600/30 text-zinc-300 hover:text-rose-300 transition-all cursor-pointer"
                        title="Delete Article"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-white tracking-tight">{art.title}</h4>

                  <p className="text-xs text-zinc-300 leading-relaxed font-sans line-clamp-4 whitespace-pre-wrap">
                    {art.content}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-400">
                  <div className="flex flex-wrap gap-1">
                    {art.tags && art.tags.map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-800 text-zinc-400 text-[10px]">
                        #{t}
                      </span>
                    ))}
                  </div>
                  <span className="text-[10px] text-zinc-500 font-mono">By {art.createdBy.split('@')[0]}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Article Create / Edit Modal */}
      {isEditorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingArticleId ? 'Edit Knowledge Base Article' : 'Create Knowledge Base Procedure'}
          data-tv-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-4 relative">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-purple-400" />
                {editingArticleId ? 'Edit Knowledge Base Article' : 'Create Knowledge Base Procedure'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                data-tv-modal-close="true"
                aria-label="Close article editor"
                className="p-1 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-zinc-300">Procedure Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 4K Video Stuttering & Server Provider Switch"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-300">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="PLAYBACK">PLAYBACK</option>
                    <option value="TAKEDOWNS">TAKEDOWNS</option>
                    <option value="LEGAL">LEGAL</option>
                    <option value="ACCOUNTS">ACCOUNTS</option>
                    <option value="BILLING">BILLING</option>
                    <option value="SECURITY">SECURITY</option>
                    <option value="GENERAL">GENERAL</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-300">Procedure Instructions & Guidelines</label>
                <textarea
                  rows={6}
                  required
                  placeholder="Detailed instructions for support representatives and AI agents..."
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white font-mono focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-300">Tags (comma-separated)</label>
                  <input
                    type="text"
                    placeholder="e.g. playback, 4k, buffering, vidspark"
                    value={formTags}
                    onChange={(e) => setFormTags(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-200">
                    <input
                      type="checkbox"
                      checked={formIsAiEnabled}
                      onChange={(e) => setFormIsAiEnabled(e.target.checked)}
                      className="w-4 h-4 rounded bg-zinc-950 border-zinc-800 text-purple-600 focus:ring-purple-500"
                    />
                    <span>Enable Grounding for AI Representative Responses</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/30 cursor-pointer flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {isSaving ? 'Saving...' : 'Save Procedure'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
