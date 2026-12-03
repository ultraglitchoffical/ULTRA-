// ULTRA+ Custom Platform Installation Illustrations
// Crisp, theme-aware vector diagrams illustrating exact browser & OS install controls

import React from 'react';
import { PlatformSelectorKey } from '../../hooks/usePWAInstall';

interface InstallIllustrationProps {
  platform: PlatformSelectorKey;
  isLight: boolean;
  macBrowser?: 'safari' | 'chromium' | 'firefox';
}

export const InstallIllustration: React.FC<InstallIllustrationProps> = ({
  platform,
  isLight,
  macBrowser = 'chromium',
}) => {
  const frameBg = isLight ? '#FFFFFF' : '#090B10';
  const chromeBg = isLight ? '#F3F4F6' : '#12151E';
  const surfaceBg = isLight ? '#F8FAFC' : '#0E1118';
  const borderColor = isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
  const mutedStroke = isLight ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.28)';
  const subtleFill = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)';
  const textPrimary = isLight ? '#0A0A0A' : '#FFFFFF';
  const accent = isLight ? '#2563EB' : '#6366F1';
  const accentSoft = isLight ? 'rgba(37,99,235,0.12)' : 'rgba(99,102,241,0.2)';

  if (platform === 'ios') {
    return (
      <svg
        viewBox="0 0 420 300"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto max-w-[420px] mx-auto select-none"
        role="img"
        aria-label="iPhone and iPad Safari Add to Home Screen visual guide"
      >
        {/* iPhone Device Outline */}
        <rect x="34" y="14" width="166" height="272" rx="28" fill={frameBg} stroke={borderColor} strokeWidth="1.5" />
        {/* Dynamic Island */}
        <rect x="92" y="24" width="50" height="10" rx="5" fill={subtleFill} />
        {/* App Screen */}
        <rect x="44" y="42" width="146" height="198" rx="14" fill={surfaceBg} stroke={borderColor} strokeWidth="1" />
        {/* ULTRA+ U+ Tile */}
        <rect x="95" y="76" width="44" height="44" rx="11" fill="#060709" stroke={borderColor} strokeWidth="1" />
        <text x="117" y="103" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800" fontFamily="Orbitron, sans-serif">
          U+
        </text>
        <rect x="76" y="132" width="82" height="7" rx="3.5" fill={mutedStroke} />
        <rect x="88" y="145" width="58" height="5" rx="2.5" fill={subtleFill} />

        {/* Safari Bottom Bar with Highlighted Share Icon */}
        <rect x="44" y="246" width="146" height="28" rx="10" fill={chromeBg} />
        {/* Back / Forward arrows */}
        <path d="M62 260L67 255M62 260L67 265" stroke={mutedStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M84 260L79 255M84 260L79 265" stroke={mutedStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        {/* Highlighted Safari Share Button */}
        <rect x="103" y="248" width="28" height="24" rx="7" fill={accentSoft} stroke={accent} strokeWidth="1.3" />
        <path d="M117 264V254M117 254L113.5 257.5M117 254L120.5 257.5" stroke={accent} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M112 259V265.5C112 266.05 112.45 266.5 113 266.5H121C121.55 266.5 122 266.05 122 265.5V259" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        {/* Tabs Icon */}
        <rect x="162" y="254" width="11" height="11" rx="2" stroke={mutedStroke} strokeWidth="1.4" />

        {/* Connecting Guide Arrow */}
        <path d="M206 160H228M228 160L222 154M228 160L222 166" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

        {/* iOS Share Sheet Callout Card */}
        <rect x="236" y="48" width="154" height="204" rx="20" fill={frameBg} stroke={borderColor} strokeWidth="1.5" />
        {/* App Preview Header inside Share Sheet */}
        <rect x="250" y="64" width="26" height="26" rx="7" fill="#060709" />
        <text x="263" y="81" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="800" fontFamily="Orbitron, sans-serif">U+</text>
        <text x="284" y="75" fill={textPrimary} fontSize="11" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">ULTRA+</text>
        <text x="284" y="88" fill={mutedStroke} fontSize="8.5" fontFamily="Plus Jakarta Sans, sans-serif">Standalone Web App</text>
        <line x1="250" y1="102" x2="376" y2="102" stroke={borderColor} />

        {/* Inactive Row */}
        <rect x="250" y="114" width="126" height="30" rx="9" fill={subtleFill} />
        <rect x="262" y="126" width="66" height="6" rx="3" fill={mutedStroke} />

        {/* Highlighted Add to Home Screen Action Row */}
        <rect x="248" y="154" width="130" height="40" rx="11" fill={accentSoft} stroke={accent} strokeWidth="1.4" />
        <rect x="258" y="164" width="20" height="20" rx="5" stroke={accent} strokeWidth="1.6" />
        <path d="M268 169V179M263 174H273" stroke={accent} strokeWidth="1.7" strokeLinecap="round" />
        <text x="286" y="177" fill={textPrimary} fontSize="10" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
          Add to Home Screen
        </text>

        {/* Confirm Row */}
        <rect x="250" y="206" width="126" height="30" rx="9" fill={subtleFill} />
        <text x="313" y="225" textAnchor="middle" fill={accent} fontSize="10.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
          Tap Add to Finish
        </text>
      </svg>
    );
  }

  if (platform === 'android') {
    return (
      <svg
        viewBox="0 0 420 300"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto max-w-[420px] mx-auto select-none"
        role="img"
        aria-label="Android Chrome PWA Install App sheet illustration"
      >
        {/* Android Phone Frame */}
        <rect x="116" y="12" width="188" height="276" rx="28" fill={frameBg} stroke={borderColor} strokeWidth="1.5" />
        {/* Camera Hole */}
        <circle cx="210" cy="26" r="4" fill={mutedStroke} />
        {/* Address Bar */}
        <rect x="130" y="42" width="160" height="24" rx="12" fill={chromeBg} />
        <rect x="142" y="51" width="76" height="6" rx="3" fill={mutedStroke} />
        <circle cx="274" cy="54" r="1.5" fill={mutedStroke} />
        <circle cx="274" cy="49" r="1.5" fill={mutedStroke} />
        <circle cx="274" cy="59" r="1.5" fill={mutedStroke} />

        {/* Screen Content */}
        <rect x="130" y="76" width="160" height="90" rx="12" fill={surfaceBg} stroke={borderColor} />
        <rect x="144" y="92" width="74" height="8" rx="4" fill={mutedStroke} />
        <rect x="144" y="108" width="110" height="5" rx="2.5" fill={subtleFill} />
        <rect x="144" y="120" width="90" height="5" rx="2.5" fill={subtleFill} />

        {/* Native Android Install Bottom Sheet */}
        <rect x="128" y="170" width="164" height="106" rx="18" fill={chromeBg} stroke={accent} strokeWidth="1.3" />
        <rect x="194" y="178" width="32" height="3.5" rx="1.75" fill={mutedStroke} />
        <rect x="142" y="192" width="34" height="34" rx="9" fill="#060709" stroke={borderColor} />
        <text x="159" y="213" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="Orbitron, sans-serif">
          U+
        </text>
        <text x="186" y="206" fill={textPrimary} fontSize="11.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
          Install ULTRA+
        </text>
        <text x="186" y="220" fill={mutedStroke} fontSize="8.5" fontFamily="Plus Jakarta Sans, sans-serif">
          Opens in standalone window
        </text>

        {/* Native Install Pill inside Sheet */}
        <rect x="206" y="240" width="72" height="24" rx="12" fill={accent} />
        <text x="242" y="255" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
          Install
        </text>
        <text x="164" y="255" textAnchor="middle" fill={mutedStroke} fontSize="9.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
          Cancel
        </text>
      </svg>
    );
  }

  if (platform === 'macos') {
    const isSafari = macBrowser === 'safari';
    return (
      <svg
        viewBox="0 0 420 300"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto max-w-[420px] mx-auto select-none"
        role="img"
        aria-label={isSafari ? 'macOS Safari Add to Dock illustration' : 'macOS Chrome and Edge Install App illustration'}
      >
        {/* macOS Top Menu Bar */}
        <rect x="20" y="16" width="380" height="22" rx="6" fill={chromeBg} stroke={borderColor} />
        <text x="36" y="30" fill={textPrimary} fontSize="9.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
          Safari
        </text>
        <text x="76" y="30" fill={isSafari ? accent : textPrimary} fontSize="9.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
          File
        </text>
        <text x="106" y="30" fill={mutedStroke} fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
          Edit
        </text>
        <text x="134" y="30" fill={mutedStroke} fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
          View
        </text>

        {/* Browser Window */}
        <rect x="20" y="46" width="380" height="196" rx="14" fill={frameBg} stroke={borderColor} strokeWidth="1.5" />
        {/* Window Toolbar */}
        <rect x="20" y="46" width="380" height="32" rx="14" fill={chromeBg} />
        <circle cx="38" cy="62" r="4" fill={mutedStroke} />
        <circle cx="52" cy="62" r="4" fill={mutedStroke} />
        <circle cx="66" cy="62" r="4" fill={mutedStroke} />

        {/* Address Bar */}
        <rect x="116" y="53" width="212" height="18" rx="9" fill={frameBg} stroke={borderColor} />
        <rect x="130" y="60" width="90" height="4.5" rx="2.25" fill={mutedStroke} />
        {!isSafari && (
          <>
            {/* Chromium/Edge Install Badge in Address Bar */}
            <rect x="304" y="55" width="18" height="14" rx="4" fill={accentSoft} stroke={accent} strokeWidth="1.2" />
            <path d="M313 58V65M313 65L310 62M313 65L316 62" stroke={accent} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {/* Safari File Menu Dropdown when Safari selected */}
        {isSafari ? (
          <g>
            <rect x="66" y="40" width="146" height="86" rx="10" fill={frameBg} stroke={accent} strokeWidth="1.2" />
            <rect x="76" y="52" width="84" height="5" rx="2.5" fill={subtleFill} />
            <rect x="76" y="66" width="96" height="5" rx="2.5" fill={subtleFill} />
            <rect x="72" y="80" width="134" height="24" rx="6" fill={accentSoft} stroke={accent} strokeWidth="1" />
            <text x="82" y="96" fill={textPrimary} fontSize="10" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
              Add to Dock...
            </text>
            <rect x="240" y="106" width="52" height="52" rx="14" fill="#060709" stroke={borderColor} />
            <text x="266" y="137" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="800" fontFamily="Orbitron, sans-serif">
              U+
            </text>
            <text x="266" y="176" textAnchor="middle" fill={mutedStroke} fontSize="10" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
              Opens in macOS Dock
            </text>
          </g>
        ) : (
          <g>
            {/* Standalone Preview Inside Window */}
            <rect x="184" y="104" width="52" height="52" rx="14" fill="#060709" stroke={borderColor} />
            <text x="210" y="135" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="800" fontFamily="Orbitron, sans-serif">
              U+
            </text>
            <text x="210" y="174" textAnchor="middle" fill={textPrimary} fontSize="11.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
              Install ULTRA+ via Address Bar
            </text>
            <text x="210" y="191" textAnchor="middle" fill={mutedStroke} fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
              Adds ULTRA+ to Applications &amp; Dock
            </text>
          </g>
        )}

        {/* macOS Dock Strip */}
        <rect x="110" y="252" width="200" height="34" rx="12" fill={chromeBg} stroke={borderColor} />
        <rect x="128" y="259" width="20" height="20" rx="5" fill={subtleFill} />
        <rect x="158" y="259" width="20" height="20" rx="5" fill={subtleFill} />
        <rect x="196" y="257" width="26" height="24" rx="6" fill="#060709" stroke={accent} strokeWidth="1.4" />
        <text x="209" y="273" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="800" fontFamily="Orbitron, sans-serif">
          U+
        </text>
        <rect x="234" y="259" width="20" height="20" rx="5" fill={subtleFill} />
        <rect x="264" y="259" width="20" height="20" rx="5" fill={subtleFill} />
      </svg>
    );
  }

  // Default: Windows Chrome / Edge Installation Diagram
  return (
    <svg
      viewBox="0 0 420 300"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto max-w-[420px] mx-auto select-none"
      role="img"
      aria-label="Windows Chrome and Microsoft Edge ULTRA+ installation illustration"
    >
      {/* Desktop Window Shell */}
      <rect x="20" y="18" width="380" height="226" rx="14" fill={frameBg} stroke={borderColor} strokeWidth="1.5" />
      {/* Browser Tab & Omnibox Strip */}
      <rect x="20" y="18" width="380" height="44" rx="14" fill={chromeBg} />
      <rect x="34" y="28" width="96" height="22" rx="7" fill={frameBg} stroke={borderColor} />
      <text x="82" y="42.5" textAnchor="middle" fill={textPrimary} fontSize="9.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
        ULTRA+
      </text>

      {/* Omnibox Bar */}
      <rect x="34" y="68" width="352" height="28" rx="9" fill={surfaceBg} stroke={borderColor} />
      <rect x="48" y="79" width="120" height="5" rx="2.5" fill={mutedStroke} />

      {/* Highlighted Install Control on Right of Address Bar */}
      <rect x="314" y="72" width="64" height="20" rx="6" fill={accentSoft} stroke={accent} strokeWidth="1.3" />
      <path d="M326 78V85M326 85L323 82M326 85L329 82" stroke={accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <text x="353" y="85" textAnchor="middle" fill={textPrimary} fontSize="8.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
        Install
      </text>

      {/* Install Confirmation Dialog Popover */}
      <rect x="218" y="104" width="168" height="96" rx="12" fill={frameBg} stroke={accent} strokeWidth="1.3" />
      <rect x="232" y="118" width="28" height="28" rx="7" fill="#060709" stroke={borderColor} />
      <text x="246" y="136" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800" fontFamily="Orbitron, sans-serif">
        U+
      </text>
      <text x="268" y="130" fill={textPrimary} fontSize="10.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
        Install app?
      </text>
      <text x="268" y="143" fill={mutedStroke} fontSize="8.5" fontFamily="Plus Jakarta Sans, sans-serif">
        ULTRA+ standalone
      </text>
      <rect x="308" y="164" width="64" height="24" rx="7" fill={accent} />
      <text x="340" y="179.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
        Install
      </text>

      {/* Standalone Hero Backdrop Preview Left */}
      <rect x="40" y="112" width="156" height="106" rx="12" fill={surfaceBg} stroke={borderColor} />
      <rect x="56" y="128" width="76" height="8" rx="4" fill={mutedStroke} />
      <rect x="56" y="144" width="118" height="5" rx="2.5" fill={subtleFill} />
      <rect x="56" y="156" width="96" height="5" rx="2.5" fill={subtleFill} />
      <rect x="56" y="176" width="64" height="22" rx="6" fill={subtleFill} />

      {/* Windows Taskbar Strip */}
      <rect x="20" y="254" width="380" height="32" rx="10" fill={chromeBg} stroke={borderColor} />
      <rect x="160" y="261" width="18" height="18" rx="4" fill={subtleFill} />
      <rect x="188" y="261" width="18" height="18" rx="4" fill={subtleFill} />
      <rect x="216" y="259" width="22" height="22" rx="5" fill="#060709" stroke={accent} strokeWidth="1.3" />
      <text x="227" y="273.5" textAnchor="middle" fill="#FFFFFF" fontSize="7.5" fontWeight="800" fontFamily="Orbitron, sans-serif">
        U+
      </text>
      <rect x="248" y="261" width="18" height="18" rx="4" fill={subtleFill} />
    </svg>
  );
};
