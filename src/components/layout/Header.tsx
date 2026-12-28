// ULTRA+ Sticky Glossy Header Component
// Responsive navigation with dynamic scroll blur, search trigger, profile menu, and status alerts

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UltraPlusLogo } from '../ui/UltraPlusLogo';
import { SignInModal } from '../auth/SignInModal';
import { NotificationCenter } from '../notifications/NotificationCenter';

import {
  Search,
  User,
  Shield,
  Settings,
  Activity,
  Heart,
  Bookmark,
  History,
  ChevronDown,
  Lock,
  Plus,
  LogIn,
  ListOrdered,
  Clock,
  Command,
  Grid,
  Trophy,
  Sparkles,
  Compass,
  Globe,
  Users,
  Menu,
  MonitorPlay,
  Play,
  Popcorn,
  Layers,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useModal } from '../../context/ModalContext';
import { useTheme } from '../../context/ThemeContext';
import { useSocial } from '../../context/SocialContext';
import { useLanguage } from '../../hooks/useLanguage';
import { LanguageSelectorModal } from '../ui/LanguageSelectorModal';
import { SUPPORTED_LANGUAGES } from '../../data/languagesData';
import { MobileNavDrawer } from './MobileNavDrawer';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
  onOpenCommandPalette?: () => void;
  onOpenQuickWatch?: () => void;
}

import { getInitials } from '../../utils/getInitials';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { PatreonSupportButton } from '../ui/PatreonSupportButton';
import { smartTvService } from '../../services/smartTvService';

