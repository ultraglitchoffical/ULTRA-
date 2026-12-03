#!/bin/bash
set -e

mkdir -p public

# 1. Standard icon SVG (512x512)
cat << 'EOF' > /tmp/pwa-standard.svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="104" fill="#060709" />
  <radialGradient id="ultraGlow" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.25"/>
    <stop offset="60%" stop-color="#6366f1" stop-opacity="0.1"/>
    <stop offset="100%" stop-color="#060709" stop-opacity="0"/>
  </radialGradient>
  <rect width="512" height="512" rx="104" fill="url(#ultraGlow)" />
  <g transform="translate(110, 160) scale(2.0)">
    <!-- U -->
    <path
      d="M 0 0 L 14 0 L 14 68 A 12 12 0 0 0 26 80 L 52 80 A 12 12 0 0 0 64 68 L 64 0 L 78 0 L 78 68 A 26 26 0 0 1 52 94 L 26 94 A 26 26 0 0 1 0 68 Z"
      fill="#FFFFFF"
    />
    <!-- + -->
    <path
      d="M 98 40 L 110 40 L 110 28 L 122 28 L 122 40 L 134 40 L 134 52 L 122 52 L 122 64 L 110 64 L 110 52 L 98 52 Z"
      fill="#6366f1"
    />
  </g>
</svg>
EOF

# 2. Maskable icon SVG (512x512, full-bleed background, safe-zone padded content within central 80%)
cat << 'EOF' > /tmp/pwa-maskable.svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#060709" />
  <radialGradient id="maskableGlow" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.3"/>
    <stop offset="70%" stop-color="#6366f1" stop-opacity="0.08"/>
    <stop offset="100%" stop-color="#060709" stop-opacity="0"/>
  </radialGradient>
  <rect width="512" height="512" fill="url(#maskableGlow)" />
  <!-- Scaled slightly smaller to sit comfortably within Android mask safe zone (radius 204px) -->
  <g transform="translate(136, 180) scale(1.65)">
    <!-- U -->
    <path
      d="M 0 0 L 14 0 L 14 68 A 12 12 0 0 0 26 80 L 52 80 A 12 12 0 0 0 64 68 L 64 0 L 78 0 L 78 68 A 26 26 0 0 1 52 94 L 26 94 A 26 26 0 0 1 0 68 Z"
      fill="#FFFFFF"
    />
    <!-- + -->
    <path
      d="M 98 40 L 110 40 L 110 28 L 122 28 L 122 40 L 134 40 L 134 52 L 122 52 L 122 64 L 110 64 L 110 52 L 98 52 Z"
      fill="#6366f1"
    />
  </g>
</svg>
EOF

echo "Rendering standard and maskable icons via ImageMagick..."
convert -background none -resize 192x192 /tmp/pwa-standard.svg public/pwa-192x192.png
convert -background none -resize 512x512 /tmp/pwa-standard.svg public/pwa-512x512.png
convert -background none -resize 512x512 /tmp/pwa-maskable.svg public/pwa-maskable-512x512.png
convert -background none -resize 180x180 /tmp/pwa-standard.svg public/apple-touch-icon.png
cp /tmp/pwa-standard.svg public/icon.svg

echo "PWA icons successfully generated in public:"
ls -lh public/pwa-*.png public/apple-touch-icon.png public/icon.svg
