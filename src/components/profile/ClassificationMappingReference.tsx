// Interactive ULTRA+ Classification Mapping & Regional Reference Viewer
// Strictly separates Movie ratings (/movie/{id}/release_dates) and TV series ratings (/tv/{id}/content_ratings).

import React, { useMemo, useState } from 'react';
import { getMappingReferenceSnapshot } from '../../services/classification/regionMappings';
import { Film, Tv, ShieldCheck, Info } from 'lucide-react';

interface ClassificationMappingReferenceProps {
  defaultRegion?: string;
  compact?: boolean;
}

export const ClassificationMappingReference: React.FC<ClassificationMappingReferenceProps> = ({
  defaultRegion = 'US',
  compact = false
}) => {
  const snapshot = useMemo(() => getMappingReferenceSnapshot(), []);
  const [selectedRegion, setSelectedRegion] = useState<string>(() => {
    const normalized = defaultRegion.toUpperCase() === 'UK' ? 'GB' : defaultRegion.toUpperCase();
    return snapshot.supportedRegions.some((r) => r.code === normalized) ? normalized : 'US';
  });

  const activeRegionMeta =
    snapshot.supportedRegions.find((r) => r.code === selectedRegion) || snapshot.supportedRegions[0];
  const movieTable = snapshot.movieMappings[selectedRegion] || {};
  const tvTable = snapshot.tvMappings[selectedRegion] || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-[var(--theme-text)] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
            <span>ULTRA+ Universal Age Bands & Regional Reference (v{snapshot.mappingVersion})</span>
          </h4>
          <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
            Official TMDB Movie and TV certifications are evaluated separately and mapped conservatively upward.
          </p>
        </div>

        <select
          value={selectedRegion}
          onChange={(e) => setSelectedRegion(e.target.value)}
          aria-label="Inspect rating system region"
          className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-white outline-none cursor-pointer"
        >
          {snapshot.supportedRegions.map((reg) => (
            <option key={reg.code} value={reg.code}>
              {reg.code} — {reg.name}
            </option>
          ))}
        </select>
      </div>

      {/* ULTRA+ Bands */}
      <div className={`grid gap-2.5 ${compact ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-1 sm:grid-cols-5'}`}>
        {snapshot.ultraBands.map((b) => (
          <div
            key={b.band}
            className="p-3 rounded-xl bg-slate-900/70 border border-white/10 space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white">{b.band}</span>
              <span className="text-[10px] font-mono text-slate-400">{b.ageRangeLabel}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">{b.description}</p>
          </div>
        ))}
      </div>

      {/* Side-by-side Movie vs TV Tables */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-slate-900/60 border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Film className="w-3.5 h-3.5 text-slate-300" />
              <span>Movies ({activeRegionMeta.movieBoard})</span>
            </span>
            <span className="text-[10px] font-mono text-slate-400">{selectedRegion} • release_dates</span>
          </div>
          <div className="divide-y divide-white/5">
            {Object.entries(movieTable).map(([officialCode, band]) => (
              <div key={`m-${officialCode}`} className="flex items-center justify-between px-4 py-2 text-xs">
                <span className="font-mono font-bold text-slate-200">{officialCode}</span>
                <span className="text-slate-400">maps to</span>
                <span className="font-bold text-white">{band}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900/60 border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Tv className="w-3.5 h-3.5 text-slate-300" />
              <span>TV Series ({activeRegionMeta.tvBoard})</span>
            </span>
            <span className="text-[10px] font-mono text-slate-400">{selectedRegion} • content_ratings</span>
          </div>
          <div className="divide-y divide-white/5">
            {Object.entries(tvTable).map(([officialCode, band]) => (
              <div key={`t-${officialCode}`} className="flex items-center justify-between px-4 py-2 text-xs">
                <span className="font-mono font-bold text-slate-200">{officialCode}</span>
                <span className="text-slate-400">maps to</span>
                <span className="font-bold text-white">{band}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Assumptions & Limitations */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
        <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-slate-400" />
          <span>Data Sources, Assumptions & Regional Coverage Notes</span>
        </div>
        <ul className="space-y-1 text-[11px] text-slate-400 list-disc pl-4 leading-relaxed">
          {snapshot.assumptionsAndLimitations.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      </div>
    </div>
  );
};
