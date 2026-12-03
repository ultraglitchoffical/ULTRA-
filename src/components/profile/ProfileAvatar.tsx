// ULTRA+ Profile Avatar Component
// Renders Initials, Layered Preset Vector Artwork, or Custom Uploaded Avatar with automatic fallback.

import React, { useState, useEffect } from 'react';
import { UserProfile } from '../../types/index';
import { getInitials } from '../../utils/getInitials';
import {
  getPresetAvatarById,
  PresetAvatar,
  PROFILE_FRAMES
} from '../../utils/profileCustomization';

export const PresetAvatarArtwork: React.FC<{
  preset: PresetAvatar;
  className?: string;
  iconScaleClass?: string;
}> = ({ preset, className = 'w-full h-full rounded-full', iconScaleClass = 'w-[58%] h-[58%]' }) => {
  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center bg-gradient-to-br ${preset.gradient} select-none ${className}`}
      style={preset.backdropStyle ? { background: preset.backdropStyle } : undefined}
    >
      {/* Subtle top inner gloss highlight */}
      <div
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background:
            'radial-gradient(circle at 30% 20%, rgba(255,255,255,0.18) 0%, transparent 58%)'
        }}
        aria-hidden="true"
      />
      {preset.shapes && preset.shapes.length > 0 ? (
        <svg
          className={`relative z-10 ${iconScaleClass}`}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          {preset.shapes.map((shape, idx) => {
            if (shape.type === 'circle') {
              return <circle key={idx} {...(shape.props as any)} />;
            }
            if (shape.type === 'rect') {
              return <rect key={idx} {...(shape.props as any)} />;
            }
            if (shape.type === 'polygon') {
              return <polygon key={idx} {...(shape.props as any)} />;
            }
            if (shape.type === 'line') {
              return <line key={idx} {...(shape.props as any)} />;
            }
            return <path key={idx} {...(shape.props as any)} />;
          })}
        </svg>
      ) : (
        <svg
          className={`relative z-10 ${iconScaleClass} text-white`}
          fill="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d={preset.svgIcon} />
        </svg>
      )}
    </div>
  );
};

interface ProfileAvatarProps {
  profile: UserProfile | null;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  showFrame?: boolean;
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  profile,
  size = 'md',
  className = '',
  showFrame = true
}) => {
  const customSrc = profile?.customAvatarUrl || (profile?.avatarType === 'custom' ? profile?.avatar : undefined) || (profile?.avatar && (profile.avatar.startsWith('http') || profile.avatar.startsWith('data:')) ? profile.avatar : undefined);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [customSrc]);

  if (!profile) {
    return (
      <div
        className={`rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-400 font-bold ${getSizeClass(size)} ${className}`}
      >
        U
      </div>
    );
  }

  const name = profile.displayName || profile.name || 'User';
  const initials = getInitials(name);
  const frameObj =
    PROFILE_FRAMES.find((f) => f.id === (profile.profileFrame || 'none')) || PROFILE_FRAMES[0];
  const accentColor = profile.accentColor || '#3B82F6';

  const resolvedType =
    profile.avatarType ||
    (customSrc
      ? 'custom'
      : profile.presetAvatarId
      ? 'preset'
      : 'initials');

  const canShowCustom = resolvedType === 'custom' && Boolean(customSrc) && !imageFailed;

  let content: React.ReactNode = null;

  if (canShowCustom && customSrc) {
    content = (
      <img
        src={customSrc}
        alt={name}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => setImageFailed(true)}
        className="w-full h-full object-cover rounded-full bg-zinc-950"
      />
    );
  } else if (
    (resolvedType === 'preset' || (imageFailed && profile.presetAvatarId)) &&
    profile.presetAvatarId
  ) {
    const preset = getPresetAvatarById(profile.presetAvatarId);
    content = <PresetAvatarArtwork preset={preset} />;
  } else {
    content = (
      <div
        className="w-full h-full rounded-full flex items-center justify-center font-bold text-white shadow-inner select-none"
        style={{
          background: `linear-gradient(145deg, ${accentColor} 0%, #0B0E14 100%)`
        }}
      >
        <span className={getInitialsTextSize(size)}>{initials}</span>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-full shrink-0 overflow-hidden ${getSizeClass(size)} ${
        showFrame ? frameObj.cssClass : ''
      } ${className}`}
      style={
        {
          '--accent': accentColor
        } as React.CSSProperties
      }
    >
      {content}
    </div>
  );
};

function getSizeClass(size: 'sm' | 'md' | 'lg' | 'xl' | '2xl'): string {
  switch (size) {
    case 'sm':
      return 'w-8 h-8';
    case 'md':
      return 'w-10 h-10';
    case 'lg':
      return 'w-16 h-16';
    case 'xl':
      return 'w-24 h-24';
    case '2xl':
      return 'w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36';
    default:
      return 'w-10 h-10';
  }
}

function getInitialsTextSize(size: 'sm' | 'md' | 'lg' | 'xl' | '2xl'): string {
  switch (size) {
    case 'sm':
      return 'text-xs';
    case 'md':
      return 'text-sm';
    case 'lg':
      return 'text-xl';
    case 'xl':
      return 'text-2xl sm:text-3xl';
    case '2xl':
      return 'text-2xl sm:text-4xl';
    default:
      return 'text-sm';
  }
}
