import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useUserData } from '../../context/UserDataContext';
import { motion, AnimatePresence } from 'motion/react';

export default function AdminDebugOverlay() {
  const [isOpen, setIsOpen] = useState(false);
  const { user, activeProfile, profiles, isProfileSelected } = useAuth();
  const { 
    history, 
    ratings, 
    favorites, 
    myList, 
    continueWatching,
    personalizationContext,
    clearHistory
  } = useUserData();

  if (!user || user.role !== 'admin') {
    return null;
  }

  // 1. Calculate Recommendation Mode
  const recommendationMode = useMemo(() => {
    if (!user || !activeProfile) return 'DISCOVERY';
    
    const hasSignals = 
      history.length > 0 || 
      continueWatching.length > 0 ||
      favorites.length > 0 || 
      myList.length > 0;

    return hasSignals ? 'PERSONALIZED' : 'DISCOVERY';
  }, [user, activeProfile, history.length, continueWatching.length, favorites.length, myList.length]);

  // 2. Calculate Personalization Confidence Score
  // Base 0% if logged out, baseline 15% if logged in, growing with active signals
  const confidenceScore = useMemo(() => {
    if (!user) return 0;

    let score = 15; // Baseline genre cold start for logged in profiles
    
    // Growth based on watch history (cap at 40%)
    const historyContribution = Math.min(40, history.length * 10);
    score += historyContribution;

    // Growth based on ratings (cap at 25%)
    const ratingsContribution = Math.min(25, ratings.length * 15);
    score += ratingsContribution;

    // Growth based on favorites list (cap at 15%)
    const favoritesContribution = Math.min(15, favorites.length * 10);
    score += favoritesContribution;

    // Growth based on Watchlist items (cap at 10%)
    const myListContribution = Math.min(10, myList.length * 5);
    score += myListContribution;

    return Math.min(100, score);
  }, [user, history, ratings, favorites, myList]);

  // Determine confidence status label
  const confidenceLabel = useMemo(() => {
    if (confidenceScore === 0) return 'No Profile Context';
    if (confidenceScore < 30) return 'Cold Start (Low)';
    if (confidenceScore < 65) return 'Evolving Taste (Medium)';
    return 'High Precision (Robust)';
  }, [confidenceScore]);

  return (
    <div id="admin-debug-overlay-container" className="fixed bottom-6 right-6 z-50 select-none font-sans text-xs">
      {/* Floating Toggle Trigger Button */}
      <motion.button
        id="debug-overlay-trigger-btn"
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="w-12 h-12 rounded-full bg-zinc-900/95 border border-white/10 hover:border-white/25 text-white flex items-center justify-center shadow-2xl backdrop-blur-md cursor-pointer relative group"
        title="Admin Debug Overlay"
      >
        <span className="absolute inset-0 rounded-full bg-cyan-500/10 animate-ping group-hover:bg-cyan-500/20 transition-all duration-300"></span>
        <svg className="w-5 h-5 text-white/70 group-hover:text-cyan-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </motion.button>

      {/* Expanded Admin Diagnostic Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="admin-debug-panel"
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute bottom-16 right-0 w-80 rounded-2xl bg-zinc-950/95 border border-white/10 p-5 shadow-2xl backdrop-blur-xl text-zinc-300"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10 mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
                <span className="font-extrabold text-white tracking-wider text-xs uppercase">ULTRA+ Telemetry</span>
              </div>
              <button 
                onClick={() => setIsOpen(false)}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Diagnostic Information */}
            <div className="space-y-4">
              {/* Section 1: Authentication State */}
              <div>
                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block mb-1.5">Active Auth Context</span>
                <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-white block">
                      {user ? activeProfile?.name || 'Primary Profile' : 'Guest Account'}
                    </span>
                    <span className="text-[10px] text-zinc-500 font-mono block overflow-hidden text-ellipsis max-w-[150px] whitespace-nowrap">
                      {user ? user.email : 'Unauthenticated'}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase tracking-wider ${
                    user ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25' : 'bg-amber-500/10 text-amber-400 border border-amber-500/25'
                  }`}>
                    {user ? 'Authenticated' : 'Anonymous'}
                  </span>
                </div>
              </div>

              {/* Profile Session Diagnostics (Instruction 60) */}
              <div>
                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block mb-1.5">Profile Session Telemetry</span>
                <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3 space-y-1.5 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Account ID:</span>
                    <span className="text-white truncate max-w-[130px]">{user?.id || 'none'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Active Profile ID:</span>
                    <span className="text-cyan-400 truncate max-w-[130px]">{activeProfile?.id || 'none'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Profiles Count:</span>
                    <span className="text-white font-bold">{profiles.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Session Gate:</span>
                    <span className={isProfileSelected ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                      {isProfileSelected ? 'Active Profile Selected' : 'Who\'s Watching'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Timeout Guard:</span>
                    <span className="text-zinc-300">30m Inactivity</span>
                  </div>
                </div>
              </div>

              {/* Section 2: Recommendation Mode */}
              <div>
                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block mb-1.5">Recommendation Mode</span>
                <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-white block">Target Mode</span>
                    <span className="text-[10px] text-zinc-400 block mt-0.5">
                      {recommendationMode === 'PERSONALIZED' 
                        ? 'Taste-vector active feedback loop' 
                        : 'Generic trending cold start grid'}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full font-extrabold text-[9px] uppercase tracking-wider ${
                    recommendationMode === 'PERSONALIZED'
                      ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shadow-[0_0_10px_rgba(6,182,212,0.15)]'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}>
                    {recommendationMode}
                  </span>
                </div>
              </div>

              {/* Section 3: Confidence Score & Graph */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Personalization Confidence</span>
                  <span className={`font-mono font-bold ${
                    confidenceScore > 65 ? 'text-cyan-400' : confidenceScore > 30 ? 'text-indigo-400' : 'text-zinc-500'
                  }`}>{confidenceScore}%</span>
                </div>
                <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3">
                  <div className="w-full bg-zinc-800/80 h-2 rounded-full overflow-hidden relative">
                    <motion.div 
                      className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${confidenceScore}%` }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                    ></motion.div>
                  </div>
                  <div className="flex justify-between items-center mt-2.5">
                    <span className="text-[10px] text-zinc-400 font-medium">Confidence Tier</span>
                    <span className="text-[10px] text-zinc-300 font-semibold">{confidenceLabel}</span>
                  </div>
                </div>
              </div>

              {/* Section 4: Signals Count Grid */}
              <div>
                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block mb-1.5">Telemetry Input Signals</span>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-white/[0.02] border border-white/5 rounded-xl p-2.5 text-center">
                    <span className="font-mono text-base font-extrabold text-white block">{history.length}</span>
                    <span className="text-[9px] text-zinc-500 uppercase tracking-wider block mt-0.5">Watch History</span>
                  </div>
                  <div className="bg-white/[0.02] border border-white/5 rounded-xl p-2.5 text-center">
                    <span className="font-mono text-base font-extrabold text-white block">{ratings.length}</span>
                    <span className="text-[9px] text-zinc-500 uppercase tracking-wider block mt-0.5">Ratings Logged</span>
                  </div>
                  <div className="bg-white/[0.02] border border-white/5 rounded-xl p-2.5 text-center">
                    <span className="font-mono text-base font-extrabold text-white block">{favorites.length}</span>
                    <span className="text-[9px] text-zinc-500 uppercase tracking-wider block mt-0.5">Favorites</span>
                  </div>
                  <div className="bg-white/[0.02] border border-white/5 rounded-xl p-2.5 text-center">
                    <span className="font-mono text-base font-extrabold text-white block">{myList.length}</span>
                    <span className="text-[9px] text-zinc-500 uppercase tracking-wider block mt-0.5">Watchlist</span>
                  </div>
                </div>
              </div>

              {/* Section 5: Real-time verification controls */}
              {user && history.length > 0 && (
                <div className="pt-2 border-t border-white/10">
                  <button
                    onClick={async () => {
                      if (window.confirm('Are you sure you want to purge watch history telemetry? This will instantly trigger DISCOVERY mode.')) {
                        await clearHistory();
                      }
                    }}
                    className="w-full py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/25 rounded-xl font-bold tracking-wider transition-all duration-150 cursor-pointer text-center"
                  >
                    Reset Watch History Signals
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
