// ULTRA+ AFK Mode — Clock & Time Renderers (8 Distinct Styles + Universal Overlay)
// Updates once per minute when seconds are hidden; once per second only when showSeconds is enabled.

import React, { useEffect, useState } from 'react';
import type {
  AfkClockOverlaySettings,
  AfkClockPosition,
  AfkClockStyle,
  AfkDateFormat
} from '../../types/afk';
import { getClockFontFamily } from '../../services/afk/afkCatalog';
import { UltraPlusWordmarkSvg } from '../ui/UltraPlusLogo';

interface AfkClockDisplayProps {
  settings: AfkClockOverlaySettings;
  mode: 'overlay' | 'fullscreen';
  overrideStyle?: AfkClockStyle;
}

function useLocalClock(showSeconds: boolean): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    if (showSeconds) {
      intervalId = setInterval(() => {
        setNow(new Date());
      }, 1000);
    } else {
      const scheduleNextMinute = () => {
        const current = new Date();
        setNow(current);
        const msUntilNextMinute =
          (60 - current.getSeconds()) * 1000 - current.getMilliseconds() + 40;
        timeoutId = setTimeout(scheduleNextMinute, Math.max(500, msUntilNextMinute));
      };
      const init = new Date();
      const msFirst = (60 - init.getSeconds()) * 1000 - init.getMilliseconds() + 40;
      timeoutId = setTimeout(scheduleNextMinute, Math.max(500, msFirst));
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
    };
  }, [showSeconds]);

  return now;
}

function formatDateLine(date: Date, format: AfkDateFormat): string {
  switch (format) {
    case 'long':
      return date.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      });
    case 'numeric':
      return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
    case 'weekday-only':
      return date.toLocaleDateString(undefined, { weekday: 'long' });
    case 'short':
    default:
      return date.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
  }
}

const POSITION_CLASSES: Record<AfkClockPosition, string> = {
  'top-left': 'top-6 left-6 sm:top-10 sm:left-12',
  'top-center': 'top-6 left-1/2 -translate-x-1/2 sm:top-10',
  'top-right': 'top-6 right-6 sm:top-10 sm:right-12',
  center: 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
  'bottom-left': 'bottom-6 left-6 sm:bottom-10 sm:left-12',
  'bottom-center': 'bottom-6 left-1/2 -translate-x-1/2 sm:bottom-10',
  'bottom-right': 'bottom-6 right-6 sm:bottom-10 sm:right-12'
};

const OVERLAY_SIZE_CLASSES = {
  sm: 'text-xl sm:text-2xl',
  md: 'text-3xl sm:text-4xl',
  lg: 'text-4xl sm:text-6xl',
  xl: 'text-5xl sm:text-7xl'
};

const FULLSCREEN_SIZE_CLASSES = {
  sm: 'text-5xl sm:text-7xl',
  md: 'text-6xl sm:text-8xl md:text-9xl',
  lg: 'text-7xl sm:text-[9rem] md:text-[11rem]',
  xl: 'text-8xl sm:text-[10.5rem] md:text-[13rem]'
};

const FlipDigit: React.FC<{ value: string; color: string; fontFamily: string; large: boolean }> = ({
  value,
  color,
  fontFamily,
  large
}) => (
  <div
    className={`relative rounded-xl sm:rounded-2xl bg-[#15171c] border border-white/10 shadow-[0_18px_40px_rgba(0,0,0,0.65)] flex items-center justify-center overflow-hidden ${
      large
        ? 'px-4 py-5 sm:px-8 sm:py-8 min-w-[74px] sm:min-w-[128px] md:min-w-[164px]'
        : 'px-2.5 py-2 sm:px-3.5 sm:py-2.5 min-w-[44px] sm:min-w-[58px]'
    }`}
  >
    <span
      className={`tabular-nums font-bold tracking-tight leading-none ${
        large ? 'text-5xl sm:text-8xl md:text-[7.5rem]' : 'text-2xl sm:text-3xl'
      }`}
      style={{ color, fontFamily }}
    >
      {value}
    </span>
    <div
      className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/75 shadow-[0_1px_0_rgba(255,255,255,0.08)]"
      aria-hidden="true"
    />
  </div>
);

