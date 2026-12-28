// Optional Guest Profile Picture Picker (Presets or Client-Compressed Raster Upload — Always Skippable)

import React, { useRef, useState } from 'react';
import { Upload, X, Check, Image as ImageIcon } from 'lucide-react';
import { GUEST_AVATAR_PRESETS, WatchPartyAvatar } from '../ui/WatchPartyAvatar';

interface GuestAvatarSelectorProps {
  displayName: string;
  value?: string;
  onChange: (avatar: string | undefined) => void;
  compact?: boolean;
}

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_DATA_URI_LENGTH = 60000;

function compressImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas image processing unavailable in this browser.'));
          return;
        }

        // Center square crop
        const minSide = Math.min(img.width, img.height) || 1;
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let quality = 0.84;
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        while (dataUrl.length > MAX_DATA_URI_LENGTH && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > MAX_DATA_URI_LENGTH) {
          reject(new Error('Image is still too large after compression. Choose a simpler picture.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const GuestAvatarSelector: React.FC<GuestAvatarSelectorProps> = ({
  displayName,
  value,
  onChange,
  compact = false
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
      setError('Use PNG, JPG, WebP, or GIF images only.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Image must be under 5 MB.');
      return;
    }

    setIsProcessing(true);
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file);
      onChange(dataUrl);
    } catch (err: any) {
      setError(err?.message || 'Unable to process image.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className={`rounded-xl bg-white/[0.03] border border-white/10 ${compact ? 'p-3' : 'p-3.5'} space-y-2.5`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <WatchPartyAvatar name={displayName || 'Guest'} avatar={value} size={compact ? 'md' : 'lg'} />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>Guest Avatar</span>
              <span className="text-[10px] font-mono text-slate-400">(Optional)</span>
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {value ? 'Shown in call tiles, chat & roster' : 'Using default color initial — skip or pick one'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => inputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3 h-3" />
            <span>{isProcessing ? 'Sizing...' : 'Upload'}</span>
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                onChange(undefined);
              }}
              title="Reset to default initial"
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Presets */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
            <ImageIcon className="w-3 h-3" />
            Presets ({GUEST_AVATAR_PRESETS.length})
          </span>
          {value?.startsWith('preset:') && (
            <span className="text-[11px] font-medium text-slate-200 truncate">
              {GUEST_AVATAR_PRESETS.find((p) => p.id === value)?.label || 'Custom preset'}
            </span>
          )}
        </div>
        <div className="grid grid-cols-6 sm:grid-cols-9 gap-2">
          {GUEST_AVATAR_PRESETS.map((preset) => {
            const active = value === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setError(null);
                  onChange(active ? undefined : preset.id);
                }}
                title={preset.label}
                aria-label={`Select ${preset.label} guest avatar`}
                className={`relative justify-self-center rounded-full p-0.5 transition-transform cursor-pointer ${
                  active ? 'ring-2 ring-white scale-105' : 'opacity-80 hover:opacity-100 hover:scale-105'
                }`}
              >
                <WatchPartyAvatar name={displayName || 'Guest'} avatar={preset.id} size="sm" />
                {active && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 text-black flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="text-[11px] text-rose-400 font-medium">{error}</p>}
    </div>
  );
};
