// ULTRA+ Mobile Bottom Floating Gloss Dock Navigation Bar
// Touch-optimized with safe-area insets and tactile feedback

import React from 'react';
import { Home, Search, Compass, Bookmark, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ProfileAvatar } from '../profile/ProfileAvatar';

interface MobileNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
  onOpenCommandPalette?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ currentPath, onNavigate, onOpenSearch, onOpenCommandPalette }) => {
  const { activeProfile } = useAuth();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const items = [
    { name: 'Home', path: '/', icon: Home, isSearch: false },
    { name: 'Search', path: '/search', icon: Search, isSearch: true },
    { name: 'Discover', path: '/discover', icon: Compass, isSearch: false },
    { name: 'My List', path: '/my-list', icon: Bookmark, isSearch: false },
    { name: 'Profile', path: '/profile', icon: User, isSearch: false }
  ];

  return (
    <nav
      className={`fixed bottom-0 inset-x-0 z-40 md:hidden backdrop-blur-xl border-t px-2 pt-1.5 ${
        isLight
          ? 'bg-white/90 border-black/10 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]'
          : 'bg-[#060709]/75 border-white/10 shadow-[0_-4px_24px_rgba(0,0,0,0.3)]'
      }`}
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0.75rem))' }}
      aria-label="Mobile Navigation"
    >
      <div className="flex items-center justify-around max-w-lg mx-auto">
        {items.map((item) => {
          const isActive = !item.isSearch && (currentPath === item.path || (item.path !== '/' && currentPath.startsWith(item.path)));
          const Icon = item.icon;

          return (
            <button
              key={item.name}
              onClick={() => {
                if (item.isSearch) {
                  onOpenSearch();
                } else {
                  onNavigate(item.path);
                }
              }}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-2xl min-w-[52px] min-h-[44px] transition-all duration-150 cursor-pointer active:scale-95 touch-manipulation ${
                isActive
                  ? 'text-[var(--ultra-text-primary)] bg-[var(--ultra-accent-surface)] border border-[var(--ultra-accent-border)] shadow-sm'
                  : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              {item.name === 'Profile' && activeProfile ? (
                <div className={`p-0.5 rounded-full ${isActive ? 'ring-2 ring-[var(--ultra-accent)]' : ''}`}>
                  <ProfileAvatar profile={activeProfile} size="sm" showFrame={false} />
                </div>
              ) : (
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5] text-[var(--ultra-text-primary)]' : 'stroke-2'}`} />
              )}
              <span className={`text-[10px] mt-0.5 font-bold tracking-tight ${isActive ? 'text-[var(--ultra-text-primary)]' : 'text-[var(--ultra-text-secondary)]'}`}>
                {item.name}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

