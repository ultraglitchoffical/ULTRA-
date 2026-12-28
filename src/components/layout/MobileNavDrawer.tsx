// ULTRA+ Dedicated Mobile & Tablet Navigation Drawer
// Applies EXCLUSIVELY to mobile devices (md:hidden).
// High-performance, touch-first drawer with safe areas, profile switching,
// and all 12 key destinations requested for mobile and tablet browsing.

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Home,
  Film,
  Tv,
  Sparkles,
  Compass,
  Layers,
  Grid,
  Bookmark,
  Heart,
  Clock,
  Popcorn,
  Settings,
  User,
  LogIn,
  LogOut,
  Users,
  Lock,
  ChevronRight,
  Activity,
  Trophy,
  MonitorPlay,
  Play,
  Globe
} from 'lucide-react';
import { UltraPlusLogo } from '../ui/UltraPlusLogo';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { PatreonSupportButton } from '../ui/PatreonSupportButton';
import { useAuth } from '../../context/AuthContext';
import { useModal } from '../../context/ModalContext';
import { useTheme } from '../../context/ThemeContext';
import { useSocial } from '../../context/SocialContext';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
}

export const MobileNavDrawer: React.FC<MobileNavDrawerProps> = ({
  isOpen,
  onClose,
  currentPath,
  onNavigate
}) => {
  const {
    user,
    activeProfile,
    profiles,
    switchProfile,
    returnToProfilePicker,
    isKidsMode,
    activeAgePolicy,
    signOutUser
  } = useAuth();
  const { openPinModal } = useModal();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const drawerListNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'vertical',
    loop: true,
    onEscape: onClose
  });

  // Prevent background page scrolling when drawer is open
  useEffect(() => {
    if (isOpen) {
      const originalStyle = window.getComputedStyle(document.body).overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalStyle;
      };
    }
  }, [isOpen]);

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleLinkClick = (path: string) => {
    onClose();
    onNavigate(path);
  };

  const handleProfileSwitch = (targetProfileId: string) => {
    const target = profiles.find((p) => p.id === targetProfileId);
    if (!target) return;

    if (target.hasPin || target.isLocked) {
      onClose();
      openPinModal({
        title: `Unlock ${target.displayName || target.name}`,
        description: 'Enter the Parental PIN configured for this profile.',
        targetProfileId,
        targetProfileName: target.displayName || target.name,
        onVerified: async (pin) => {
          const ok = await switchProfile(targetProfileId, pin);
          return ok;
        }
      });
    } else {
      void switchProfile(targetProfileId);
      onClose();
    }
  };

  // Exactly the 12 core destinations requested for mobile and tablet navigation
  const primaryDestinations = [
    { name: 'Home', path: '/', icon: Home },
    { name: 'Movies', path: '/movies', icon: Film },
    { name: 'TV Shows', path: '/tv', icon: Tv },
    { name: 'Anime', path: '/anime', icon: Sparkles },
    { name: 'Browse by Provider', path: '/browse-providers', icon: Compass },
    { name: 'Collections', path: '/collections', icon: Layers },
    { name: 'Genres', path: '/genres', icon: Grid },
    { name: 'My List', path: '/my-list', icon: Bookmark },
    { name: 'Favorites', path: '/favorites', icon: Heart },
    { name: 'Continue Watching', path: '/continue-watching', icon: Clock },
    { name: 'Watch Party', path: '/watch-party', icon: Popcorn },
    { name: 'Settings', path: '/settings', icon: Settings }
  ];

  const { status: socialStatus } = useSocial();
  const socialIsBeta = !socialStatus || socialStatus.betaActive || !socialStatus.launchApproved;

  // Secondary Intelligence & Discovery tools
  const secondaryIntelligence: { name: string; path: string; icon: any; isFero?: boolean; meta?: string; fullReload?: boolean }[] = [
    { name: 'Fero AI Cinema Assistant', path: '/fero', icon: Sparkles, isFero: true },
    { name: 'Social', path: '/social', icon: Users, meta: socialIsBeta ? 'BETA' : undefined },
    { name: 'Community', path: '/community', icon: Globe, fullReload: true },
    { name: 'Catalog Explorer', path: '/discover', icon: Compass },
    { name: 'Taste Analytics', path: '/taste-analytics', icon: Activity },
    { name: 'Binge Planner', path: '/binge-planner', icon: Clock },
    { name: '4K Discovery Hub', path: '/4k-discovery', icon: MonitorPlay },
    { name: '4K Watch Test', path: '/4k-watch-test', icon: Play },
    { name: 'Year in ULTRA+', path: '/year-in-review', icon: Trophy }
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Menu"
          data-tv-modal="true"
        >
          {/* Backdrop Dismissal */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className={`fixed inset-0 backdrop-blur-md ${isLight ? 'bg-black/35' : 'bg-black/80'}`}
            aria-hidden="true"
          />

          {/* Slide-in Panel - adapted for mobile and tablet widths */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full max-w-[340px] sm:max-w-[380px] md:max-w-[420px] h-full border-l flex flex-col justify-between shadow-2xl z-10 overflow-hidden ${
              isLight
                ? 'bg-white border-black/10 text-black'
                : 'bg-[#07090F] border-white/10 text-white'
            }`}
            style={{
              paddingTop: 'max(1rem, env(safe-area-inset-top, 1rem))',
              paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))'
            }}
          >
            {/* Drawer Header */}
            <div
              className={`flex items-center justify-between px-5 pb-4 border-b shrink-0 ${
                isLight ? 'border-black/10' : 'border-white/10'
              }`}
            >
              <button
                onClick={() => {
                  onClose();
                  onNavigate('/');
                }}
                className="flex items-center focus:outline-none cursor-pointer"
                aria-label="ULTRA+ Home"
              >
                <UltraPlusLogo size="sm" />
              </button>

              <button
                onClick={onClose}
                data-tv-modal-close="true"
                className={`w-11 h-11 rounded-full active:scale-95 border flex items-center justify-center transition-all cursor-pointer ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-black'
                    : 'bg-white/5 hover:bg-white/15 border-white/10 text-slate-300 hover:text-white'
                }`}
                aria-label="Close Navigation Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content Area */}
            <div
              ref={drawerListNav.containerRef}
              {...drawerListNav.containerProps}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-6 touch-scroll no-scrollbar"
            >
              {/* Profile / Authentication Banner */}
              {user ? (
                <div
                  className={`p-3.5 rounded-2xl border space-y-3 ${
                    isLight ? 'bg-black/[0.03] border-black/10' : 'bg-white/[0.04] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProfileAvatar profile={activeProfile} size="sm" showFrame={false} />
                      <div className="min-w-0">
                        <p className={`text-sm font-extrabold truncate ${isLight ? 'text-black' : 'text-white'}`}>
                          {activeProfile?.displayName || activeProfile?.name || 'ULTRA+ User'}
                        </p>
                        <p className={`text-[11px] truncate ${isLight ? 'text-black/70' : 'text-slate-400'}`}>
                          {user.email || 'ULTRA+ Member'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isKidsMode && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-400 text-black">
                          KIDS
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          isLight ? 'bg-black/10 text-black' : 'bg-white/15 text-white'
                        }`}
                      >
                        {activeAgePolicy.maxAgeBand}
                      </span>
                    </div>
                  </div>

                  {/* Switch Profile Quick Selector */}
                  {profiles.length > 1 && (
                    <div className={`pt-2 border-t space-y-1.5 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
                      <div
                        className={`flex items-center justify-between text-[10px] font-bold uppercase tracking-wider ${
                          isLight ? 'text-black/70' : 'text-slate-400'
                        }`}
                      >
                        <span>Switch Profile</span>
                        <button
                          onClick={() => {
                            onClose();
                            returnToProfilePicker();
                          }}
                          className={`flex items-center gap-1 cursor-pointer ${
                            isLight ? 'text-black font-bold' : 'text-white hover:text-slate-300 font-bold'
                          }`}
                        >
                          <Users className="w-3 h-3" />
                          <span>All</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        {profiles.map((p) => {
                          const isActive = p.id === activeProfile?.id;
                          return (
                            <button
                              key={p.id}
                              onClick={() => handleProfileSwitch(p.id)}
                              className={`flex items-center gap-2 p-2 rounded-xl text-left text-xs transition-all cursor-pointer ${
                                isLight
                                  ? isActive
                                    ? 'bg-black/10 border border-black/20 text-black font-bold'
                                    : 'bg-black/[0.04] hover:bg-black/[0.08] text-black'
                                  : isActive
                                  ? 'bg-white/20 border border-white/30 text-white font-bold'
                                  : 'bg-white/5 hover:bg-white/10 text-slate-300'
                              }`}
                            >
                              <ProfileAvatar profile={p} size="sm" showFrame={false} />
                              <span className="truncate flex-1 text-[11px]">{p.displayName || p.name}</span>
                              {(p.hasPin || p.isLocked) && (
                                <Lock className={`w-2.5 h-2.5 shrink-0 ${isLight ? 'text-black/60' : 'text-slate-400'}`} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className={`p-4 rounded-2xl border text-center space-y-3 ${
                    isLight
                      ? 'bg-black/[0.03] border-black/10'
                      : 'bg-gradient-to-br from-white/10 to-white/5 border-white/15'
                  }`}
                >
                  <p className={`text-sm font-black ${isLight ? 'text-black' : 'text-white'}`}>Experience ULTRA+ Everywhere</p>
                  <p className={`text-xs ${isLight ? 'text-black/75' : 'text-slate-300'}`}>
                    Sign in to sync watch history, personal ratings, and personalized cinema intelligence.
                  </p>
                  <button
                    onClick={() => {
                      onClose();
                      onNavigate('/signin');
                    }}
                    data-keep-white={isLight ? 'true' : undefined}
                    className={`w-full py-2.5 px-4 rounded-xl font-black text-xs active:scale-95 transition-all shadow-lg cursor-pointer flex items-center justify-center gap-2 ${
                      isLight
                        ? 'bg-black text-white hover:bg-neutral-800'
                        : 'bg-white text-black hover:bg-slate-200'
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign In or Register</span>
                  </button>
                </div>
              )}

              {/* 12 Primary Navigation Destinations */}
              <div className="space-y-1">
                <p
                  className={`px-3 text-[11px] font-bold uppercase tracking-wider mb-2 ${
                    isLight ? 'text-black/70' : 'text-slate-300'
                  }`}
                >
                  Explore Catalog
                </p>
                {primaryDestinations.map((link) => {
                  const isActive =
                    link.path === '/'
                      ? currentPath === '/'
                      : currentPath === link.path || currentPath.startsWith(`${link.path}/`);
                  const Icon = link.icon;

                  return (
                    <button
                      key={link.path}
                      data-arrow-item="true"
                      onClick={() => handleLinkClick(link.path)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] ${
                        isLight
                          ? isActive
                            ? 'bg-black/10 text-black border border-black/15 shadow-xs font-black'
                            : 'text-black/85 hover:bg-black/5 hover:text-black'
                          : isActive
                          ? 'bg-white/20 text-white border border-white/30 shadow-md font-black'
                          : 'text-slate-300 hover:text-white hover:bg-white/5 active:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon
                          className={`w-4.5 h-4.5 shrink-0 ${
                            isLight
                              ? isActive ? 'text-black stroke-[2.5]' : 'text-black/70 stroke-[2]'
                              : isActive ? 'text-white stroke-[2.5]' : 'text-slate-400 stroke-[2]'
                          }`}
                        />
                        <span className="text-sm">{link.name}</span>
                      </div>
                      <ChevronRight className={`w-4 h-4 ${isLight ? 'text-black/55' : 'text-slate-400'}`} />
                    </button>
                  );
                })}
              </div>

              {/* Intelligence & Curation Section */}
              <div className="space-y-1 pt-2">
                <p
                  className={`px-3 text-[11px] font-bold uppercase tracking-wider mb-2 ${
                    isLight ? 'text-black/70' : 'text-slate-300'
                  }`}
                >
                  Intelligence & Discovery
                </p>
                {secondaryIntelligence.map((link) => {
                  const isActive = currentPath === link.path;
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.path}
                      data-arrow-item="true"
                      onClick={() => {
                        if (link.fullReload) {
                          onClose();
                          window.location.assign(link.path);
                        } else {
                          handleLinkClick(link.path);
                        }
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] ${
                        isLight
                          ? isActive
                            ? 'bg-black/10 text-black border border-black/15 shadow-xs font-black'
                            : link.isFero
                            ? 'bg-amber-500/15 border border-amber-500/30 text-black hover:bg-amber-500/25'
                            : 'text-black/85 hover:bg-black/5'
                          : isActive
                          ? 'bg-white/20 text-white border border-white/30 shadow-md font-black'
                          : link.isFero
                          ? 'bg-amber-500/10 border border-amber-500/20 text-amber-300 hover:bg-amber-500/20'
                          : 'text-slate-300 hover:text-white hover:bg-white/5 active:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon
                          className={`w-4.5 h-4.5 shrink-0 ${
                            link.isFero
                              ? isLight ? 'text-amber-700' : 'text-amber-400'
                              : isLight ? 'text-black/70' : isActive ? 'text-white' : 'text-slate-400'
                          }`}
                        />
                        <span className="text-sm">{link.name}</span>
                      </div>
                      {link.isFero ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-400 text-black">
                          AI
                        </span>
                      ) : link.meta ? (
                        <span className={`text-[10px] font-semibold tracking-wider uppercase ${isLight ? 'text-black/60' : 'text-zinc-400'}`}>
                          {link.meta}
                        </span>
                      ) : (
                        <ChevronRight className={`w-4 h-4 ${isLight ? 'text-black/55' : 'text-slate-400'}`} />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Preferences & Utilities */}
              <div className="space-y-1 pt-2">
                <p
                  className={`px-3 text-[11px] font-bold uppercase tracking-wider mb-2 ${
                    isLight ? 'text-black/70' : 'text-slate-300'
                  }`}
                >
                  App & Support
                </p>

                {user && (
                  <button
                    data-arrow-item="true"
                    onClick={() => handleLinkClick('/profile')}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] ${
                      isLight ? 'text-black hover:bg-black/5' : 'text-slate-300 hover:text-white hover:bg-white/5 active:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <User className={`w-4.5 h-4.5 ${isLight ? 'text-black/70' : 'text-slate-400'}`} />
                      <span className="text-sm">Profile Customization</span>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${isLight ? 'text-black/55' : 'text-slate-400'}`} />
                  </button>
                )}

                <div className="pt-2 px-1 space-y-2">
                  <PatreonSupportButton variant="mobile-drawer" onAfterClick={onClose} />
                  <PWAInstallButton variant="menu-item" onNavigate={handleLinkClick} />
                </div>
              </div>
            </div>

            {/* Drawer Footer Actions */}
            <div className={`px-5 pt-3 border-t shrink-0 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              {user ? (
                <button
                  onClick={() => {
                    onClose();
                    signOutUser();
                  }}
                  className={`w-full py-3 px-4 rounded-xl active:scale-95 border font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all min-h-[44px] ${
                    isLight
                      ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/25 text-black'
                      : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/20 text-rose-300'
                  }`}
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <div className={`text-center text-xs ${isLight ? 'text-black/70' : 'text-slate-400'}`}>
                  <span>ULTRA+ Universal Cinema Experience</span>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
