import React from 'react';
import { ClassificationResult } from '../../types/classification';

export interface CertificationBadgeProps {
  certification?: string | null;
  classification?: ClassificationResult | null;
  type?: 'movie' | 'tv';
  region?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  showTooltip?: boolean;
  showUltraBand?: boolean;
  showRegion?: boolean;
  showUnrated?: boolean;
  isEpisodeView?: boolean;
}

const MPA_EXPLANATIONS: Record<string, string> = {
  G: 'General Audiences — All ages admitted',
  PG: 'Parental Guidance Suggested — Some material may not be suitable for children',
  'PG-13': 'Parents Strongly Cautioned — Some material may be inappropriate for children under 13',
  R: 'Restricted — Under 17 requires accompanying parent or adult guardian',
  'NC-17': 'Adults Only — No one 17 and under admitted',
  NR: 'Not Rated — Film has not been officially submitted or rated',
  UR: 'Unrated — Contains content not submitted to MPA'
};

const TV_EXPLANATIONS: Record<string, string> = {
  'TV-Y': 'All Children — Appropriate for all children',
  'TV-Y7': 'Older Children — Designed for children age 7 and above',
  'TV-G': 'General Audience — Suitable for all ages with little or no violence',
  'TV-PG': 'Parental Guidance Suggested — May contain mild violence or suggestive dialogue',
  'TV-14': 'Parents Strongly Cautioned — May contain material unsuitable for children under 14',
  'TV-MA': 'Mature Audience Only — Specifically designed to be viewed by adults (17+)',
  NR: 'Not Rated — Program has not received an official television rating'
};

interface RatingSvgSpec {
  src: string;
  kind: 'mpa' | 'tv';
  svgWidth: number;
  svgHeight: number;
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
}

const RATING_SVG_SPECS: Record<string, RatingSvgSpec> = {
  G: {
    src: '/assets/aistudio/MPA_G_RATING_f612399f.svg',
    kind: 'mpa',
    svgWidth: 74.49547,
    svgHeight: 43.1,
    cropX: 7.28,
    cropY: 4.66,
    cropWidth: 41.16,
    cropHeight: 34.56
  },
  PG: {
    src: '/assets/aistudio/MPA_PG_RATING_78dde51d.svg',
    kind: 'mpa',
    svgWidth: 103.1109,
    svgHeight: 63.776,
    cropX: 5.28,
    cropY: 23.29,
    cropWidth: 73.42,
    cropHeight: 33.84
  },
  'PG-13': {
    src: '/assets/aistudio/MPA_PG-13_RATING_14947ad9.svg',
    kind: 'mpa',
    svgWidth: 109.8652,
    svgHeight: 55.68267,
    cropX: 2.39,
    cropY: 26.0,
    cropWidth: 83.44,
    cropHeight: 22.35
  },
  R: {
    src: '/assets/aistudio/MPA_R_RATING_c18834f0.svg',
    kind: 'mpa',
    svgWidth: 83.7544,
    svgHeight: 67.19067,
    cropX: 4.75,
    cropY: 19.84,
    cropWidth: 54.51,
    cropHeight: 39.48
  },
  'NC-17': {
    src: '/assets/aistudio/MPA_NC-17_RATING_ba7367e0.svg',
    kind: 'mpa',
    svgWidth: 115.8328,
    svgHeight: 52.88533,
    cropX: 3.54,
    cropY: 21.67,
    cropWidth: 88.63,
    cropHeight: 22.94
  },
  'TV-G': {
    src: '/assets/aistudio/tv-g-nobg_a36c3125.svg',
    kind: 'tv',
    svgWidth: 500,
    svgHeight: 500,
    cropX: 20,
    cropY: 86,
    cropWidth: 460,
    cropHeight: 334
  },
  'TV-PG': {
    src: '/assets/aistudio/tv-pg-nobg_62ae09ab.svg',
    kind: 'tv',
    svgWidth: 500,
    svgHeight: 500,
    cropX: 20,
    cropY: 86,
    cropWidth: 460,
    cropHeight: 334
  },
  'TV-14': {
    src: '/assets/aistudio/tv-14-nobg_7ece9b1c.svg',
    kind: 'tv',
    svgWidth: 500,
    svgHeight: 500,
    cropX: 20,
    cropY: 86,
    cropWidth: 460,
    cropHeight: 334
  },
  'TV-Y7': {
    src: '/assets/aistudio/tv-y7-nobg_b32e2c50.svg',
    kind: 'tv',
    svgWidth: 500,
    svgHeight: 500,
    cropX: 20,
    cropY: 86,
    cropWidth: 460,
    cropHeight: 334
  },
  'TV-MA': {
    src: '/assets/aistudio/tv-ma-nobg_75213335.svg',
    kind: 'tv',
    svgWidth: 500,
    svgHeight: 500,
    cropX: 20,
    cropY: 86,
    cropWidth: 460,
    cropHeight: 334
  }
};

