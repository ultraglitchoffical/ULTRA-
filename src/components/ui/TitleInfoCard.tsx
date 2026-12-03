import React from 'react';
import { ProductionCompanies } from './ProductionCompanies';
import { ClassificationResult } from '../../types/classification';

export interface TitleInfoCardProps {
  item: any;
  type: 'movie' | 'tv';
  classification?: ClassificationResult | null;
  isEpisodeView?: boolean;
  fallbackRuntime?: number;
  showStudioLogos?: boolean;
  className?: string;
}

function formatLanguageName(item: any): string | null {
  const code = item?.originalLanguage;
  const spoken = Array.isArray(item?.spokenLanguages) ? item.spokenLanguages : [];
  const matched = code
    ? spoken.find((l: any) => l?.iso_639_1?.toLowerCase() === String(code).toLowerCase())
    : spoken[0];

  if (matched?.english_name) return matched.english_name;
  if (matched?.name) return matched.name;

  if (code) {
    try {
      const displayNames = new Intl.DisplayNames(['en'], { type: 'language' });
      const resolved = displayNames.of(String(code));
      if (resolved) return resolved.charAt(0).toUpperCase() + resolved.slice(1);
    } catch {
      return String(code).toUpperCase();
    }
  }
  return null;
}

function formatShortDate(dateStr?: string): string | null {
  if (!dateStr) return null;
  const trimmed = String(dateStr).trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed.includes('T') ? trimmed : `${trimmed}T00:00:00Z`);
  if (isNaN(parsed.getTime())) return trimmed;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(parsed);
}

function formatCurrency(amount?: number): string | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(amount);
}

function formatRuntimeWithEndTime(minutes: number): { duration: string; endsAt: string } {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const duration = hours > 0 ? (mins > 0 ? `${hours}h ${mins}m` : `${hours}h`) : `${mins}m`;
  const endDate = new Date(Date.now() + minutes * 60000);
  const endsAt = endDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return { duration, endsAt };
}

export const TitleInfoCard: React.FC<TitleInfoCardProps> = ({
  item,
  type,
  classification,
  isEpisodeView = false,
  fallbackRuntime,
  showStudioLogos = true,
  className = ''
}) => {
  if (!item) return null;

  const effectiveRuntime =
    typeof item.runtime === 'number' && item.runtime > 0
      ? item.runtime
      : typeof fallbackRuntime === 'number' && fallbackRuntime > 0
      ? fallbackRuntime
      : 0;

  const languageName = formatLanguageName(item);
  const primaryDate = formatShortDate(
    type === 'tv' ? item.firstAirDate || item.releaseDate : item.releaseDate
  );
  const lastAirDate = type === 'tv' ? formatShortDate(item.lastAirDate) : null;
  const budgetStr = type === 'movie' ? formatCurrency(item.budget) : null;
  const revenueStr = type === 'movie' ? formatCurrency(item.revenue) : null;

  const resolvedClassification: ClassificationResult | null = classification || item.classification || null;
  const fallbackCertCode = type === 'tv' ? item.contentRating || item.certification : item.certification;

  const rows: Array<{ label: string; value: React.ReactNode }> = [];

  if (resolvedClassification || fallbackCertCode) {
    const code = resolvedClassification?.officialCode;
    const region = resolvedClassification?.officialRegion || resolvedClassification?.requestedRegion || 'US';
    const band = resolvedClassification?.ultraBand;
    const showSeriesNote = type === 'tv' && (isEpisodeView || resolvedClassification?.isSeriesLevelForEpisode);

    rows.push({
      label: 'Age Rating',
      value: (
        <div className="text-right space-y-0.5">
          <div>
            {code ? (
              <span>
                <span className="text-slate-900 dark:text-white font-semibold">
                  {code} ({region})
                </span>
                {band && (
                  <span className="text-slate-500 dark:text-slate-400 font-normal"> • ULTRA+ {band}</span>
                )}
              </span>
            ) : fallbackCertCode ? (
              <span className="text-slate-900 dark:text-white font-semibold">{fallbackCertCode}</span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Unrated ({resolvedClassification?.requestedRegion || 'TMDB'})
              </span>
            )}
          </div>
          {resolvedClassification?.isFallbackRegion && resolvedClassification.officialRegion && (
            <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
              {resolvedClassification.requestedRegion} unavailable; using {resolvedClassification.officialRegion} rating
            </div>
          )}
          {showSeriesNote && (
            <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
              Series-level classification (no per-episode TMDB rating)
            </div>
          )}
        </div>
      )
    });
  }

  if (effectiveRuntime > 0) {
    const { duration, endsAt } = formatRuntimeWithEndTime(effectiveRuntime);
    rows.push({
      label: type === 'tv' ? 'Episode Runtime' : 'Runtime',
      value: (
        <span>
          <span className="text-slate-900 dark:text-white font-semibold">{duration}</span>
          <span className="text-slate-500 dark:text-slate-400 font-normal"> • Ends {endsAt}</span>
        </span>
      )
    });
  }

  if (languageName) {
    rows.push({
      label: 'Language',
      value: languageName
    });
  }

  if (primaryDate) {
    rows.push({
      label: type === 'tv' ? 'First Aired' : 'Release Date',
      value: primaryDate
    });
  }

  if (type === 'tv') {
    if (lastAirDate) {
      rows.push({
        label: 'Last Aired',
        value: lastAirDate
      });
    }
    if (item.numberOfSeasons) {
      rows.push({
        label: 'Seasons',
        value: `${item.numberOfSeasons}${item.numberOfEpisodes ? ` (${item.numberOfEpisodes} episodes)` : ''}`
      });
    }
    if (item.status) {
      rows.push({
        label: 'Status',
        value: item.status
      });
    }
  } else {
    if (budgetStr) {
      rows.push({
        label: 'Budget',
        value: budgetStr
      });
    }
    if (revenueStr) {
      rows.push({
        label: 'Revenue',
        value: revenueStr
      });
    }
    if (!budgetStr && !revenueStr && item.status) {
      rows.push({
        label: 'Status',
        value: item.status
      });
    }
  }

  const logoEntities = type === 'tv' ? item.networks : item.productionCompanies;
  const hasLogos = Array.isArray(logoEntities) && logoEntities.length > 0;
  if (rows.length === 0 && !hasLogos) return null;

  return (
    <div className={`w-full max-w-md space-y-5 ${className}`}>
      {rows.length > 0 && (
        <div className="rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.06] backdrop-blur-md border border-slate-900/10 dark:border-white/10 divide-y divide-slate-900/10 dark:divide-white/10 overflow-hidden shadow-xl">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-start justify-between gap-4 px-5 py-3 text-sm"
            >
              <span className="text-slate-600 dark:text-slate-400 font-medium shrink-0">
                {row.label}
              </span>
              <span className="text-slate-900 dark:text-white font-semibold text-right tabular-nums min-w-0">
                {row.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {showStudioLogos && hasLogos && (
        <ProductionCompanies
          companies={logoEntities}
          variant="clean"
          ariaLabel={type === 'tv' ? 'Networks' : 'Production Companies'}
        />
      )}
    </div>
  );
};