const AnalogClockFace: React.FC<{
  now: Date;
  color: string;
  showSeconds: boolean;
  large: boolean;
}> = ({ now, color, showSeconds, large }) => {
  const sec = now.getSeconds();
  const min = now.getMinutes();
  const hr = now.getHours() % 12;

  const hourAngle = hr * 30 + min * 0.5;
  const minuteAngle = min * 6 + (showSeconds ? sec * 0.1 : 0);
  const secondAngle = sec * 6;
  const sizeClass = large ? 'w-56 h-56 sm:w-80 sm:h-80 md:w-96 md:h-96' : 'w-20 h-20 sm:w-28 sm:h-28';

  return (
    <div
      className={`relative rounded-full border border-white/20 bg-white/[0.03] shadow-[0_20px_60px_rgba(0,0,0,0.65)] ${sizeClass}`}
      aria-label={`Analog clock showing ${hr || 12}:${String(min).padStart(2, '0')}`}
    >
      {Array.from({ length: 12 }).map((_, i) => (
        <div
          key={i}
          className="absolute inset-0 flex justify-center pt-2 sm:pt-3"
          style={{ transform: `rotate(${i * 30}deg)` }}
        >
          <span
            className={`${i % 3 === 0 ? 'w-0.5 h-3 sm:h-4 opacity-90' : 'w-px h-1.5 sm:h-2.5 opacity-45'} rounded-full`}
            style={{ backgroundColor: color }}
          />
        </div>
      ))}

      {/* Hour hand */}
      <div
        className="absolute inset-0 flex justify-center items-center"
        style={{ transform: `rotate(${hourAngle}deg)` }}
      >
        <div
          className="w-1 sm:w-1.5 rounded-full origin-bottom -translate-y-1/2"
          style={{ height: '27%', backgroundColor: color }}
        />
      </div>

      {/* Minute hand */}
      <div
        className="absolute inset-0 flex justify-center items-center"
        style={{ transform: `rotate(${minuteAngle}deg)` }}
      >
        <div
          className="w-0.5 sm:w-1 rounded-full origin-bottom -translate-y-1/2 opacity-90"
          style={{ height: '38%', backgroundColor: color }}
        />
      </div>

      {/* Second hand */}
      {showSeconds && (
        <div
          className="absolute inset-0 flex justify-center items-center"
          style={{ transform: `rotate(${secondAngle}deg)` }}
        >
          <div
            className="w-px rounded-full origin-bottom -translate-y-1/2 opacity-70"
            style={{ height: '42%', backgroundColor: '#f87171' }}
          />
        </div>
      )}

      {/* Center cap */}
      <div
        className="absolute top-1/2 left-1/2 w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ backgroundColor: color }}
      />
    </div>
  );
};

