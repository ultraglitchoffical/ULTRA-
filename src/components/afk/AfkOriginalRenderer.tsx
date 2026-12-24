// ULTRA+ AFK Mode — ULTRA+ Originals Visual Renderers (10 Distinct Calm & Cinematic Styles)
// Pure lightweight CSS & SVG art respecting animationIntensity and reduced-motion preferences.

import React from 'react';
import { motion } from 'motion/react';
import type { AfkAnimationIntensity } from '../../types/afk';
import { UltraPlusWordmarkSvg } from '../ui/UltraPlusLogo';

interface AfkOriginalRendererProps {
  id: string;
  intensity: AfkAnimationIntensity;
  reducedMotion: boolean;
}

export const AfkOriginalRenderer: React.FC<AfkOriginalRendererProps> = ({
  id,
  intensity,
  reducedMotion
}) => {
  const animate = !reducedMotion && intensity !== 'minimal';
  const durationScale = intensity === 'subtle' ? 1.6 : 1;

  const driftTransition = (dur: number) => ({
    duration: dur * durationScale,
    repeat: Infinity,
    repeatType: 'reverse' as const,
    ease: 'easeInOut' as const
  });

  switch (id) {
    case 'orig-velvet-cinema':
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#070607]">
          <motion.div
            className="absolute -inset-[12%]"
            animate={animate ? { x: ['-2%', '2%'], y: ['-1.5%', '1.5%'], scale: [1, 1.06] } : undefined}
            transition={driftTransition(26)}
            style={{
              background:
                'radial-gradient(ellipse 68% 58% at 28% 34%, rgba(128,86,58,0.42) 0%, transparent 65%), radial-gradient(ellipse 58% 60% at 78% 72%, rgba(92,48,42,0.34) 0%, transparent 68%)'
            }}
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_35%,rgba(0,0,0,0.68)_100%)]" />
        </div>
      );

    case 'orig-monolith-minimal':
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#060709] flex items-center justify-center">
          <motion.div
            className="w-[72vw] max-w-4xl h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
            animate={animate ? { opacity: [0.35, 0.8, 0.35], scaleX: [0.92, 1.04, 0.92] } : undefined}
            transition={{ duration: 14 * durationScale, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute inset-0 pointer-events-none"
            animate={animate ? { opacity: [0.3, 0.55, 0.3] } : undefined}
            transition={driftTransition(18)}
            style={{
              background:
                'radial-gradient(ellipse 60% 30% at 50% 50%, rgba(255,255,255,0.06) 0%, transparent 72%)'
            }}
          />
        </div>
      );

    case 'orig-silk-shadow':
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#090a0d]">
          <motion.div
            className="absolute -inset-[20%]"
            animate={animate ? { rotate: [-4, 4], scale: [1, 1.07] } : undefined}
            transition={driftTransition(30)}
            style={{
              background:
                'linear-gradient(125deg, rgba(255,255,255,0.03) 0%, rgba(180,188,204,0.14) 28%, rgba(20,22,28,0.1) 52%, rgba(255,255,255,0.09) 74%, rgba(10,11,14,0.9) 100%)'
            }}
          />
          <motion.div
            className="absolute -inset-[10%]"
            animate={animate ? { x: ['3%', '-3%'] } : undefined}
            transition={driftTransition(22)}
            style={{
              background:
                'radial-gradient(ellipse 42% 85% at 62% 40%, rgba(210,214,224,0.12) 0%, transparent 65%)'
            }}
          />
        </div>
      );

    case 'orig-ultra-signature':
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#050608] flex flex-col items-center justify-center">
          <motion.div
            className="absolute inset-0"
            animate={animate ? { opacity: [0.65, 1, 0.65], scale: [1, 1.05, 1] } : undefined}
            transition={driftTransition(20)}
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.085) 0%, rgba(40,44,54,0.18) 38%, transparent 72%)'
            }}
          />
          <motion.div
            className="relative z-10 flex flex-col items-center gap-5"
            animate={animate ? { y: [-6, 6] } : undefined}
            transition={driftTransition(16)}
          >
            <UltraPlusWordmarkSvg className="h-8 sm:h-12 md:h-14 w-auto opacity-85" fill="#FFFFFF" />
            <div className="h-px w-20 bg-white/25" />
            <p className="text-[11px] uppercase tracking-[0.42em] text-white/45">Ambient Mode</p>
          </motion.div>
        </div>
      );

    case 'orig-coastal-mist':
      return (
        <div className="relative w-full h-full overflow-hidden bg-gradient-to-b from-[#172130] via-[#263445] to-[#0a0f16]">
          <motion.div
            className="absolute inset-x-0 top-[24%] h-[36%]"
            animate={animate ? { x: ['-2%', '2%'], opacity: [0.45, 0.72, 0.45] } : undefined}
            transition={driftTransition(28)}
            style={{
              background:
                'radial-gradient(ellipse 65% 55% at 52% 65%, rgba(164,186,210,0.22) 0%, transparent 70%)'
            }}
          />
          {/* Calm coastal horizon silhouette */}
          <svg
            viewBox="0 0 1440 500"
            preserveAspectRatio="none"
            className="absolute inset-x-0 bottom-0 w-full h-[52%]"
            aria-hidden="true"
          >
            <path d="M0,260 Q280,170 580,230 T1160,190 Q1320,165 1440,210 L1440,500 L0,500 Z" fill="#131b25" opacity="0.72" />
            <path d="M0,330 Q360,295 720,320 T1440,305 L1440,500 L0,500 Z" fill="#0d131b" opacity="0.88" />
            <path d="M0,380 Q480,368 960,384 T1440,375 L1440,500 L0,500 Z" fill="#070a0f" />
          </svg>
        </div>
      );

    case 'orig-deep-field':
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#040509]">
          <motion.div
            className="absolute -inset-[10%]"
            animate={animate ? { x: ['-1.5%', '1.5%'], y: ['-1%', '1%'] } : undefined}
            transition={driftTransition(40)}
            style={{
              background:
                'radial-gradient(ellipse 52% 42% at 68% 30%, rgba(74,88,142,0.24) 0%, transparent 68%), radial-gradient(ellipse 46% 38% at 24% 72%, rgba(54,68,108,0.18) 0%, transparent 70%)'
            }}
          />
          <svg className="absolute inset-0 w-full h-full opacity-70" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            {[
              [80, 120, 1.4], [190, 260, 1.0], [310, 90, 1.6], [420, 410, 1.2], [530, 170, 1.0],
              [670, 80, 1.8], [740, 320, 1.2], [860, 180, 1.5], [990, 110, 1.0], [1110, 250, 1.4],
              [140, 520, 1.2], [290, 610, 1.5], [480, 560, 1.0], [640, 640, 1.4], [830, 520, 1.1],
              [960, 610, 1.6], [1080, 470, 1.2], [240, 380, 0.9], [590, 290, 1.0], [900, 390, 0.9],
              [360, 220, 1.1], [770, 440, 1.3], [1150, 120, 0.9], [60, 350, 1.0]
            ].map(([cx, cy, r], i) => (
              <circle key={i} cx={cx} cy={cy} r={r} fill="#e8edf8" opacity={0.35 + ((i * 19) % 55) / 100} />
            ))}
          </svg>
        </div>
      );

    case 'orig-brutalist-sun':
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#131211]">
          <motion.div
            className="absolute inset-0"
            animate={animate ? { x: ['-3%', '3%'] } : undefined}
            transition={driftTransition(34)}
            style={{
              background:
                'linear-gradient(112deg, rgba(20,19,18,1) 0%, rgba(20,19,18,1) 28%, rgba(164,148,128,0.20) 28.2%, rgba(164,148,128,0.06) 52%, rgba(18,17,16,1) 52.4%, rgba(14,13,12,1) 66%, rgba(188,172,150,0.14) 66.2%, rgba(14,13,12,1) 86%)'
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
        </div>
      );

    case 'orig-rainy-skyline':
      return (
        <div className="relative w-full h-full overflow-hidden bg-gradient-to-b from-[#0d111a] via-[#1a202c] to-[#07090d]">
          <motion.div
            className="absolute inset-0"
            animate={animate ? { opacity: [0.4, 0.72, 0.4] } : undefined}
            transition={driftTransition(24)}
            style={{
              background:
                'radial-gradient(ellipse 75% 42% at 50% 62%, rgba(100,116,142,0.26) 0%, transparent 72%)'
            }}
          />
          <svg
            viewBox="0 0 1440 360"
            preserveAspectRatio="none"
            className="absolute inset-x-0 bottom-0 w-full h-[46%]"
            aria-hidden="true"
          >
            <path
              d="M0,360 L0,210 L65,210 L65,160 L120,160 L120,230 L195,230 L195,120 L255,120 L255,200 L330,200 L330,150 L400,150 L400,240 L470,240 L470,95 L535,95 L535,190 L615,190 L615,140 L690,140 L690,225 L765,225 L765,80 L835,80 L835,175 L915,175 L915,130 L995,130 L995,215 L1075,215 L1075,110 L1145,110 L1145,195 L1225,195 L1225,145 L1305,145 L1305,220 L1380,220 L1380,170 L1440,170 L1440,360 Z"
              fill="#0a0d13"
            />
            {[
              [215, 145], [235, 145], [215, 175], [492, 120], [512, 155], [788, 108],
              [810, 140], [788, 180], [1095, 136], [1118, 165], [1250, 170], [350, 180]
            ].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width="6" height="8" rx="1" fill="#e2d5b5" opacity={0.28 + (i % 3) * 0.14} />
            ))}
          </svg>
        </div>
      );

    case 'orig-autumn-ember':
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#0a0705]">
          <motion.div
            className="absolute -inset-[10%]"
            animate={animate ? { scale: [1, 1.07], x: ['-2%', '2%'] } : undefined}
            transition={driftTransition(24)}
            style={{
              background:
                'radial-gradient(ellipse 60% 56% at 38% 62%, rgba(168,94,42,0.34) 0%, transparent 66%), radial-gradient(ellipse 52% 48% at 72% 32%, rgba(114,56,28,0.28) 0%, transparent 70%)'
            }}
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_38%,rgba(0,0,0,0.65)_100%)]" />
        </div>
      );

    case 'orig-ink-wash':
    default:
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#0d0d0c]">
          <motion.div
            className="absolute -inset-[12%]"
            animate={animate ? { scale: [1, 1.08], y: ['-2%', '2%'] } : undefined}
            transition={driftTransition(32)}
            style={{
              background:
                'radial-gradient(ellipse 46% 52% at 52% 44%, rgba(188,186,180,0.16) 0%, transparent 68%), radial-gradient(ellipse 38% 44% at 32% 64%, rgba(120,118,112,0.16) 0%, transparent 72%)'
            }}
          />
          <motion.div
            className="absolute -inset-[8%]"
            animate={animate ? { x: ['2%', '-2%'] } : undefined}
            transition={driftTransition(26)}
            style={{
              background:
                'radial-gradient(ellipse 32% 60% at 74% 58%, rgba(210,206,198,0.10) 0%, transparent 70%)'
            }}
          />
        </div>
      );
  }
};
