import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { WatchProvider } from '../../types/index';
import { api } from '../../services/api';
import { ProviderLogo } from '../ui/ProviderLogo';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';

interface ProviderShowcaseRowProps {
  onNavigate: (path: string) => void;
}

export const ProviderShowcaseRow: React.FC<ProviderShowcaseRowProps> = ({ onNavigate }) => {
  const { activeProfile, activeAgePolicy } = useAuth();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const region = (activeProfile?.regionPreference || activeAgePolicy?.ratingRegion || 'US').toUpperCase();
  const [providers, setProviders] = useState<WatchProvider[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    api
      .getWatchProviders('movie', region)
      .then((list) => {
        if (mounted && Array.isArray(list)) {
          setProviders(list.slice(0, 24));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, [region]);

  const {
    containerRef: rowRef,
    containerProps,
    getItemProps
  } = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: providers.length,
    rovingTabIndex: false
  });

  const handleScroll = (direction: 'left' | 'right') => {
    if (!rowRef.current) return;
    const { scrollLeft, clientWidth } = rowRef.current;
    rowRef.current.scrollTo({
      left: direction === 'left' ? scrollLeft - clientWidth * 0.7 : scrollLeft + clientWidth * 0.7,
      behavior: 'smooth'
    });
  };

  if (!loaded || providers.length === 0) return null;

  return (
    <section
      data-tv-group="rail"
      data-tv-rail-id="rail-browse-by-provider"
      className="relative my-7 sm:my-9 px-4 sm:px-8 md:px-12 group/row cv-auto"
    >
      <div className="flex items-center justify-between mb-3.5 sm:mb-4">
        <div className="flex items-baseline gap-2.5">
          <h3 className={`text-[19px] sm:text-[22px] font-bold tracking-tight ${isLight ? 'text-black' : 'text-white'}`}>
            Browse by Provider
          </h3>
          <span className={`text-xs font-medium ${isLight ? 'text-black/55' : 'text-white/50'}`}>
            {region}
          </span>
        </div>

        <button
          type="button"
          data-tv-skip="true"
          onClick={() => onNavigate(`/browse-providers?region=${encodeURIComponent(region)}`)}
          className={`inline-flex items-center gap-1 text-xs font-bold transition-colors cursor-pointer ${
            isLight ? 'text-black/70 hover:text-black' : 'text-white/70 hover:text-white'
          }`}
        >
          <span>See All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="relative">
        <button
          type="button"
          data-tv-skip="true"
          onClick={() => handleScroll('left')}
          aria-label="Scroll providers left"
          className={`hidden md:flex absolute -left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full items-center justify-center border backdrop-blur-md opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer ${
            isLight
              ? 'bg-white/90 border-black/15 text-black shadow-md'
              : 'bg-black/75 border-white/15 text-white shadow-lg'
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          ref={rowRef}
          {...containerProps}
          role="list"
          aria-label="Streaming providers"
          className="flex items-start gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2 scroll-smooth"
        >
          {providers.map((provider, index) => (
            <button
              key={provider.id}
              type="button"
              role="listitem"
              data-tv-card="true"
              {...getItemProps(index)}
              onClick={() =>
                onNavigate(
                  `/browse-providers?providerId=${provider.id}&region=${encodeURIComponent(region)}`
                )
              }
              className="group/prov shrink-0 w-24 sm:w-28 flex flex-col items-center gap-2 text-center focus:outline-none cursor-pointer"
            >
              <div
                className={`w-20 h-20 sm:w-22 sm:h-22 rounded-2xl p-2 flex items-center justify-center border transition-all duration-200 group-hover/prov:scale-105 group-focus-visible/prov:ring-2 ${
                  isLight
                    ? 'bg-white/80 border-black/10 group-hover/prov:border-black/30 group-focus-visible/prov:ring-black shadow-sm'
                    : 'bg-white/[0.06] border-white/[0.1] group-hover/prov:border-white/35 group-focus-visible/prov:ring-white shadow-lg'
                }`}
              >
                <ProviderLogo
                  name={provider.name}
                  logoPath={provider.logoPath}
                  size="lg"
                  className="!w-14 !h-14 sm:!w-16 sm:!h-16 !rounded-xl !border-0"
                />
              </div>
              <span
                className={`text-xs font-semibold leading-snug line-clamp-2 w-full transition-colors ${
                  isLight
                    ? 'text-black/75 group-hover/prov:text-black'
                    : 'text-slate-300 group-hover/prov:text-white'
                }`}
              >
                {provider.name}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          data-tv-skip="true"
          onClick={() => handleScroll('right')}
          aria-label="Scroll providers right"
          className={`hidden md:flex absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full items-center justify-center border backdrop-blur-md opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer ${
            isLight
              ? 'bg-white/90 border-black/15 text-black shadow-md'
              : 'bg-black/75 border-white/15 text-white shadow-lg'
          }`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
};
