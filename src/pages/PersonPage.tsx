// ULTRA+ Person & Filmmaker Profile Page

import React, { useState, useEffect, useMemo } from 'react';
import { PersonDetails, ContentItem } from '../types/index';
import { api } from '../services/api';
import { ContentCard } from '../components/cards/ContentCard';
import { CardSkeleton } from '../components/ui/RatingBadge';
import { User, Calendar, MapPin, Film, Award, ArrowLeft } from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';
import { getOptimizedImageUrl } from '../utils/performance';

export const PersonPage: React.FC<{ id: number; onNavigate: (path: string) => void }> = ({ id, onNavigate }) => {
  const [person, setPerson] = useState<PersonDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const rawCastCredits = useMemo<ContentItem[]>(
    () =>
      (person?.castCredits || []).map((c) => ({
        id: c.id,
        title: c.title,
        type: c.type || 'movie',
        overview: c.character ? `Character: ${c.character}` : '',
        posterPath: c.posterPath,
        backdropPath: null,
        releaseDate: c.releaseDate,
        year: c.year,
        rating: c.rating || 0,
        voteCount: 0,
        genres: [],
        popularity: 50
      })),
    [person?.castCredits]
  );

  const { filteredItems: filteredCredits, isCheckingPolicy } = usePolicyFilteredItems(rawCastCredits, !isLoading && Boolean(person));

  const filmographyNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: filteredCredits.length
  });

  const personAtmosphereItem = useMemo(() => {
    const leadCredit = filteredCredits.find((c) => Boolean(c.backdropPath || c.posterPath));
    if (leadCredit) return leadCredit;
    if (person?.profilePath) {
      return {
        id: `person_${person.id}`,
        title: person.name,
        posterPath: person.profilePath,
        backdropPath: person.profilePath
      };
    }
    return null;
  }, [filteredCredits, person]);

  usePageDefaultAtmosphere(personAtmosphereItem, 'detail');

  const profileImage = person?.profilePath
    ? getOptimizedImageUrl(person.profilePath, 'hero')
    : 'https://ultraplus.ai.studio/favicon.svg';

  const structuredData = person ? {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": person.name,
    "description": person.biography?.slice(0, 300),
    "image": profileImage,
    "birthDate": person.birthday,
    "birthPlace": person.placeOfBirth,
    "jobTitle": person.knownForDepartment
  } : undefined;

  usePageSEO({
    title: person?.name ? `${person.name} — Filmography & Biography | ULTRA+` : 'Filmography & Cast Profile | ULTRA+',
    description: person?.biography ? person.biography.slice(0, 200) : 'Explore complete filmographies, roles, and creative credits on ULTRA+.',
    path: `/person/${id}`,
    image: profileImage,
    type: 'profile',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Discover', path: '/discover' },
      { name: person?.name || 'Cast Profile', path: `/person/${id}` }
    ],
    structuredData
  });

  useEffect(() => {
    let isMounted = true;
    api.getPersonDetails(id)
      .then((data) => {
        if (isMounted) setPerson(data);
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => {
      isMounted = false;
    };
  }, [id]);

  if (isLoading || !person) {
    return (
      <div className="min-h-screen pb-20 px-4 sm:px-8 max-w-7xl mx-auto pt-24 sm:pt-28 space-y-6">
        <div className="flex gap-6 items-center">
          <div className="w-36 h-36 rounded-2xl bg-slate-800 animate-pulse shrink-0" />
          <div className="space-y-3 flex-1">
            <div className="h-8 w-64 bg-slate-800 rounded animate-pulse" />
            <div className="h-4 w-96 bg-slate-900 rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // castCredits resolved fail-closed above via usePolicyFilteredItems

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-10">
      <div data-tv-zone="person-nav" className="flex items-center">
        <button
          type="button"
          onClick={() => onNavigate('__BACK__')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-white transition-all cursor-pointer active:scale-95"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>
      {/* Profile Header */}
      <div className="flex flex-col md:flex-row gap-8 items-start">
        {person.profilePath ? (
          <img
            src={person.profilePath}
            alt={person.name}
            referrerPolicy="no-referrer"
            className="w-44 h-60 rounded-2xl object-cover ring-2 ring-slate-800 shadow-2xl shrink-0"
          />
        ) : (
          <div className="w-44 h-60 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-500 font-bold text-4xl shrink-0">
            {person.name[0]}
          </div>
        )}

        <div className="space-y-4 flex-1">
          <div>
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-white/30 text-white border border-white/40">
              {person.knownForDepartment || 'Acting & Directing'}
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight mt-2">
              {person.name}
            </h1>
          </div>

          <div className="flex items-center gap-4 text-xs sm:text-sm text-slate-400 font-medium flex-wrap">
            {person.birthday && (
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-white" />
                Born {person.birthday}
              </span>
            )}
            {person.placeOfBirth && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-white" />
                {person.placeOfBirth}
              </span>
            )}
          </div>

          {person.biography && (
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
              {person.biography}
            </p>
          )}
        </div>
      </div>

      {/* Filmography Grid */}
      <div className="space-y-4 pt-6 border-t border-slate-800">
        <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
          <Film className="w-5 h-5 text-white" />
          <span>Filmography ({isCheckingPolicy ? '...' : filteredCredits.length} Titles)</span>
        </h2>

        {isCheckingPolicy ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : (
          <div
            ref={filmographyNav.containerRef}
            {...filmographyNav.containerProps}
            data-tv-group="grid"
            role="list"
            aria-label="Filmography"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4"
          >
            {filteredCredits.map((item, index) => (
              <ContentCard
                key={`person_credit_${item.type}_${item.id}_${index}`}
                item={item}
                variant="poster"
                onNavigate={onNavigate}
                tabIndex={filmographyNav.getItemTabIndex(index)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
