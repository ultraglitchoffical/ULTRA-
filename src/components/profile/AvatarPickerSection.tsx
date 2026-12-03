// ULTRA+ Reusable Avatar Picker Section (Built-In Categorized Avatars, Custom Image Upload, Initials)

import React, { useState } from 'react';
import { Upload, RefreshCw, Trash2, ArrowLeft } from 'lucide-react';
import {
  PRESET_AVATARS,
  BROWSABLE_AVATAR_CATEGORIES,
  AvatarCategory
} from '../../utils/profileCustomization';
import { PresetAvatarArtwork } from './ProfileAvatar';

export interface AvatarPickerSectionProps {
  avatarType: 'initials' | 'preset' | 'custom';
  presetAvatarId: string;
  customAvatarUrl: string | null;
  onSelectInitials: () => void;
  onSelectPreset: (presetId: string) => void;
  onOpenUploader: () => void;
  onRemoveCustomAvatar: () => void;
}

export const AvatarPickerSection: React.FC<AvatarPickerSectionProps> = ({
  avatarType,
  presetAvatarId,
  customAvatarUrl,
  onSelectInitials,
  onSelectPreset,
  onOpenUploader,
  onRemoveCustomAvatar
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | AvatarCategory>('all');

  const filteredPresets =
    selectedCategory === 'all'
      ? PRESET_AVATARS
      : PRESET_AVATARS.filter((p) => p.category === selectedCategory);

  return (
    <div className="space-y-4">
      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[#07090D] border border-white/10">
        <button
          type="button"
          onClick={() => onSelectPreset(presetAvatarId || PRESET_AVATARS[0].id)}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            avatarType === 'preset'
              ? 'bg-white text-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Built-In Avatars
        </button>

        <button
          type="button"
          onClick={onOpenUploader}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            avatarType === 'custom'
              ? 'bg-white text-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Upload Image
        </button>

        <button
          type="button"
          onClick={onSelectInitials}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            avatarType === 'initials'
              ? 'bg-white text-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Initials
        </button>
      </div>

      {/* Built-In Categorized Browser */}
      {avatarType === 'preset' && (
        <div className="space-y-3">
          {/* Category Filter Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {BROWSABLE_AVATAR_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/15 border-white/40 text-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white hover:border-white/20'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Avatar Grid */}
          <div className="grid grid-cols-5 sm:grid-cols-6 gap-2.5 max-h-52 overflow-y-auto pr-1 custom-scrollbar">
            {filteredPresets.map((preset) => {
              const isSelected = presetAvatarId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  title={preset.name}
                  aria-label={`Select ${preset.name} avatar`}
                  className={`group relative aspect-square rounded-full p-0.5 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    isSelected
                      ? 'ring-2 ring-white scale-[1.04]'
                      : 'opacity-80 hover:opacity-100 hover:scale-[1.03]'
                  }`}
                >
                  <PresetAvatarArtwork preset={preset} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Upload Controls */}
      {avatarType === 'custom' && (
        <div className="p-4 rounded-2xl bg-[#121620] border border-white/10 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenUploader}
              className="min-h-[44px] px-4 rounded-xl bg-white text-black hover:bg-slate-200 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
            >
              {customAvatarUrl ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Replace Image</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Image</span>
                </>
              )}
            </button>

            {customAvatarUrl && (
              <button
                type="button"
                onClick={onRemoveCustomAvatar}
                className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Image</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectPreset(presetAvatarId || PRESET_AVATARS[0].id)}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Built-In Avatars</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Supports JPEG, PNG, and WebP up to 5 MB with interactive circular cropping.
          </p>
        </div>
      )}

      {/* Initials Notice */}
      {avatarType === 'initials' && (
        <div className="p-3.5 rounded-2xl bg-[#121620] border border-white/10 text-xs text-slate-300 flex items-center justify-between gap-3">
          <span>Uses your profile initials with your chosen accent color.</span>
          <button
            type="button"
            onClick={onOpenUploader}
            className="text-xs font-semibold text-white hover:underline shrink-0 cursor-pointer"
          >
            Or upload image
          </button>
        </div>
      )}
    </div>
  );
};
