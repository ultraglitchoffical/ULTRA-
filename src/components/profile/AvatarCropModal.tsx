// ULTRA+ Custom Profile Avatar Cropper, Validator & Supabase Storage Uploader

import React, { useState, useRef, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Check,
  X,
  Upload,
  AlertCircle,
  RotateCcw,
  Move
} from 'lucide-react';
import {
  validateAvatarImageFile,
  loadImageElement,
  clampCropOffsets,
  renderCroppedAvatarBlob,
  uploadProfileAvatarImage
} from '../../services/profileAvatarStorageService';

interface AvatarCropModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCropComplete: (avatarUrl: string) => void;
  userId?: string | null;
  profileId?: string | null;
}

const CROP_STAGE_PX = 256;

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  isOpen,
  onClose,
  onCropComplete,
  userId,
  profileId
}) => {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isFileDragging, setIsFileDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragOriginRef = useRef({ startX: 0, startY: 0, originX: 0, originY: 0 });
  const objectUrlRef = useRef<string | null>(null);

  // Clean up transient Object URL on unmount or modal close
  useEffect(() => {
    if (!isOpen) {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setImageSrc(null);
      setNaturalSize(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setError(null);
      setIsProcessing(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const processSelectedFile = async (file: File) => {
    setError(null);
    const validation = await validateAvatarImageFile(file);
    if (!validation.valid) {
      setError(validation.error || 'Invalid image file.');
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const tempUrl = URL.createObjectURL(file);
    objectUrlRef.current = tempUrl;

    try {
      const img = await loadImageElement(tempUrl);
      imageRef.current = img;
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
      setImageSrc(tempUrl);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    } catch (err: any) {
      URL.revokeObjectURL(tempUrl);
      objectUrlRef.current = null;
      setError(err?.message || 'Unable to decode this image. Please try another file.');
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleDropZone = (e: React.DragEvent) => {
    e.preventDefault();
    setIsFileDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const updateZoomSafely = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    if (naturalSize) {
      setOffset((prev) => {
        const clamped = clampCropOffsets({
          stageSize: CROP_STAGE_PX,
          zoom: clampedZoom,
          offsetX: prev.x,
          offsetY: prev.y,
          naturalWidth: naturalSize.width,
          naturalHeight: naturalSize.height
        });
        return { x: clamped.offsetX, y: clamped.offsetY };
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageSrc) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !naturalSize) return;
    const rawX = dragOriginRef.current.originX + (e.clientX - dragOriginRef.current.startX);
    const rawY = dragOriginRef.current.originY + (e.clientY - dragOriginRef.current.startY);
    const clamped = clampCropOffsets({
      stageSize: CROP_STAGE_PX,
      zoom,
      offsetX: rawX,
      offsetY: rawY,
      naturalWidth: naturalSize.width,
      naturalHeight: naturalSize.height
    });
    setOffset({ x: clamped.offsetX, y: clamped.offsetY });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleSave = async () => {
    if (!imageRef.current || !naturalSize || isProcessing) return;

    setIsProcessing(true);
    setError(null);
    try {
      const rendered = await renderCroppedAvatarBlob(imageRef.current, {
        stageSize: CROP_STAGE_PX,
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
        naturalWidth: naturalSize.width,
        naturalHeight: naturalSize.height
      });

      const uploaded = await uploadProfileAvatarImage({
        userId,
        profileId,
        blob: rendered.blob,
        dataUrl: rendered.dataUrl,
        mimeType: rendered.mimeType
      });

      onCropComplete(uploaded.url);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to process and save this avatar image.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Compute exact pixel display dimensions for the preview stage so preview == exported canvas
  const baseScale = naturalSize
    ? Math.max(CROP_STAGE_PX / naturalSize.width, CROP_STAGE_PX / naturalSize.height)
    : 1;
  const previewImgWidth = naturalSize ? naturalSize.width * baseScale * zoom : CROP_STAGE_PX;
  const previewImgHeight = naturalSize ? naturalSize.height * baseScale * zoom : CROP_STAGE_PX;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      data-tv-modal="true"
      aria-label="Upload and crop profile picture"
    >
      <div className="w-full max-w-md bg-[#0D1017] border border-white/10 rounded-2xl p-6 space-y-5 shadow-2xl relative">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">Upload Profile Image</h3>
            <p className="text-xs text-slate-400 mt-0.5">JPEG, PNG, or WebP up to 5 MB</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            data-tv-modal-close="true"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close image cropper"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!imageSrc ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsFileDragging(true);
            }}
            onDragLeave={() => setIsFileDragging(false)}
            onDrop={handleDropZone}
            className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer transition-colors ${
              isFileDragging
                ? 'border-white/70 bg-white/10'
                : 'border-white/15 hover:border-white/40 bg-[#121620]'
            }`}
          >
            <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-white">
              <Upload className="w-5 h-5" />
            </div>
            <div className="text-center space-y-1">
              <p className="text-sm font-semibold text-white">Choose or drop an image</p>
              <p className="text-xs text-slate-400">Validated and cropped to circular avatar dimensions</p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileInputChange}
              className="hidden"
            />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Circular Crop Stage */}
            <div className="flex flex-col items-center gap-2">
              <div
                className="relative rounded-full overflow-hidden border-2 border-white/30 bg-[#050608] select-none touch-none cursor-grab active:cursor-grabbing shadow-xl"
                style={{ width: CROP_STAGE_PX, height: CROP_STAGE_PX }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <img
                  src={imageSrc}
                  alt="Avatar crop preview"
                  draggable={false}
                  className="pointer-events-none select-none max-w-none absolute top-1/2 left-1/2"
                  style={{
                    width: `${previewImgWidth}px`,
                    height: `${previewImgHeight}px`,
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`
                  }}
                />
                <div className="absolute inset-0 rounded-full ring-1 ring-inset ring-white/25 pointer-events-none" />
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Move className="w-3.5 h-3.5" />
                <span>Drag image to reposition</span>
              </div>
            </div>

            {/* Zoom & Reset Controls */}
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => updateZoomSafely(zoom - 0.15)}
                disabled={zoom <= 1 || isProcessing}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <input
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={zoom}
                onChange={(e) => updateZoomSafely(parseFloat(e.target.value))}
                disabled={isProcessing}
                className="w-36 accent-white cursor-pointer"
                aria-label="Zoom level"
              />

              <button
                type="button"
                onClick={() => updateZoomSafely(zoom + 0.15)}
                disabled={zoom >= 3 || isProcessing}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                disabled={isProcessing}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Reset position"
                aria-label="Reset crop position"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setImageSrc(null);
                  setError(null);
                }}
                disabled={isProcessing}
                className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Choose Another
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isProcessing}
                className="flex-1 min-h-[44px] rounded-xl bg-white hover:bg-slate-200 disabled:opacity-60 text-black text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{isProcessing ? 'Saving...' : 'Use This Photo'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
