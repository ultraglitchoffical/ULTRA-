// ULTRA+ Floating Glassmorphic Mobile Bottom Dock Navigation Bar
// Applies EXCLUSIVELY to mobile devices (md:hidden). Desktop is completely unaffected.
// Recreates reference layout: 5 essential items, luminous capsule active state,
// backdrop blur, safe-area insets, and touch ergonomics (>= 44px hitboxes).

import React from 'react';
import { Home, Bookmark, Settings, Search, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ProfileAvatar } from '../profile/ProfileAvatar';

interface MobileNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
  onOpenCommandPalette?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentPath,
  onNavigate,
  onOpenSearch
}) => {
  const { activeProfile } = useAuth();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  // Exactly 5 key destinations: Home, My List, Settings, Search, Profile
  const items = [
    {
      name: 'Home',
      path: '/',
      icon: Home,
      isSearch: false,
      isActive: currentPath === '/'
    },
    {
      name: 'My List',
      path: '/my-list',
      icon: Bookmark,
      isSearch: false,
      isActive: currentPath === '/my-list' || currentPath.startsWith('/my-list/')
    },
    {
      name: 'Settings',
      path: '/settings',
      icon: Settings,
      isSearch: false,
      isActive: currentPath === '/settings' || currentPath.startsWith('/settings/')
    },
    {
      name: 'Search',
      path: '/search',
      icon: Search,
      isSearch: true,
      isActive: currentPath === '/search' || currentPath.startsWith('/search/')
    },
    {
      name: 'Profile',
      path: '/profile',
      icon: User,
      isSearch: false,
      isActive: currentPath === '/profile' || currentPath.startsWith('/profile/')
    }
  ];

  return (
    <nav
      className="fixed inset-x-0 z-40 md:hidden pointer-events-none flex justify-center px-3 sm:px-4"
      style={{
        bottom: 'max(0.75rem, env(safe-area-inset-bottom, 0.75rem))'
      }}
      aria-label="Mobile Navigation Dock"
      data-tv-group="bottom-dock"
    >
      {/* Floating Glassmorphic Capsule */}
      <div
        className={`pointer-events-auto flex items-center justify-center gap-1 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-full border backdrop-blur-2xl transition-all shadow-[0_12px_40px_rgba(0,0,0,0.6)] ${
          isLight
            ? 'bg-white/85 border-black/15 shadow-[0_8px_32px_rgba(0,0,0,0.12)] text-black'
            : 'bg-[#060709]/75 border-white/20 shadow-[0_16px_48px_rgba(0,0,0,0.7)] text-white'
        }`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.isActive;

          return (
            <button
              key={item.name}
              data-tv-dock-item={item.name.toLowerCase().replace(/\s+/g, '-')}
              onClick={() => {
                if (item.isSearch) {
                  onOpenSearch();
                } else {
                  onNavigate(item.path);
                }
              }}
              className={`flex flex-col items-center justify-center rounded-full transition-all duration-200 cursor-pointer active:scale-95 touch-manipulation min-h-[44px] ${
                isActive
                  ? isLight
                    ? 'px-3.5 sm:px-4 py-1 text-black font-extrabold bg-black/[0.08] border border-black/20 shadow-xs'
                    : 'px-3.5 sm:px-4 py-1 text-white font-extrabold bg-white/20 border border-white/35 shadow-[0_0_14px_rgba(255,255,255,0.25)] backdrop-blur-md'
                  : isLight
                  ? 'px-2.5 sm:px-3 py-1 text-black/65 hover:text-black hover:bg-black/[0.04]'
                  : 'px-2.5 sm:px-3 py-1 text-slate-400 hover:text-white hover:bg-white/[0.06]'
              }`}
              title={item.name}
              aria-label={item.name}
              aria-current={isActive ? 'page' : undefined}
            >
              {item.name === 'Profile' && activeProfile ? (
                <div className={`p-0.5 rounded-full transition-all ${isActive ? 'ring-2 ring-white/60' : ''}`}>
                  <ProfileAvatar profile={activeProfile} size="sm" showFrame={false} className="w-5 h-5" />
                </div>
              ) : (
                <Icon
                  className={`w-4.5 h-4.5 transition-transform ${
                    isActive ? 'stroke-[2.5] scale-105' : 'stroke-[1.8]'
                  }`}
                />
              )}
              <span
                className={`text-[10px] tracking-tight mt-0.5 whitespace-nowrap ${
                  isActive ? 'font-black' : 'font-medium'
                }`}
              >
                {item.name}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
