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
      {/* Mobile Bottom Dock Capsule */}
      <div
        className={`pointer-events-auto flex items-center justify-center gap-1 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-full border backdrop-blur-md transition-colors shadow-[0_10px_30px_rgba(0,0,0,0.65)] ${
          isLight
            ? 'bg-white/95 border-black/12 shadow-[0_8px_24px_rgba(0,0,0,0.14)] text-black'
            : 'bg-[#090B10]/94 border-white/14 text-white'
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
              className={`flex flex-col items-center justify-center rounded-full transition-colors duration-150 cursor-pointer active:scale-95 touch-manipulation min-h-[44px] ${
                isActive
                  ? isLight
                    ? 'px-3.5 sm:px-4 py-1 text-black font-bold bg-black/[0.09] border border-black/15'
                    : 'px-3.5 sm:px-4 py-1 text-white font-bold bg-white/[0.15] border border-white/22'
                  : isLight
                  ? 'px-2.5 sm:px-3 py-1 text-black/75 hover:text-black hover:bg-black/[0.05]'
                  : 'px-2.5 sm:px-3 py-1 text-slate-300 hover:text-white hover:bg-white/[0.08]'
              }`}
              title={item.name}
              aria-label={item.name}
              aria-current={isActive ? 'page' : undefined}
            >
              {item.name === 'Profile' && activeProfile ? (
                <div className={`p-0.5 rounded-full ${isActive ? (isLight ? 'ring-2 ring-black/40' : 'ring-2 ring-white/50') : ''}`}>
                  <ProfileAvatar profile={activeProfile} size="sm" showFrame={false} className="w-5 h-5" />
                </div>
              ) : (
                <Icon
                  className={`w-4.5 h-4.5 ${
                    isActive ? 'stroke-[2.25]' : 'stroke-[1.8]'
                  }`}
                />
              )}
              <span
                className={`text-[11px] leading-tight tracking-tight mt-0.5 whitespace-nowrap ${
                  isActive ? 'font-bold' : 'font-medium'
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