export const AfkClockDisplay: React.FC<AfkClockDisplayProps> = ({
  settings,
  mode,
  overrideStyle
}) => {
  const now = useLocalClock(settings.showSeconds);
  const style = overrideStyle || settings.style;
  const fontFamily = getClockFontFamily(settings.font);

  const rawHours = now.getHours();
  const displayHours = settings.format24h
    ? String(rawHours).padStart(2, '0')
    : String(rawHours % 12 || 12).padStart(2, '0');
  const displayMinutes = String(now.getMinutes()).padStart(2, '0');
  const displaySeconds = String(now.getSeconds()).padStart(2, '0');
  const ampm = settings.format24h ? '' : rawHours >= 12 ? 'PM' : 'AM';
  const dateText = settings.showDate ? formatDateLine(now, settings.dateFormat) : '';

  const alignClass =
    settings.alignment === 'left'
      ? 'items-start text-left'
      : settings.alignment === 'right'
      ? 'items-end text-right'
      : 'items-center text-center';

  const isFullscreen = mode === 'fullscreen';
  const sizeClass = isFullscreen
    ? FULLSCREEN_SIZE_CLASSES[settings.size]
    : OVERLAY_SIZE_CLASSES[settings.size];

  const baseTextStyle: React.CSSProperties = {
    color: settings.color,
    fontFamily,
    fontWeight: Number(settings.fontWeight),
    opacity: settings.opacity,
    textShadow: '0 4px 28px rgba(0, 0, 0, 0.72)'
  };

  const renderClockBody = () => {
    if (style === 'classic-clock') {
      return (
        <div className={`flex flex-col ${alignClass} gap-5`} style={{ opacity: settings.opacity }}>
          <AnalogClockFace
            now={now}
            color={settings.color}
            showSeconds={settings.showSeconds}
            large={isFullscreen}
          />
          {dateText && (
            <p
              className={`${isFullscreen ? 'text-sm sm:text-base' : 'text-xs'} uppercase tracking-[0.22em] opacity-75`}
              style={{ color: settings.color, fontFamily }}
            >
              {dateText}
            </p>
          )}
        </div>
      );
    }

    if (style === 'flip-clock') {
      return (
        <div className={`flex flex-col ${alignClass} gap-4`} style={{ opacity: settings.opacity }}>
          <div className="flex items-center gap-2 sm:gap-3.5">
            <FlipDigit value={displayHours} color={settings.color} fontFamily={fontFamily} large={isFullscreen} />
            <span
              className={`${isFullscreen ? 'text-4xl sm:text-7xl' : 'text-xl sm:text-2xl'} font-bold opacity-55`}
              style={{ color: settings.color }}
            >
              :
            </span>
            <FlipDigit value={displayMinutes} color={settings.color} fontFamily={fontFamily} large={isFullscreen} />
            {settings.showSeconds && (
              <>
                <span
                  className={`${isFullscreen ? 'text-4xl sm:text-7xl' : 'text-xl sm:text-2xl'} font-bold opacity-45`}
                  style={{ color: settings.color }}
                >
                  :
                </span>
                <FlipDigit value={displaySeconds} color={settings.color} fontFamily={fontFamily} large={isFullscreen} />
              </>
            )}
            {ampm && (
              <span
                className={`${isFullscreen ? 'text-base sm:text-xl' : 'text-xs'} font-semibold tracking-widest uppercase opacity-65 self-end pb-2 sm:pb-4 ml-1`}
                style={{ color: settings.color, fontFamily }}
              >
                {ampm}
              </span>
            )}
          </div>
          {dateText && (
            <p
              className={`${isFullscreen ? 'text-sm sm:text-base' : 'text-xs'} uppercase tracking-[0.2em] opacity-70`}
              style={{ color: settings.color, fontFamily }}
            >
              {dateText}
            </p>
          )}
        </div>
      );
    }

    if (style === 'ultra-signature') {
      return (
        <div className={`flex flex-col ${alignClass} gap-4 sm:gap-5`} style={{ opacity: settings.opacity }}>
          <UltraPlusWordmarkSvg
            className={`${isFullscreen ? 'h-5 sm:h-7' : 'h-3.5'} w-auto opacity-85`}
            fill={settings.color}
          />
          <div className="h-px w-16 sm:w-24 bg-white/25" />
          <div className="flex items-baseline gap-2 sm:gap-3 leading-none tabular-nums" style={baseTextStyle}>
            <span className={`${sizeClass} tracking-[-0.03em]`}>
              {displayHours}:{displayMinutes}
            </span>
            {settings.showSeconds && (
              <span className={`${isFullscreen ? 'text-2xl sm:text-4xl' : 'text-sm sm:text-base'} opacity-65`}>
                {displaySeconds}
              </span>
            )}
            {ampm && (
              <span className={`${isFullscreen ? 'text-lg sm:text-2xl' : 'text-xs'} tracking-widest opacity-60 uppercase`}>
                {ampm}
              </span>
            )}
          </div>
          {dateText && (
            <p
              className={`${isFullscreen ? 'text-xs sm:text-sm' : 'text-[11px]'} uppercase tracking-[0.26em] opacity-70`}
              style={{ color: settings.color }}
            >
              {dateText}
            </p>
          )}
        </div>
      );
    }

    if (style === 'elegant-typography') {
      return (
        <div className={`flex flex-col ${alignClass} gap-3`} style={baseTextStyle}>
          <div
            className="flex items-baseline gap-2 sm:gap-3 leading-none tabular-nums"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            <span className={`${sizeClass} font-normal italic tracking-tight`}>
              {displayHours}:{displayMinutes}
            </span>
            {settings.showSeconds && (
              <span className={`${isFullscreen ? 'text-2xl sm:text-4xl' : 'text-sm'} opacity-60`}>
                {displaySeconds}
              </span>
            )}
            {ampm && (
              <span className={`${isFullscreen ? 'text-base sm:text-xl' : 'text-[11px]'} not-italic uppercase tracking-[0.22em] opacity-65`}>
                {ampm}
              </span>
            )}
          </div>
          {dateText && (
            <p
              className={`${isFullscreen ? 'text-sm sm:text-base' : 'text-xs'} italic opacity-75 tracking-wide`}
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              {dateText}
            </p>
          )}
        </div>
      );
    }

    if (style === 'modern-minimal') {
      return (
        <div className={`flex items-center gap-4 sm:gap-6`} style={{ opacity: settings.opacity }}>
          <div className="tabular-nums leading-none" style={baseTextStyle}>
            <span className={`${sizeClass} tracking-tight`}>
              {displayHours}:{displayMinutes}
            </span>
            {settings.showSeconds && (
              <span className={`${isFullscreen ? 'text-xl sm:text-3xl' : 'text-xs'} opacity-60 ml-1.5`}>
                {displaySeconds}
              </span>
            )}
          </div>
          {(dateText || ampm) && (
            <>
              <div className={`${isFullscreen ? 'h-12 sm:h-20' : 'h-7'} w-px bg-white/30`} />
              <div className="flex flex-col text-left leading-snug" style={{ color: settings.color, fontFamily }}>
                {ampm && (
                  <span className={`${isFullscreen ? 'text-sm sm:text-lg' : 'text-[10px]'} font-semibold tracking-[0.2em] opacity-75 uppercase`}>
                    {ampm}
                  </span>
                )}
                {dateText && (
                  <span className={`${isFullscreen ? 'text-sm sm:text-base' : 'text-[11px]'} opacity-75`}>
                    {dateText}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      );
    }

    if (style === 'cinematic-clock') {
      return (
        <div className={`flex flex-col ${alignClass} gap-3`} style={baseTextStyle}>
          <div className="flex items-baseline gap-2.5 sm:gap-4 leading-none tabular-nums">
            <span className={`${sizeClass} tracking-[0.14em]`}>
              {displayHours} {displayMinutes}
            </span>
            {settings.showSeconds && (
              <span className={`${isFullscreen ? 'text-2xl sm:text-4xl' : 'text-sm'} tracking-[0.18em] opacity-60`}>
                {displaySeconds}
              </span>
            )}
            {ampm && (
              <span className={`${isFullscreen ? 'text-base sm:text-2xl' : 'text-xs'} tracking-[0.25em] opacity-65 uppercase`}>
                {ampm}
              </span>
            )}
          </div>
          {dateText && (
            <p className={`${isFullscreen ? 'text-xs sm:text-sm' : 'text-[11px]'} uppercase tracking-[0.34em] opacity-70`}>
              {dateText}
            </p>
          )}
        </div>
      );
    }

    // Minimal Digital & Large Digital
    return (
      <div className={`flex flex-col ${alignClass} gap-1.5 sm:gap-2`} style={baseTextStyle}>
        <div className="flex items-baseline gap-1.5 sm:gap-2.5 leading-none tabular-nums">
          <span
            className={`${
              style === 'large-digital' && isFullscreen
                ? 'text-7xl sm:text-[10rem] md:text-[12.5rem] font-extrabold'
                : sizeClass
            } tracking-tight`}
          >
            {displayHours}:{displayMinutes}
          </span>
          {settings.showSeconds && (
            <span className={`${isFullscreen ? 'text-2xl sm:text-4xl' : 'text-xs sm:text-sm'} opacity-65`}>
              :{displaySeconds}
            </span>
          )}
          {ampm && (
            <span className={`${isFullscreen ? 'text-lg sm:text-3xl' : 'text-[11px] sm:text-xs'} uppercase tracking-[0.16em] opacity-65`}>
              {ampm}
            </span>
          )}
        </div>
        {dateText && (
          <p className={`${isFullscreen ? 'text-sm sm:text-lg' : 'text-xs'} tracking-wide opacity-75`}>
            {dateText}
          </p>
        )}
      </div>
    );
  };

  if (mode === 'fullscreen') {
    const bgStyle =
      style === 'cinematic-clock'
        ? 'radial-gradient(ellipse 90% 55% at 50% 95%, rgba(65,70,84,0.34) 0%, rgba(7,8,11,1) 68%)'
        : style === 'ultra-signature'
        ? 'radial-gradient(circle at 50% 42%, rgba(44,48,58,0.42) 0%, rgba(6,7,9,1) 65%)'
        : style === 'elegant-typography'
        ? 'linear-gradient(160deg, #131210 0%, #070707 100%)'
        : '#060709';

    return (
      <div
        className="w-full h-full flex items-center justify-center p-8 sm:p-14"
        style={{ background: bgStyle }}
      >
        {renderClockBody()}
      </div>
    );
  }

  return (
    <div
      className={`pointer-events-none fixed z-30 ${POSITION_CLASSES[settings.position]} ${
        settings.backdropScrim ? 'px-4 py-2.5 rounded-2xl bg-black/35 backdrop-blur-md border border-white/[0.06]' : ''
      }`}
    >
      {renderClockBody()}
    </div>
  );
};
