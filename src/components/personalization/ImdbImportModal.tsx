// ULTRA+ IMDb CSV Personal Data Importer & Synchronizer Modal
// Allows drag & drop CSV, real-time TMDB matching, confidence breakdown, and 1-click Taste Profile integration

import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Film,
  Sparkles,
  X,
  FileText,
  RotateCcw,
  Trash2,
  ChevronRight,
  Star,
  Loader2
} from 'lucide-react';
import { useUserData } from '../../context/UserDataContext';
import { useToast } from '../../context/ToastContext';
import { parseCSV, normalizeImdbRecords, matchImdbItemsWithTMDB } from '../../services/imdbImporter';
import { ImdbImportSummary, ImdbImportItem } from '../../types/index';

interface ImdbImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ImdbImportModal: React.FC<ImdbImportModalProps> = ({ isOpen, onClose }) => {
  const { importImdbSummary, imdbImports, deleteImdbData } = useUserData();
  const { showToast } = useToast();

  const [dragActive, setDragActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [importSummary, setImportSummary] = useState<ImdbImportSummary | null>(null);
  const [activeTab, setActiveTab] = useState<'matched' | 'review' | 'unmatched'>('matched');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = async (file: File) => {
    if (!file.name.endsWith('.csv')) {
      showToast('Please upload a valid CSV file exported from IMDb.', 'error');
      return;
    }

    setIsProcessing(true);
    setProgress({ current: 0, total: 100 });

    try {
      const text = await file.text();
      const rawRecords = parseCSV(text);
      if (rawRecords.length === 0) {
        showToast('The uploaded CSV is empty or formatted incorrectly.', 'error');
        setIsProcessing(false);
        return;
      }

      const normalized = normalizeImdbRecords(rawRecords);
      setProgress({ current: 0, total: normalized.length });

      // Match against TMDB
      const summary = await matchImdbItemsWithTMDB(normalized, (curr, tot) => {
        setProgress({ current: curr, total: tot });
      });

      setImportSummary(summary);
      // Select all matched by default
      const defaultSelected = new Set(
        summary.items.filter((i) => i.status === 'matched').map((i) => i.imdbId || i.title)
      );
      setSelectedItems(defaultSelected);

      showToast(`Analyzed ${summary.totalFound} titles: ${summary.matchedCount} matched high-confidence!`, 'success');
    } catch {
      showToast('Failed to parse IMDb CSV file.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleSelectItem = (idKey: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(idKey)) next.delete(idKey);
      else next.add(idKey);
      return next;
    });
  };

  const handleConfirmImport = async () => {
    if (!importSummary) return;

    const filteredItems = importSummary.items.filter((item) =>
      selectedItems.has(item.imdbId || item.title)
    );

    const finalSummary: ImdbImportSummary = {
      ...importSummary,
      items: filteredItems,
      matchedCount: filteredItems.length
    };

    await importImdbSummary(finalSummary);
    onClose();
  };

  const filteredItems = importSummary
    ? importSummary.items.filter((i) => {
        if (activeTab === 'matched') return i.status === 'matched';
        if (activeTab === 'review') return i.status === 'needs_review';
        return i.status === 'unmatched';
      })
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sync IMDb Account and Ratings"
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <div className="bg-[#12141a] border border-white/[0.08] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                Sync IMDb Account & Ratings
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] font-semibold border border-[var(--accent)]/30">
                  Taste Engine
                </span>
              </h2>
              <p className="text-xs text-white/50">
                Import your IMDb Watchlist and Star Ratings to supercharge your ULTRA+ personalized recommendations.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            data-tv-modal-close="true"
            aria-label="Close IMDb import"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {!importSummary && !isProcessing && (
            <>
              {/* Drag and Drop Zone */}
              <div
                role="button"
                tabIndex={0}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                  dragActive
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10 scale-[1.01]'
                    : 'border-white/15 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/25'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <div className="w-14 h-14 mx-auto rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-[var(--accent)] mb-4">
                  <UploadCloud className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-bold text-white mb-1">
                  Drag and drop your IMDb CSV export here
                </h3>
                <p className="text-xs text-white/50 mb-4 max-w-md mx-auto">
                  Export your ratings or watchlist from IMDb (Go to IMDb → Your Ratings → Export) and upload the CSV file.
                </p>
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/10 transition-colors"
                >
                  Browse Files
                </button>
              </div>

              {/* Instructions guide */}
              <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.05] space-y-2">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-[var(--accent)]" />
                  How to export from IMDb in 3 simple steps:
                </p>
                <ol className="text-xs text-white/60 space-y-1 list-decimal list-inside pl-1">
                  <li>Log in to your account at <span className="text-white/80 font-mono">imdb.com</span></li>
                  <li>Click on your name in the top right and select <strong className="text-white">Your Ratings</strong> or <strong className="text-white">Your Watchlist</strong></li>
                  <li>Scroll to the bottom of the list and click <strong className="text-white">Export</strong> to download the CSV</li>
                </ol>
              </div>

              {/* Previous sync summary if exists */}
              {imdbImports.length > 0 && (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <div>
                      <p className="text-xs font-bold text-emerald-300">
                        {imdbImports.reduce((acc, curr) => acc + curr.matchedCount, 0)} Titles Currently Synced
                      </p>
                      <p className="text-[11px] text-emerald-400/70">
                        Last synced: {new Date(imdbImports[0].importedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={deleteImdbData}
                    className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-semibold flex items-center gap-1.5 border border-red-500/30 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Sync
                  </button>
                </div>
              )}
            </>
          )}

          {/* Processing State */}
          {isProcessing && (
            <div className="py-12 text-center space-y-4">
              <Loader2 className="w-10 h-10 text-[var(--accent)] animate-spin mx-auto" />
              <div>
                <h3 className="text-sm font-bold text-white">Matching IMDb Titles with TMDB Catalog...</h3>
                <p className="text-xs text-white/50 mt-1">
                  Processing item {progress.current} of {progress.total}
                </p>
              </div>
              <div className="w-full max-w-md mx-auto bg-white/10 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-[var(--accent)] h-full transition-all duration-300 rounded-full"
                  style={{ width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 10}%` }}
                />
              </div>
            </div>
          )}

          {/* Results & Audit Breakdown */}
          {importSummary && !isProcessing && (
            <div className="space-y-4">
              {/* Metric stats bar */}
              <div className="grid grid-cols-3 gap-3">
                <button
                  onClick={() => setActiveTab('matched')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    activeTab === 'matched'
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/70">Matched</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  </div>
                  <p className="text-lg font-black text-emerald-400 mt-1">{importSummary.matchedCount}</p>
                  <p className="text-[10px] text-white/40">High confidence TMDB matches</p>
                </button>

                <button
                  onClick={() => setActiveTab('review')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    activeTab === 'review'
                      ? 'border-amber-500/50 bg-amber-500/10'
                      : 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/70">Needs Review</span>
                    <AlertCircle className="w-4 h-4 text-amber-400" />
                  </div>
                  <p className="text-lg font-black text-amber-400 mt-1">{importSummary.reviewCount}</p>
                  <p className="text-[10px] text-white/40">Fuzzy / partial matches</p>
                </button>

                <button
                  onClick={() => setActiveTab('unmatched')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    activeTab === 'unmatched'
                      ? 'border-red-500/50 bg-red-500/10'
                      : 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/70">Unmatched</span>
                    <HelpCircle className="w-4 h-4 text-white/40" />
                  </div>
                  <p className="text-lg font-black text-white/60 mt-1">{importSummary.unmatchedCount}</p>
                  <p className="text-[10px] text-white/40">Catalog not found</p>
                </button>
              </div>

              {/* Items List */}
              <div className="border border-white/[0.08] rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 text-white/60 border-b border-white/[0.08] sticky top-0">
                    <tr>
                      <th className="p-2.5 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={selectedItems.size === importSummary.items.length}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedItems(new Set(importSummary.items.map((i) => i.imdbId || i.title)));
                            } else {
                              setSelectedItems(new Set());
                            }
                          }}
                          className="rounded border-white/20"
                        />
                      </th>
                      <th className="p-2.5">IMDb Title & Year</th>
                      <th className="p-2.5">Your Rating</th>
                      <th className="p-2.5">Matched TMDB Title</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredItems.map((item, idx) => {
                      const idKey = item.imdbId || item.title;
                      const isSelected = selectedItems.has(idKey);
                      return (
                        <tr
                          key={idx}
                          className={`hover:bg-white/[0.03] transition-colors ${
                            isSelected ? 'bg-[var(--accent)]/[0.03]' : ''
                          }`}
                        >
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectItem(idKey)}
                              className="rounded border-white/20 cursor-pointer"
                            />
                          </td>
                          <td className="p-2.5 font-medium text-white">
                            {item.title} {item.year ? <span className="text-white/40">({item.year})</span> : null}
                          </td>
                          <td className="p-2.5">
                            {item.userRating ? (
                              <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                                <Star className="w-3 h-3 fill-amber-400" />
                                {item.userRating}/10
                              </span>
                            ) : (
                              <span className="text-white/30">Watchlist</span>
                            )}
                          </td>
                          <td className="p-2.5 text-white/80">
                            {item.matchedTmdbItem ? (
                              <span className="truncate max-w-[200px] block">
                                {item.matchedTmdbItem.title} ({item.matchedTmdbItem.year})
                              </span>
                            ) : (
                              <span className="text-white/30 italic">—</span>
                            )}
                          </td>
                          <td className="p-2.5">
                            {item.status === 'matched' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/20">
                                Matched
                              </span>
                            )}
                            {item.status === 'needs_review' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/15 text-amber-300 border border-amber-500/20">
                                Review
                              </span>
                            )}
                            {item.status === 'unmatched' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/10 text-white/40">
                                Unmatched
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-white/[0.08] flex items-center justify-between bg-[#0e1015]">
          {importSummary ? (
            <>
              <button
                onClick={() => setImportSummary(null)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Upload Different File
              </button>
              <div className="flex items-center gap-3">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-transparent hover:bg-white/5 text-white/70 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmImport}
                  disabled={selectedItems.size === 0}
                  className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:opacity-90 text-[var(--accent-contrast)] text-xs font-bold transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  Sync Selected ({selectedItems.size})
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between w-full">
              <span className="text-[11px] text-white/40">
                Data is securely processed locally and private to your ULTRA+ profile.
              </span>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