function normalizeCertification(raw: string): string {
  const upper = raw.trim().toUpperCase().replace(/\s+/g, '-');
  if (upper === 'PG13' || upper === 'PG-13') return 'PG-13';
  if (upper === 'NC17' || upper === 'NC-17') return 'NC-17';
  if (upper === 'TVG' || upper === 'TV-G') return 'TV-G';
  if (upper === 'TVPG' || upper === 'TV-PG') return 'TV-PG';
  if (upper === 'TV14' || upper === 'TV-14') return 'TV-14';
  if (upper === 'TVY7' || upper === 'TV-Y7' || upper === 'TV-Y7-FV' || upper === 'TVY7FV') return 'TV-Y7';
  if (upper === 'TVMA' || upper === 'TV-MA') return 'TV-MA';
  if (upper === 'TVY' || upper === 'TV-Y') return 'TV-Y';
  return upper;
}

function getExplanation(
  cert: string,
  type?: 'movie' | 'tv',
  classification?: ClassificationResult | null,
  isEpisodeView?: boolean
): string {
  if (classification?.explanation) {
    return isEpisodeView && type === 'tv' && !classification.isSeriesLevelForEpisode
      ? `${classification.explanation} Series-level rating (TMDB does not publish per-episode ratings).`
      : classification.explanation;
  }
  const normalized = normalizeCertification(cert);
  if (type === 'tv' || normalized.startsWith('TV-')) {
    return TV_EXPLANATIONS[normalized] || `${cert} — TV Content Classification`;
  }
  return MPA_EXPLANATIONS[normalized] || `${cert} — Official Motion Picture Classification`;
}

const GLYPH_HEIGHT_PX: Record<'mpa' | 'tv', Record<'xs' | 'sm' | 'md' | 'lg', number>> = {
  mpa: { xs: 10, sm: 12, md: 14, lg: 17 },
  tv: { xs: 14, sm: 16, md: 19, lg: 22 }
};

