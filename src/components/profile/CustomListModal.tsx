// ULTRA+ Custom List Creator & Editor Modal

import React, { useState } from 'react';
import { CustomList, ContentItem } from '../../types/index';
import { api } from '../../services/api';
import { X, Plus, Trash2, Search, Lock, Globe, Share2, Film } from 'lucide-react';

interface CustomListModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingList?: CustomList | null;
  onSaveList: (list: CustomList) => void;
}

export const CustomListModal: React.FC<CustomListModalProps> = ({
  isOpen,
  onClose,
  existingList,
  onSaveList
}) => {
  const [name, setName] = useState(existingList?.name || '');
  const [description, setDescription] = useState(existingList?.description || '');
  const [coverLayout, setCoverLayout] = useState<'single' | 'collage' | 'backdrop'>(existingList?.coverLayout || 'collage');
  const [privacy, setPrivacy] = useState<'private' | 'link_shared' | 'public'>(existingList?.privacy || 'private');
  const [titles, setTitles] = useState<ContentItem[]>(existingList?.titles || []);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ContentItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  if (!isOpen) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const res = await api.askFero({ prompt: searchQuery, mode: 'discovery' });
      // Search TMDB via popular or recommendations
      const items = await api.aiDiscover(searchQuery);
      // Fallback TMDB popular list if needed
    } catch {
      // ignore
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddTitle = (item: ContentItem) => {
    if (!titles.some((t) => (t.id || t.tmdbId) === (item.id || item.tmdbId))) {
      setTitles((prev) => [...prev, item]);
    }
  };

  const handleRemoveTitle = (id: number) => {
    setTitles((prev) => prev.filter((t) => (t.id || t.tmdbId) !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newList: CustomList = {
      id: existingList?.id || `list_${Date.now()}`,
      name: name.trim(),
      description: description.trim(),
      coverLayout,
      privacy,
      createdAt: existingList?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      titles
    };

    onSaveList(newList);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={existingList ? 'Edit Custom List' : 'Create Custom List'}
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="w-full max-w-2xl bg-[#0D1117] border border-white/10 rounded-3xl p-6 space-y-6 shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <h3 className="text-xl font-black text-white flex items-center gap-2">
            <Film className="w-5 h-5 text-[var(--accent)]" />
            <span>{existingList ? 'Edit Custom List' : 'Create Custom List'}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            data-tv-modal-close="true"
            aria-label="Close custom list modal"
            className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-1.5">List Title *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend Movie Night, Best Sci-Fi 2026"
              className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-[var(--accent)] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 mb-1.5">Description (Optional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="What makes this list special?"
              className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-[var(--accent)] outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1.5">Cover Art Layout</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCoverLayout('collage')}
                  className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    coverLayout === 'collage'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400'
                  }`}
                >
                  4-Grid Collage
                </button>
                <button
                  type="button"
                  onClick={() => setCoverLayout('single')}
                  className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    coverLayout === 'single'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400'
                  }`}
                >
                  Single Hero
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1.5">Privacy Setting</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPrivacy('private')}
                  className={`flex-1 py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                    privacy === 'private'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400'
                  }`}
                >
                  <Lock className="w-3 h-3" /> Private
                </button>
                <button
                  type="button"
                  onClick={() => setPrivacy('link_shared')}
                  className={`flex-1 py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                    privacy === 'link_shared'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400'
                  }`}
                >
                  <Share2 className="w-3 h-3" /> Link
                </button>
                <button
                  type="button"
                  onClick={() => setPrivacy('public')}
                  className={`flex-1 py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                    privacy === 'public'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400'
                  }`}
                >
                  <Globe className="w-3 h-3" /> Public
                </button>
              </div>
            </div>
          </div>

          {/* Added Titles List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-400">Titles in List ({titles.length})</label>
            </div>

            {titles.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                No titles added yet. Search below or select from your favorites to add titles to this list.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-48 overflow-y-auto p-1 custom-scrollbar">
                {titles.map((title) => (
                  <div
                    key={title.id || title.tmdbId}
                    className="flex items-center gap-2 p-2 rounded-xl bg-slate-900/90 border border-slate-800 group relative"
                  >
                    <img
                      src={title.posterPath || 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=100'}
                      alt={title.title}
                      className="w-8 h-12 object-cover rounded-md shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{title.title}</p>
                      <p className="text-[10px] text-slate-400 capitalize">{title.type}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTitle(title.id || title.tmdbId || 0)}
                      className="p-1 text-slate-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-white text-black hover:bg-slate-100 text-xs font-extrabold shadow-lg shadow-white/20"
            >
              {existingList ? 'Save Changes' : 'Create List'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