export const Header: React.FC<HeaderProps> = ({ currentPath, onNavigate, onOpenSearch, onOpenCommandPalette, onOpenQuickWatch }) => {
  const {
    user,
    activeProfile,
    profiles,
    switchProfile,
    returnToProfilePicker,
    isKidsMode,
    activeAgePolicy,
    updateActiveProfile,
    updateGuestAgePolicy,
    verifyParentalPinForAction,
    signOutUser
  } = useAuth();
  const { openPinModal } = useModal();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const { status: socialStatus, announcementDismissed, dismissAnnouncement } = useSocial();
  const { currentLanguage, changeLanguage } = useLanguage();
  const [isScrolled, setIsScrolled] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [moreDropdownOpen, setMoreDropdownOpen] = useState(false);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isTvMode, setIsTvMode] = useState(() => smartTvService.isTvModeActive());
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const moreDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return smartTvService.subscribe((active) => {
      setIsTvMode(active);
    });
  }, []);

  const primaryNavArrow = useArrowNavigation<HTMLElement>({
    orientation: 'horizontal',
    itemCount: 6,
    loop: true,
    disabled: isTvMode
  });

  const moreMenuArrow = useArrowNavigation<HTMLDivElement>({
    orientation: 'vertical',
    itemCount: 12,
    loop: true,
    autoFocus: moreDropdownOpen,
    onEscape: () => setMoreDropdownOpen(false)
  });

  const profileMenuArrow = useArrowNavigation<HTMLDivElement>({
    orientation: 'vertical',
    loop: true,
    autoFocus: profileDropdownOpen,
    onEscape: () => setProfileDropdownOpen(false)
  });

  useEffect(() => {
    let ticking = false;
    let rafId: number | null = null;

    const handleScroll = () => {
      if (!ticking) {
        ticking = true;
        rafId = window.requestAnimationFrame(() => {
          ticking = false;
          const next = window.scrollY > 15;
          setIsScrolled((prev) => (prev === next ? prev : next));
        });
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(event.target as Node)) {
        setMoreDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isTvMode) return;
    if (moreDropdownOpen) {
      requestAnimationFrame(() => {
        const first = moreDropdownRef.current?.querySelector<HTMLElement>('[role="menu"] [role="menuitem"]');
        first?.focus();
      });
    }
  }, [moreDropdownOpen, isTvMode]);

  useEffect(() => {
    if (!isTvMode) return;
    if (profileDropdownOpen) {
      requestAnimationFrame(() => {
        const first = profileDropdownRef.current?.querySelector<HTMLElement>('[role="menu"] [role="menuitem"]');
        first?.focus();
      });
    }
  }, [profileDropdownOpen, isTvMode]);

  const primaryNavLinks = [
    { name: 'Home', path: '/', order: 1 },
    { name: 'Movies', path: '/movies', order: 2 },
    { name: 'TV Shows', path: '/tv', order: 3 },
    { name: 'Anime', path: '/anime', order: 4 }
  ];

  const socialIsBeta = !socialStatus || socialStatus.betaActive || !socialStatus.launchApproved;

  const secondaryNavLinks = [
    { name: 'Browse by Provider', path: '/browse-providers', icon: Compass },
    { name: 'Genres', path: '/genres', icon: Grid },
    { name: 'Curated Collections', path: '/collections', icon: Layers },
    { name: '4K Discovery', path: '/4k-discovery', icon: MonitorPlay },
    { name: '4K Watch Test', path: '/4k-watch-test', icon: Play },
    { name: 'Top 10', path: '/trending?timeWindow=day', icon: Trophy },
    { name: 'My List', path: '/my-list', icon: Bookmark },
    { name: 'Watch Queue', path: '/queue', icon: ListOrdered },
    { name: 'Binge Planner', path: '/binge-planner', icon: Clock },
    { name: 'Taste Analytics', path: '/taste-analytics', icon: Activity },
    { name: 'Year in ULTRA+', path: '/year-in-review', icon: Trophy },
    { name: 'Social', path: '/social', icon: Users, meta: socialIsBeta ? 'BETA' : undefined },
    { name: 'Community', path: '/community', icon: Globe, fullReload: true }
  ];

  const activeSecondaryLink = secondaryNavLinks.find(
    (l) => currentPath === l.path || currentPath.startsWith(`${l.path}?`) || currentPath.startsWith(`${l.path}/`)
  );

  const handleProfileSwitch = (targetProfileId: string) => {
    setProfileDropdownOpen(false);
    const target = profiles.find((p) => p.id === targetProfileId);
    if (!target) return;

    if (target.hasPin || target.isLocked) {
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
    }
  };

  const handleExitKidsMode = () => {
    if (user && activeProfile) {
      if (activeAgePolicy.hasPin) {
        openPinModal({
          title: 'Exit Kids Safe Zone',
          description: 'Enter the Parental PIN to leave Kids Mode and manage age settings.',
          targetProfileId: activeProfile.id,
          targetProfileName: activeProfile.displayName || activeProfile.name,
          onVerified: async (pin) => {
            const verification = await verifyParentalPinForAction(pin, 'exit_kids_mode', {
              profileId: activeProfile.id
            });
            if (!verification.verified) return false;
            if (profiles.some((p) => !p.isKids && p.id !== activeProfile.id)) {
              returnToProfilePicker();
            } else {
              await updateActiveProfile(
                { isKids: false, kidsModeLocked: false, profileType: 'adult', ageBand: '18+' },
                { parentalPin: pin, overrideToken: verification.token }
              );
            }
            return true;
          }
        });
        return;
      }

      if (profiles.some((p) => !p.isKids && p.id !== activeProfile.id)) {
        returnToProfilePicker();
      } else {
        onNavigate('/profile');
      }
      return;
    }

    // Guest Kids Mode exit
    if (activeAgePolicy.hasPin) {
      openPinModal({
        title: 'Exit Guest Kids Mode',
        description: 'Enter the Parental PIN to turn off Guest Kids Safe Zone.',
        targetProfileId: 'guest',
        targetProfileName: 'Guest Viewer',
        onVerified: async (pin) => {
          const verification = await verifyParentalPinForAction(pin, 'exit_kids_mode', {
            profileId: 'guest'
          });
          if (!verification.verified) return false;
          await updateGuestAgePolicy(
            { isKids: false, kidsModeLocked: false, profileType: 'adult', maxAgeBand: '18+' },
            { parentalPin: pin, overrideToken: verification.token }
          );
          return true;
        }
      });
    } else {
      void updateGuestAgePolicy({
        isKids: false,
        kidsModeLocked: false,
        profileType: 'adult',
        maxAgeBand: '18+'
      });
    }
  };

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-40 w-full transition-colors duration-200 ease-out">
        {/* Kids Mode Safe Zone Notice — docked cleanly inside fixed topbar stack so header never overlaps it */}
        {isKidsMode && (
          <div className="w-full bg-white text-black text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2 border-b border-black/15">
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span className="tracking-wide">
              Kids Safe Zone Active · Max Age Band {activeAgePolicy.maxAgeBand} ({activeAgePolicy.ratingRegion})
            </span>
            <button
              onClick={handleExitKidsMode}
              className="underline ml-2 hover:text-neutral-700 cursor-pointer font-extrabold whitespace-nowrap"
            >
              Exit Kids Mode
            </button>
          </div>
        )}

        {/* ULTRA+ Social Launch Announcement — strictly shown ONLY when server confirms approved & live */}
        {!isKidsMode && socialStatus?.isLiveAnnouncementActive && !announcementDismissed && (
          <div
            role="status"
            aria-live="polite"
            className={`w-full text-xs py-2 px-4 flex items-center justify-center gap-3 border-b ${
              isLight
                ? 'bg-neutral-950 text-white border-black/20'
                : 'bg-zinc-900 text-zinc-100 border-white/15'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0 opacity-85" />
            <span className="font-medium text-center leading-snug">
              {socialStatus.announcementText}
            </span>
            <button
              onClick={() => onNavigate('/social')}
              className="underline font-semibold whitespace-nowrap hover:opacity-80 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-sm"
            >
              Open Social
            </button>
            <button
              onClick={dismissAnnouncement}
              aria-label="Dismiss announcement"
              className="p-1 rounded hover:bg-white/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div
          className={`w-full px-4 sm:px-6 lg:px-8 transition-[padding] duration-200 pointer-events-none ${
            isScrolled ? 'pt-2.5 pb-1' : 'pt-3.5 pb-1'
          }`}
        >
        <div className="max-w-[1480px] mx-auto pointer-events-auto">
          {/* Header Navigation Surface */}
          <div
            className={`w-full min-h-[52px] rounded-full transition-colors duration-200 px-3 sm:px-4 lg:px-5 py-1.5 flex items-center justify-between gap-3 lg:gap-6 border backdrop-blur-md ${
              isLight
                ? isScrolled
                  ? 'bg-white/96 border-black/12 shadow-[0_6px_24px_rgba(0,0,0,0.08)]'
                  : 'bg-white/90 border-black/10 shadow-[0_4px_16px_rgba(0,0,0,0.06)]'
                : isScrolled
                ? 'bg-[#090B10]/94 border-white/12 shadow-[0_8px_28px_rgba(0,0,0,0.45)]'
                : 'bg-[#090B10]/84 border-white/12 shadow-[0_4px_18px_rgba(0,0,0,0.28)]'
            }`}
          >
            {/* Logo & Primary Nav */}
            <div className="flex items-center gap-3 md:gap-4 lg:gap-7 min-w-0 shrink-0">
              {/* ULTRA+ Brand Wordmark */}
              <button
                data-tv-group="top-nav"
                data-tv-order="0"
                onClick={() => onNavigate('/')}
                className="flex items-center gap-1.5 group focus:outline-none cursor-pointer shrink-0"
                aria-label="ULTRA+ Home"
              >
                <UltraPlusLogo size="md" />
              </button>

              {/* Responsive Navigation Links (Desktop Only - hidden on mobile) */}
              <nav
                ref={primaryNavArrow.containerRef}
                {...primaryNavArrow.containerProps}
                aria-label="Primary navigation"
                className="hidden md:flex items-center gap-1 lg:gap-1.5 shrink-0 relative"
              >
                {primaryNavLinks.map((link, index) => {
                  const isActive =
                    link.path === '/'
                      ? currentPath === '/'
                      : currentPath === link.path || currentPath.startsWith(`${link.path}/`);
                  return (
                    <button
                      key={link.path}
                      data-tv-group="top-nav"
                      data-tv-order={link.order}
                      data-tv-active={isActive ? 'true' : undefined}
                      {...(!isTvMode ? primaryNavArrow.getItemProps(index) : {})}
                      onClick={() => {
                        setMoreDropdownOpen(false);
                        onNavigate(link.path);
                      }}
                      title={link.name}
                      aria-label={link.name}
                      className={`relative h-9 inline-flex items-center px-2.5 lg:px-3.5 rounded-full transition-colors duration-150 select-none whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] text-[13px] ${
                        isLight
                          ? isActive
                            ? 'text-black font-bold'
                            : 'text-black/80 font-medium hover:text-black hover:bg-black/[0.06]'
                          : isActive
                          ? 'text-white font-bold'
                          : 'text-slate-200 font-medium hover:text-white hover:bg-white/[0.08]'
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="header-nav-indicator"
                          className={`absolute inset-0 rounded-full ${
                            isLight
                              ? 'bg-black/[0.09] border border-black/15'
                              : 'bg-white/[0.14] border border-white/18'
                          }`}
                          initial={false}
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                      <span className="relative z-10">{link.name}</span>
                    </button>
                  );
                })}

                {/* Search Trigger in Top Navigation */}
                <button
                  data-tv-group="top-nav"
                  data-tv-order="5"
                  {...(!isTvMode ? primaryNavArrow.getItemProps(4) : {})}
                  onClick={onOpenSearch}
                  title="Search movies & TV shows (/)"
                  aria-label="Search"
                  className={`inline-flex items-center justify-center gap-1.5 h-9 w-9 xl:w-auto xl:px-3.5 rounded-full transition-colors duration-150 select-none whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] text-[13px] font-medium ${
                    isLight
                      ? 'text-black/80 hover:text-black hover:bg-black/[0.06]'
                      : 'text-slate-200 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">Search</span>
                </button>

                {/* Secondary Navigation Dropdown */}
                <div className="relative" ref={moreDropdownRef}>
                  <button
                    data-tv-group="top-nav"
                    data-tv-order="6"
                    {...(!isTvMode ? primaryNavArrow.getItemProps(5) : {})}
                    onClick={() => setMoreDropdownOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 h-9 px-2.5 lg:px-3.5 rounded-full text-[13px] font-medium transition-colors duration-150 select-none whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] ${
                      isLight
                        ? activeSecondaryLink
                          ? 'text-black font-bold bg-black/[0.09] border border-black/15'
                          : 'text-black/80 hover:text-black hover:bg-black/[0.06]'
                        : activeSecondaryLink
                        ? 'text-white font-bold bg-white/[0.14] border border-white/20'
                        : 'text-slate-200 hover:text-white hover:bg-white/[0.08]'
                    }`}
                    aria-expanded={moreDropdownOpen}
                    aria-haspopup="menu"
                  >
                    <span>{activeSecondaryLink ? activeSecondaryLink.name : 'More'}</span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${moreDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {moreDropdownOpen && (
                    <div
                      ref={moreMenuArrow.containerRef}
                      {...moreMenuArrow.containerProps}
                      role="menu"
                      aria-label="More pages"
                      className={`absolute left-0 mt-2.5 w-56 rounded-xl p-1.5 z-50 border shadow-xl animate-in fade-in slide-in-from-top-1 duration-150 ${
                        isLight
                          ? 'bg-white border-black/12 text-black shadow-[0_14px_36px_rgba(0,0,0,0.12)]'
                          : 'bg-[#0C0E13] border-white/12 text-white shadow-[0_16px_40px_rgba(0,0,0,0.75)]'
                      }`}
                      onMouseLeave={() => setMoreDropdownOpen(false)}
                    >
                      {secondaryNavLinks.map((link, index) => {
                        const isActive = currentPath === link.path;
                        const Icon = link.icon;

                        return (
                          <button
                            key={link.path}
                            role="menuitem"
                            {...moreMenuArrow.getItemProps(index)}
                            onClick={() => {
                              setMoreDropdownOpen(false);
                              if ('fullReload' in link && link.fullReload) {
                                window.location.assign(link.path);
                              } else {
                                onNavigate(link.path);
                              }
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                              isLight
                                ? isActive
                                  ? 'bg-black/10 text-black font-bold focus-visible:ring-black'
                                  : 'text-black/85 hover:text-black hover:bg-black/[0.06] focus-visible:ring-black'
                                : isActive
                                ? 'bg-white/15 text-white font-bold focus-visible:ring-white'
                                : 'text-slate-200 hover:text-white hover:bg-white/10 focus-visible:ring-white'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Icon className={`w-3.5 h-3.5 ${isLight ? 'text-black' : 'text-white'}`} />
                              <span>{link.name}</span>
                            </div>
                            {'meta' in link && link.meta && (
                              <span
                                className={`text-[10px] font-semibold tracking-wider uppercase ${
                                  isLight ? 'text-black/60' : 'text-zinc-400'
                                }`}
                              >
                                {link.meta}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </nav>
            </div>

            {/* Right Navigation Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Dedicated Mobile Header Controls (Visible on mobile screens < md) */}
              <div className="flex md:hidden items-center gap-2 shrink-0">
                <button
                  onClick={onOpenSearch}
                  className={`w-10 h-10 rounded-full active:scale-95 border flex items-center justify-center transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-black'
                      : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/10 text-slate-200 hover:text-white'
                  }`}
                  aria-label="Search catalog"
                  title="Search movies & TV shows"
                >
                  <Search className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setIsMobileDrawerOpen(true)}
                  className={`w-10 h-10 rounded-full active:scale-95 border flex items-center justify-center transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-black'
                      : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/10 text-slate-200 hover:text-white'
                  }`}
                  aria-label="Open Navigation Menu"
                  title="Open Menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
              </div>

              {/* Right Action Icons & Profile Dropdown (Desktop Only - hidden on mobile) */}
              <div className="hidden md:flex items-center gap-1.5 lg:gap-2 shrink-0">
                {/* Watch Party Desktop Button */}
                {(() => {
                  const isWatchPartyActive =
                    currentPath === '/watch-party' ||
                    currentPath.startsWith('/watch-party/') ||
                    currentPath === '/party' ||
                    currentPath.startsWith('/party/');
                  return (
                    <button
                      type="button"
                      data-tv-group="top-nav"
                      data-tv-order="7"
                      onClick={() => onNavigate('/watch-party')}
                      aria-label="Watch Party"
                      title="Watch Party"
                      aria-current={isWatchPartyActive ? 'page' : undefined}
                      data-keep-white={isLight && isWatchPartyActive ? 'true' : undefined}
                      className={`relative w-9 h-9 rounded-full active:scale-95 border flex items-center justify-center transition-colors cursor-pointer group shrink-0 ${
                        isLight
                          ? isWatchPartyActive
                            ? 'bg-black text-white border-black'
                            : 'bg-black/[0.05] hover:bg-black/[0.1] border-black/10 text-black'
                          : isWatchPartyActive
                          ? 'bg-white/20 border-white/35 text-white'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/10 text-slate-200 hover:text-white'
                      }`}
                    >
                      <Popcorn className="w-4 h-4 text-inherit" />
                      <span
                        className={`pointer-events-none hidden md:block absolute top-full mt-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 border shadow-lg z-50 ${
                          isLight
                            ? 'bg-black text-white border-black/10'
                            : 'bg-[#0C1018] text-white border-white/15'
                        }`}
                      >
                        Watch Party
                      </span>
                    </button>
                  );
                })()}
              {/* Universal Command Center Trigger */}
              {onOpenCommandPalette && (
                <button
                  data-tv-group="top-nav"
                  data-tv-order="8"
                  onClick={onOpenCommandPalette}
                  className={`hidden 2xl:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full active:scale-[0.95] border transition-colors text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    isLight
                      ? 'bg-black/[0.05] hover:bg-black/[0.1] border-black/10 text-black'
                      : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/10 hover:border-white/25 text-slate-200 hover:text-white'
                  }`}
                  title="Command Center (Ctrl+K / ⌘K)"
                >
                  <Command className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-black' : 'text-white'}`} />
                  <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full border ${
                    isLight
                      ? 'bg-white border-black/15 text-black'
                      : 'bg-black/40 border-white/12 text-slate-300'
                  }`}>
                    ⌘K
                  </span>
                </button>
              )}

              {/* Fero AI Discovery Button */}
              <button
                data-tv-group="top-nav"
                data-tv-order="9"
                onClick={() => onNavigate('/fero')}
                className={`hidden lg:inline-flex items-center justify-center gap-1.5 h-9 w-9 xl:w-auto xl:px-3 rounded-full active:scale-[0.95] border text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-black/[0.05] hover:bg-black/[0.1] border-black/10 text-black'
                    : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/10 hover:border-white/25 text-slate-200 hover:text-white'
                }`}
                title="Fero AI Assistant"
                aria-label="Fero AI Assistant"
              >
                <Sparkles className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
                <span className="hidden xl:inline">Fero</span>
              </button>

              {/* Notification Center */}
              <NotificationCenter
                onNavigate={onNavigate}
                dataTvGroup="top-nav"
                dataTvOrder={10}
              />

              {/* Settings Trigger */}
              <button
                data-tv-group="top-nav"
                data-tv-order="11"
                onClick={() => onNavigate('/settings')}
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors active:scale-[0.95] shrink-0 cursor-pointer ${
                  isLight
                    ? currentPath === '/settings'
                      ? 'bg-black text-white border-black'
                      : 'bg-black/[0.05] hover:bg-black/[0.1] border-black/10 text-black'
                    : currentPath === '/settings'
                    ? 'bg-white/20 border-white/35 text-white'
                    : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/10 text-slate-200 hover:text-white'
                }`}
                data-keep-white={isLight && currentPath === '/settings' ? 'true' : undefined}
                aria-label="Settings"
                title="Settings & Configuration"
              >
                <Settings className="w-4 h-4 text-inherit" />
              </button>

              {/* Voluntary Support via Patreon */}
              <div data-tv-skip="true" className="hidden lg:flex items-center shrink-0">
                <PatreonSupportButton variant="header" />
              </div>

              {/* PWA Dedicated Install Page Trigger */}
              <div data-tv-skip="true" className="hidden lg:flex items-center shrink-0">
                <PWAInstallButton variant="header" onNavigate={onNavigate} />
              </div>

              {/* Profile Avatar Circular Trigger Button */}
              {user ? (
                <div className="relative" ref={profileDropdownRef}>
                  <button
                    data-tv-group="top-nav"
                    data-tv-order="12"
                    onClick={() => setProfileDropdownOpen((prev) => !prev)}
                    className={`relative p-0.5 rounded-full ring-2 focus:outline-none transition-all duration-200 cursor-pointer active:scale-95 shrink-0 flex items-center justify-center group ml-1 ${
                      isLight
                        ? 'ring-black/15 hover:ring-black/50 focus-visible:ring-black'
                        : 'ring-white/15 hover:ring-white/60 focus-visible:ring-white'
                    }`}
                    aria-expanded={profileDropdownOpen}
                    aria-haspopup="true"
                    aria-label={`Account & Profile: ${activeProfile?.displayName || activeProfile?.name || 'User'}`}
                    title={activeProfile?.displayName || activeProfile?.name || 'Profile'}
                  >
                    <ProfileAvatar profile={activeProfile} size="sm" showFrame={false} className="group-hover:scale-105 transition-transform" />
                    {isKidsMode && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-amber-400 border-2 border-black rounded-full" title="Kids Mode Active" />
                    )}
                  </button>

                  {/* Profile Dropdown Menu */}
                  {profileDropdownOpen && (
                    <div
                      ref={profileMenuArrow.containerRef}
                      {...profileMenuArrow.containerProps}
                      role="menu"
                      aria-label="Profile options"
                      className={`absolute right-0 mt-2.5 w-64 rounded-2xl p-2 z-50 border shadow-xl animate-in fade-in slide-in-from-top-1 duration-150 ${
                        isLight
                          ? 'bg-white border-black/12 text-black shadow-[0_18px_48px_rgba(0,0,0,0.14)]'
                          : 'bg-[#0C0E13] border-white/12 text-white shadow-[0_18px_48px_rgba(0,0,0,0.75)]'
                      }`}
                    >
                      {/* Active Profile Info Header */}
                      <div className={`px-3 py-2.5 border-b mb-2 flex items-center gap-2.5 rounded-xl ${
                        isLight ? 'border-black/10 bg-black/[0.03]' : 'border-white/10 bg-white/[0.04]'
                      }`}>
                        <ProfileAvatar profile={activeProfile} size="sm" showFrame={false} />
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-bold truncate ${isLight ? 'text-black' : 'text-white'}`}>
                            {activeProfile?.displayName || activeProfile?.name || 'Profile'}
                          </p>
                          <p className={`text-[11px] truncate ${isLight ? 'text-black/75' : 'text-slate-300'}`}>
                            {user.email || 'ULTRA+ Member'}
                          </p>
                        </div>
                      </div>

                      <div className="px-3 py-1 mb-1 flex items-center justify-between">
                        <p className={`text-[11px] font-semibold uppercase tracking-wider ${isLight ? 'text-black/75' : 'text-slate-300'}`}>Switch Profile</p>
                        <button
                          role="menuitem"
                          data-arrow-item="true"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            returnToProfilePicker();
                          }}
                          className={`text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isLight ? 'text-black hover:opacity-70' : 'text-white hover:text-slate-200'
                          }`}
                          title="Open Who's Watching Screen"
                        >
                          <Users className="w-3 h-3" />
                          <span>Who's Watching</span>
                        </button>
                      </div>

                      <div className="space-y-1">
                        {profiles.map((p) => (
                          <button
                            key={p.id}
                            role="menuitem"
                            data-arrow-item="true"
                            onClick={() => handleProfileSwitch(p.id)}
                            className={`w-full flex items-center justify-between p-2 rounded-2xl text-left text-xs font-medium transition-colors cursor-pointer ${
                              isLight
                                ? p.id === activeProfile?.id
                                  ? 'bg-black/10 text-black border border-black/15 font-bold'
                                  : 'hover:bg-black/5 text-black'
                                : p.id === activeProfile?.id
                                ? 'bg-white/20 text-white border border-white/30'
                                : 'hover:bg-white/10 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <ProfileAvatar profile={p} size="sm" showFrame={false} />
                              <span className="truncate">{p.displayName || p.name}</span>
                            </div>
                            {p.isKids && (
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                                isLight ? 'bg-black/10 text-black' : 'bg-white/15 text-white'
                              }`}>
                                KIDS
                              </span>
                            )}
                            {(p.hasPin || p.isLocked) && <Lock className={`w-3 h-3 ${isLight ? 'text-black/60' : 'text-slate-400'}`} />}
                          </button>
                        ))}

                        <div className={`border-t my-2 ${isLight ? 'border-black/10' : 'border-white/10'}`} />

                        <button
                          role="menuitem"
                          data-arrow-item="true"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            returnToProfilePicker();
                          }}
                          className={`w-full flex items-center gap-2 p-2.5 rounded-2xl text-xs font-semibold cursor-pointer ${
                            isLight ? 'text-black hover:bg-black/5' : 'text-slate-200 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          <Users className={`w-4 h-4 ${isLight ? 'text-black' : 'text-white'}`} />
                          <span>Who's Watching Picker</span>
                        </button>

                        <button
                          role="menuitem"
                          data-arrow-item="true"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            onNavigate('/profile');
                          }}
                          className={`w-full flex items-center gap-2 p-2.5 rounded-2xl text-xs font-medium cursor-pointer ${
                            isLight ? 'text-black hover:bg-black/5' : 'text-slate-200 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          <Settings className="w-4 h-4" />
                          <span>Customize Profile</span>
                        </button>
                        
                        <div className="py-1">
                          <PWAInstallButton
                            variant="menu-item"
                            onNavigate={(path) => {
                              setProfileDropdownOpen(false);
                              onNavigate(path);
                            }}
                          />
                        </div>

                        <button
                          role="menuitem"
                          data-arrow-item="true"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            onNavigate('/settings');
                          }}
                          className={`w-full flex items-center gap-2 p-2.5 rounded-2xl text-xs font-medium cursor-pointer ${
                            isLight ? 'text-black hover:bg-black/5' : 'text-slate-200 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          <User className="w-4 h-4" />
                          <span>Account & App Settings</span>
                        </button>

                        <button
                          role="menuitem"
                          data-arrow-item="true"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            signOutUser();
                          }}
                          className={`w-full flex items-center gap-2 p-2.5 rounded-2xl text-xs font-bold cursor-pointer ${
                            isLight
                              ? 'text-black hover:bg-rose-500/10'
                              : 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/10'
                          }`}
                        >
                          <LogIn className="w-4 h-4" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center ml-0.5 shrink-0">
                  <button
                    data-tv-group="top-nav"
                    data-tv-order="12"
                    onClick={() => onNavigate('/signin')}
                    data-keep-white={isLight ? 'true' : undefined}
                    className={`h-9 inline-flex items-center px-4 text-xs font-bold whitespace-nowrap shrink-0 rounded-full transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-black text-white hover:bg-neutral-800'
                        : 'bg-white text-black hover:bg-neutral-200'
                    }`}
                  >
                    Sign In
                  </button>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
        </div>
      </header>

      {/* ULTRA+ Dedicated Mobile Navigation Drawer */}
      <MobileNavDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        currentPath={currentPath}
        onNavigate={onNavigate}
        onOpenSearch={onOpenSearch}
      />

      {/* ULTRA+ Auth Sign In Modal */}
      <SignInModal
        isOpen={isSignInModalOpen}
        onClose={() => setIsSignInModalOpen(false)}
      />

      {/* ULTRA+ Global Language Selector Modal (180+ Languages via Google Features) */}
      <LanguageSelectorModal
        isOpen={isLanguageModalOpen}
        onClose={() => setIsLanguageModalOpen(false)}
      />
    </>
  );
};