export const CertificationBadge: React.FC<CertificationBadgeProps> = ({
  certification,
  classification,
  type,
  region,
  size = 'sm',
  className = '',
  showTooltip = true,
  showUltraBand = false,
  showRegion = false,
  showUnrated = false,
  isEpisodeView = false
}) => {
  const effectiveRaw = classification?.officialCode || certification;
  const cleanCert = effectiveRaw && typeof effectiveRaw === 'string'
    ? normalizeCertification(effectiveRaw)
    : '';

  const effectiveType = classification?.mediaType || type;
  const effectiveRegion = classification?.officialRegion || classification?.requestedRegion || region;

  if (!cleanCert || cleanCert === '0' || cleanCert === 'NONE') {
    if (!showUnrated || classification?.state === 'pending') return null;
    const unratedLabel = effectiveRegion ? `NR · ${effectiveRegion}` : 'NR';
    const explanation = classification?.explanation || 'Unrated or regional classification unavailable on TMDB.';
    const sizeClasses = {
      xs: 'px-1.5 py-0.5 text-[9px] font-extrabold rounded tracking-wide border',
      sm: 'px-2 py-0.5 text-[10px] font-extrabold rounded tracking-wider border',
      md: 'px-2.5 py-1 text-xs font-black rounded-md tracking-wider border',
      lg: 'px-3 py-1 text-sm font-black rounded-lg tracking-wider border'
    }[size];

    return (
      <span
        className={`inline-flex items-center gap-1.5 font-mono uppercase select-none transition-all shadow-md border border-black/15 dark:border-white/25 bg-white/90 dark:bg-black/85 backdrop-blur-md text-slate-700 dark:text-slate-300 ${sizeClasses} ${className}`}
        title={showTooltip ? explanation : undefined}
        aria-label={explanation}
      >
        <span>{unratedLabel}</span>
      </span>
    );
  }

  const explanation = getExplanation(cleanCert, effectiveType, classification, isEpisodeView);
  const svgSpec =
    (!effectiveRegion || effectiveRegion === 'US' || cleanCert.startsWith('TV-') || cleanCert === 'PG-13' || cleanCert === 'NC-17')
      ? RATING_SVG_SPECS[cleanCert]
      : undefined;

  const suffixParts: string[] = [];
  if ((showRegion || classification?.isFallbackRegion) && effectiveRegion) {
    suffixParts.push(effectiveRegion);
  }
  if (showUltraBand && classification?.ultraBand) {
    suffixParts.push(`ULTRA+ ${classification.ultraBand}`);
  }
  const suffixText = suffixParts.join(' · ');

  if (svgSpec) {
    const targetHeight = GLYPH_HEIGHT_PX[svgSpec.kind][size];
    const targetWidth = Number(((targetHeight * svgSpec.cropWidth) / svgSpec.cropHeight).toFixed(2));

    const containerPadding = {
      xs: 'px-1.5 py-[3px] rounded',
      sm: 'px-2 py-1 rounded',
      md: 'px-2.5 py-1 rounded-md',
      lg: 'px-3 py-1.5 rounded-lg'
    }[size];

    return (
      <span
        className={`inline-flex items-center justify-center gap-1.5 select-none transition-all shadow-md border border-black/15 dark:border-white/25 bg-white/90 dark:bg-black/85 backdrop-blur-md ${containerPadding} ${className}`}
        title={showTooltip ? explanation : undefined}
        aria-label={`Parental rating: ${cleanCert}${suffixText ? ` (${suffixText})` : ''}. ${explanation}`}
      >
        <span
          className="relative inline-block overflow-hidden shrink-0"
          style={{ width: `${targetWidth}px`, height: `${targetHeight}px` }}
        >
          <img
            src={svgSpec.src}
            alt={cleanCert}
            draggable={false}
            className="absolute max-w-none pointer-events-none select-none brightness-0 dark:invert"
            style={{
              width: `${(svgSpec.svgWidth / svgSpec.cropWidth) * 100}%`,
              height: `${(svgSpec.svgHeight / svgSpec.cropHeight) * 100}%`,
              left: `${-(svgSpec.cropX / svgSpec.cropWidth) * 100}%`,
              top: `${-(svgSpec.cropY / svgSpec.cropHeight) * 100}%`
            }}
          />
        </span>
        {suffixText && (
          <span className="text-[10px] font-bold tracking-wide text-slate-700 dark:text-slate-300 border-l border-black/15 dark:border-white/20 pl-1.5 leading-none">
            {suffixText}
          </span>
        )}
      </span>
    );
  }

  const sizeClasses = {
    xs: 'px-1.5 py-0.5 text-[9px] font-extrabold rounded tracking-wide border',
    sm: 'px-2 py-0.5 text-[10px] font-extrabold rounded tracking-wider border',
    md: 'px-2.5 py-1 text-xs font-black rounded-md tracking-wider border',
    lg: 'px-3 py-1 text-sm font-black rounded-lg tracking-wider border'
  }[size];

  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 font-mono uppercase select-none transition-all shadow-md border border-black/15 dark:border-white/25 bg-white/90 dark:bg-black/85 backdrop-blur-md text-black dark:text-slate-100 ${sizeClasses} ${className}`}
      title={showTooltip ? explanation : undefined}
      aria-label={`Parental rating: ${cleanCert}${suffixText ? ` (${suffixText})` : ''}. ${explanation}`}
    >
      <span>{cleanCert}</span>
      {suffixText && (
        <span className="text-[9px] font-sans font-bold tracking-normal text-slate-600 dark:text-slate-300 border-l border-black/15 dark:border-white/20 pl-1.5 leading-none normal-case">
          {suffixText}
        </span>
      )}
    </span>
  );
};
