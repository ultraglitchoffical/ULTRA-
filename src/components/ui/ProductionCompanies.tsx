import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { ProductionCompany } from '../../types/index';
import { getPerformanceState } from '../../utils/performance';

export interface ProductionCompaniesProps {
  companies?: ProductionCompany[] | null;
  className?: string;
  variant?: 'compact' | 'detailed' | 'clean';
  ariaLabel?: string;
}

// Known TMDB Production Companies that use black/dark monochrome logos
const KNOWN_DARK_COMPANY_IDS = new Set<number>([
  1, 4, 5, 12, 14, 21, 33, 43, 56, 60, 79, 81, 174, 284, 290, 291, 503, 508, 521, 559, 923, 1632, 1645, 3172, 7291, 7505, 8281, 9195, 9996, 10146, 10163, 11090, 11461, 22213, 41077
]);

const KNOWN_DARK_COMPANY_NAMES = [
  'a24', 'legendary', 'syncopy', 'regency', 'blumhouse', 'bad robot', 'lucasfilm',
  'annapurna', 'village roadshow', 'plan b', 'participant', 'working title',
  'scott free', 'relativity', 'film4', 'focus features', 'lionsgate', 'paramount',
  'amblin', 'tsg', 'searchlight', 'fox searchlight', 'touchstone', 'tristar',
  'new line', 'miramax', 'mgm', 'metro-goldwyn-mayer', 'united artists',
  'dreamworks', 'universal', 'columbia', 'studiocanal', 'studio canal', 'newline'
];

function isKnownDarkCompany(company: ProductionCompany): boolean {
  if (KNOWN_DARK_COMPANY_IDS.has(company.id)) return true;
  if (!company.name) return false;
  const lowerName = company.name.toLowerCase();
  return KNOWN_DARK_COMPANY_NAMES.some(term => lowerName.includes(term));
}

export const ProductionCompanies: React.FC<ProductionCompaniesProps> = ({
  companies,
  className = '',
  variant = 'detailed',
  ariaLabel = 'Production Companies'
}) => {
  // Track detected dark monochrome logo IDs
  const [detectedDarkIds, setDetectedDarkIds] = useState<Record<number, boolean>>({});

  if (!companies || !Array.isArray(companies) || companies.length === 0) {
    return null;
  }

  // Filter valid company entries
  const validCompanies = companies.filter(c => c && (c.name || c.logoPath));
  if (validCompanies.length === 0) {
    return null;
  }

  /**
   * On image load, test if image is dark via offscreen canvas if allowed,
   * without affecting image display or removing the image element.
   */
  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement, Event>, company: ProductionCompany) => {
    if (getPerformanceState().effectiveProfile === 'low-resource') return;
    if (isKnownDarkCompany(company)) return;
    const img = event.currentTarget;
    if (!img || !img.complete || img.naturalWidth === 0) return;

    let canvas: HTMLCanvasElement | null = null;
    try {
      canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      canvas.width = 16;
      canvas.height = 16;
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;

      let totalLum = 0;
      let totalSat = 0;
      let count = 0;

      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha > 30) {
          count++;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          totalLum += (0.299 * r + 0.587 * g + 0.114 * b);
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          totalSat += (max === 0 ? 0 : (max - min) / max);
        }
      }

      if (count > 0 && (totalLum / count) < 100 && (totalSat / count) < 0.25) {
        setDetectedDarkIds(prev => ({ ...prev, [company.id]: true }));
      }
    } catch {
      // Ignore canvas read errors so image logo is NEVER removed
    } finally {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas = null;
      }
    }
  };

  if (variant === 'clean') {
    return (
      <section aria-label={ariaLabel} className={`pt-1 ${className}`}>
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-8">
          {validCompanies.slice(0, 6).map((company) => {
            const countryTag = company.originCountry ? ` (${company.originCountry})` : '';

            if (company.logoPath) {
              return (
                <div
                  key={`prod_comp_clean_${company.id}`}
                  className="group flex items-center justify-center h-9 sm:h-10 max-w-[130px] sm:max-w-[155px]"
                  title={`${company.name}${countryTag}`}
                >
                  <img
                    src={company.logoPath}
                    alt={`${company.name} logo`}
                    referrerPolicy="no-referrer"
                    onLoad={(e) => handleImageLoad(e, company)}
                    className="max-h-7 sm:max-h-8 w-auto max-w-full object-contain brightness-0 dark:invert opacity-75 group-hover:opacity-100 transition-opacity duration-200"
                    loading="lazy"
                  />
                </div>
              );
            }

            return (
              <span
                key={`prod_comp_clean_text_${company.id}`}
                title={`${company.name}${countryTag}`}
                className="text-xs font-bold uppercase tracking-widest text-slate-600 dark:text-slate-300/80 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {company.name}
              </span>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={ariaLabel} className={`space-y-2.5 ${className}`}>
      <div className="flex items-center gap-2">
        <Building2 className="w-4 h-4 text-purple-400 shrink-0" />
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {ariaLabel}
        </h4>
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        {validCompanies.map((company) => {
          const countryTag = company.originCountry ? ` (${company.originCountry})` : '';

          if (company.logoPath) {
            const isDark = detectedDarkIds[company.id] || isKnownDarkCompany(company);

            return (
              <div
                key={`prod_comp_${company.id}`}
                className="group relative flex items-center justify-center p-2.5 sm:p-3 rounded-2xl bg-slate-900/70 hover:bg-slate-800/90 border border-slate-800/80 hover:border-purple-500/40 transition-all duration-300 min-w-[100px] max-w-[180px] sm:max-w-[220px] h-12 sm:h-14 shadow-sm"
                title={`${company.name}${countryTag}`}
              >
                <img
                  src={company.logoPath}
                  alt={`${company.name} logo`}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => handleImageLoad(e, company)}
                  className={`max-h-7 sm:max-h-9 w-auto max-w-full object-contain transition-all duration-200 ${
                    isDark
                      ? 'invert filter brightness-150 contrast-125 group-hover:brightness-200'
                      : 'brightness-100 contrast-100 group-hover:brightness-110'
                  }`}
                  loading="lazy"
                />
              </div>
            );
          }

          // Fallback text badge ONLY when company has no logoPath provided from TMDB
          return (
            <div
              key={`prod_comp_text_${company.id}`}
              className="px-3 py-1.5 rounded-xl bg-slate-900/70 hover:bg-slate-800/90 border border-slate-800/80 text-xs font-semibold text-slate-300 hover:text-white transition-colors flex items-center gap-1.5 shadow-sm"
              title={`${company.name}${countryTag}`}
            >
              <span>{company.name}</span>
              {company.originCountry && (
                <span className="text-[10px] font-mono font-bold text-slate-500 uppercase px-1 py-0.2 rounded bg-black/40">
                  {company.originCountry}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
