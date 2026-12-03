// ULTRA+ Centralized Motion & Animation Design System
// GPU-friendly transitions, calibrated cubic-bezier easing curves, and reusable motion variants

import { Transition, Variants } from 'motion/react';

// Duration constants (in seconds for framer-motion / CSS)
export const MOTION_DURATIONS = {
  FAST: 0.14,      // 140ms - button taps, tooltips, micro-toggles
  NORMAL: 0.22,    // 220ms - dropdowns, badges, hover lifts
  EMPHASIS: 0.35,  // 350ms - modals, sheet drawers, toasts
  CINEMATIC: 0.65, // 650ms - hero crossfades, route reveals
} as const;

// Easing curves calibrated for a luxurious, responsive feel
export const EASINGS = {
  smoothOut: [0.16, 1, 0.3, 1] as [number, number, number, number],
  smoothInOut: [0.4, 0, 0.2, 1] as [number, number, number, number],
  cinematic: [0.22, 1, 0.36, 1] as [number, number, number, number],
  snappy: [0.2, 0.8, 0.2, 1] as [number, number, number, number],
} as const;

// Standard Transition Presets
export const TRANSITIONS: Record<string, Transition> = {
  fast: {
    duration: MOTION_DURATIONS.FAST,
    ease: EASINGS.smoothOut,
  },
  normal: {
    duration: MOTION_DURATIONS.NORMAL,
    ease: EASINGS.smoothOut,
  },
  emphasis: {
    duration: MOTION_DURATIONS.EMPHASIS,
    ease: EASINGS.smoothOut,
  },
  cinematic: {
    duration: MOTION_DURATIONS.CINEMATIC,
    ease: EASINGS.cinematic,
  },
};

// Reusable Motion Variants
export const VARIANTS = {
  // Modal dialog popup
  modal: {
    hidden: { opacity: 0, scale: 0.98, y: 12 },
    visible: {
      opacity: 1,
      scale: 1,
      y: 0,
      transition: {
        duration: MOTION_DURATIONS.EMPHASIS,
        ease: EASINGS.smoothOut,
      },
    },
    exit: {
      opacity: 0,
      scale: 0.98,
      y: 8,
      transition: {
        duration: MOTION_DURATIONS.NORMAL,
        ease: EASINGS.smoothOut,
      },
    },
  } satisfies Variants,

  // Toast notification
  toast: {
    hidden: { opacity: 0, y: 16, scale: 0.96 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: MOTION_DURATIONS.NORMAL,
        ease: EASINGS.smoothOut,
      },
    },
    exit: {
      opacity: 0,
      y: 8,
      scale: 0.96,
      transition: {
        duration: MOTION_DURATIONS.FAST,
        ease: EASINGS.smoothOut,
      },
    },
  } satisfies Variants,

  // Content Row Lazy Viewport Reveal
  rowReveal: {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: MOTION_DURATIONS.EMPHASIS,
        ease: EASINGS.smoothOut,
      },
    },
  } satisfies Variants,

  // Search Overlay
  searchOverlay: {
    hidden: { opacity: 0, y: -8, scale: 0.99 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: MOTION_DURATIONS.NORMAL,
        ease: EASINGS.smoothOut,
      },
    },
    exit: {
      opacity: 0,
      y: -6,
      scale: 0.99,
      transition: {
        duration: MOTION_DURATIONS.FAST,
        ease: EASINGS.smoothOut,
      },
    },
  } satisfies Variants,

  // Page / Route transition
  pageTransition: {
    hidden: { opacity: 0, y: 6 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: MOTION_DURATIONS.NORMAL,
        ease: EASINGS.smoothOut,
      },
    },
    exit: {
      opacity: 0,
      transition: {
        duration: MOTION_DURATIONS.FAST,
      },
    },
  } satisfies Variants,
};
