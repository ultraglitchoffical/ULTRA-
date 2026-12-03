#!/usr/bin/env python3
"""
Pixel-perfect ULTRA+ PWA Icon & Asset Generator
Uses exact mathematical vector paths from official ULTRA+ wordmark geometry.
"""

import os
import zlib
import struct
import math

def write_png(filename, width, height, pixels):
    png_sig = b'\x89PNG\r\n\x1a\n'
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    ihdr_crc = zlib.crc32(b'IHDR' + ihdr_data)
    ihdr_chunk = struct.pack('>I', len(ihdr_data)) + b'IHDR' + ihdr_data + struct.pack('>I', ihdr_crc)

    raw_lines = bytearray()
    for y in range(height):
        raw_lines.append(0)
        row_start = y * width
        for x in range(width):
            r, g, b, a = pixels[row_start + x]
            raw_lines.extend((r, g, b, a))

    compressed = zlib.compress(bytes(raw_lines), 9)
    idat_crc = zlib.crc32(b'IDAT' + compressed)
    idat_chunk = struct.pack('>I', len(compressed)) + b'IDAT' + compressed + struct.pack('>I', idat_crc)

    iend_crc = zlib.crc32(b'IEND')
    iend_chunk = struct.pack('>I', 0) + b'IEND' + struct.pack('>I', iend_crc)

    with open(filename, 'wb') as f:
        f.write(png_sig + ihdr_chunk + idat_chunk + iend_chunk)

def is_point_in_polygon(px, py, poly):
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if ((y1 > py) != (y2 > py)) and (px < (x2 - x1) * (py - y1) / (y2 - y1 + 1e-12) + x1):
            inside = not inside
    return inside

def is_in_ultra_wordmark(x, y):
    """
    Evaluates if point (x, y) in logo space [0..540, 0..90] is inside ULTRA+ logo.
    """
    # U: [0..74, 0..90]
    # Stroke: 12.5. Inner radius 5.5, Outer radius 18
    # Bottom curved at y in [72..90]
    if 0 <= x <= 74 and 0 <= y <= 90:
        if 0 <= x <= 12.5 and 0 <= y <= 72:
            return True
        if 61.5 <= x <= 74 and 0 <= y <= 72:
            return True
        if 72 < y <= 90:
            if 18 <= x <= 56 and 77.5 <= y <= 90:
                return True
            # Bottom-left corner: center (18, 72)
            if 0 <= x < 18:
                dx = x - 18
                dy = y - 72
                dsq = dx*dx + dy*dy
                if 5.5*5.5 <= dsq <= 18*18:
                    return True
            # Bottom-right corner: center (56, 72)
            if 56 < x <= 74:
                dx = x - 56
                dy = y - 72
                dsq = dx*dx + dy*dy
                if 5.5*5.5 <= dsq <= 18*18:
                    return True

    # L: [102..164, 0..90]
    if 102 <= x <= 164 and 0 <= y <= 90:
        if 102 <= x <= 114.5 and 0 <= y <= 72:
            return True
        if 114.5 <= x <= 164 and 77.5 <= y <= 90:
            return True
        # Corner between vertical and horizontal at (120, 72)
        if 102 <= x <= 120 and 72 < y <= 90:
            dx = x - 120
            dy = y - 72
            dsq = dx*dx + dy*dy
            if 5.5*5.5 <= dsq <= 18*18:
                return True

    # T: [192..266, 0..90]
    if 192 <= x <= 266 and 0 <= y <= 90:
        if 192 <= x <= 266 and 0 <= y <= 12.5:
            return True
        if 222.75 <= x <= 235.25 and 12.5 <= y <= 90:
            return True

    # R: [294..369, 0..90]
    if 294 <= x <= 369 and 0 <= y <= 90:
        # Left stem
        if 294 <= x <= 306.5 and 0 <= y <= 90:
            return True
        # Top bar of loop
        if 306.5 <= x <= 344 and 0 <= y <= 12.5:
            return True
        # Bottom bar of loop
        if 306.5 <= x <= 344 and 35.5 <= y <= 48:
            return True
        # Loop outer arc: center (344, 24), outer radius 24, inner radius 11.5
        if 344 <= x <= 368 and 0 <= y <= 48:
            dx = x - 344
            dy = y - 24
            dsq = dx*dx + dy*dy
            if 11.5*11.5 <= dsq <= 24*24:
                return True
        # Diagonal leg
        poly_leg = [(334, 46), (347, 46), (369, 90), (354, 90)]
        if is_point_in_polygon(x, y, poly_leg):
            return True

    # A: [398..472, 0..90]
    if 398 <= x <= 472 and 0 <= y <= 90:
        # Right vertical stem
        if 459.5 <= x <= 472 and 18 <= y <= 90:
            return True
        # Top right curve: center (454, 18), outer radius 18, inner radius 5.5
        if 437 <= x <= 472 and 0 <= y <= 18:
            if 437 <= x <= 454 and 0 <= y <= 12.5:
                return True
            if 454 <= x <= 472:
                dx = x - 454
                dy = y - 18
                dsq = dx*dx + dy*dy
                if 5.5*5.5 <= dsq <= 18*18:
                    return True
        # Diagonal left leg
        poly_a_leg = [(398, 90), (410, 90), (446, 0), (434, 0)]
        if is_point_in_polygon(x, y, poly_a_leg):
            return True

    # +: [494..530, 27..63]
    if 494 <= x <= 530 and 27 <= y <= 63:
        if 494 <= x <= 530 and 38.75 <= y <= 51.25:
            return True
        if 505.75 <= x <= 518.25 and 27 <= y <= 63:
            return True

    return False

def render_icon_pixels(size, is_maskable=False, is_apple=False):
    pixels = []
    center_x = size / 2.0
    center_y = size / 2.0

    logo_w = 530.0
    logo_h = 90.0

    if is_maskable:
        target_w = size * 0.70
    elif is_apple:
        target_w = size * 0.78
    else:
        target_w = size * 0.84

    scale = target_w / logo_w
    ss = 3 # 3x3 supersampling

    for y in range(size):
        for x in range(size):
            dx_c = (x - center_x) / (size * 0.5)
            dy_c = (y - center_y) / (size * 0.5)
            dist_sq = dx_c * dx_c + dy_c * dy_c

            # Base background #060709 + ultra subtle dark glass radiance
            bg_r, bg_g, bg_b = 6, 7, 9
            if dist_sq < 1.0:
                glow = math.exp(-dist_sq * 2.2) * 0.25
                bg_r = min(255, int(bg_r + glow * 80))
                bg_g = min(255, int(bg_g + glow * 95))
                bg_b = min(255, int(bg_b + glow * 235))

            hits = 0
            for sy in range(ss):
                sub_y = y + (sy + 0.5) / ss
                for sx in range(ss):
                    sub_x = x + (sx + 0.5) / ss
                    gx = (sub_x - center_x) / scale + (logo_w / 2.0)
                    gy = (sub_y - center_y) / scale + (logo_h / 2.0)
                    if is_in_ultra_wordmark(gx, gy):
                        hits += 1

            cov = hits / (ss * ss)
            if cov == 0:
                pixels.append((bg_r, bg_g, bg_b, 255))
            else:
                fg_r, fg_g, fg_b = 255, 255, 255
                fr = int(bg_r * (1 - cov) + fg_r * cov)
                fg = int(bg_g * (1 - cov) + fg_g * cov)
                fb = int(bg_b * (1 - cov) + fg_b * cov)
                pixels.append((fr, fg, fb, 255))

    return pixels

def generate_svg_files(base_dir):
    svg_icon = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <defs>
    <radialGradient id="ultraGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.28"/>
      <stop offset="65%" stop-color="#6366f1" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#060709" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Dark Obsidian Background -->
  <rect width="512" height="512" rx="100" fill="#060709" />
  <rect width="512" height="512" rx="100" fill="url(#ultraGlow)" />

  <!-- ULTRA+ Precise Wordmark -->
  <g transform="translate(46, 220) scale(0.792)" fill="#FFFFFF">
    <path d="M 0 0 L 12.5 0 L 12.5 72 A 5.5 5.5 0 0 0 18 77.5 L 56 77.5 A 5.5 5.5 0 0 0 61.5 72 L 61.5 0 L 74 0 L 74 72 A 18 18 0 0 1 56 90 L 18 90 A 18 18 0 0 1 0 72 Z" />
    <path d="M 102 0 L 114.5 0 L 114.5 72 A 5.5 5.5 0 0 0 120 77.5 L 164 77.5 L 164 90 L 120 90 A 18 18 0 0 1 102 72 Z" />
    <path d="M 192 0 L 266 0 L 266 12.5 L 235.25 12.5 L 235.25 90 L 222.75 90 L 222.75 12.5 L 192 12.5 Z" />
    <path d="M 294 0 L 344 0 A 24 24 0 0 1 368 24 A 24 24 0 0 1 344 48 L 306.5 48 L 306.5 90 L 294 90 Z M 306.5 12.5 L 306.5 35.5 L 344 35.5 A 11.5 11.5 0 0 0 355.5 24 A 11.5 11.5 0 0 0 344 12.5 Z" />
    <path d="M 334 46 Q 346 64 369 90 L 354 90 Q 336 67 322 46 Z" />
    <path d="M 398 90 L 434 0 L 454 0 A 18 18 0 0 1 472 18 L 472 90 L 459.5 90 L 459.5 18 A 5.5 5.5 0 0 0 454 12.5 L 437 12.5 L 409 90 Z" />
    <path d="M 494 38.75 L 505.75 38.75 L 505.75 27 L 518.25 27 L 518.25 38.75 L 530 38.75 L 530 51.25 L 518.25 51.25 L 518.25 63 L 505.75 63 L 505.75 51.25 L 494 51.25 Z" />
  </g>
</svg>
'''
    with open(os.path.join(base_dir, 'icon.svg'), 'w') as f:
        f.write(svg_icon)
    with open(os.path.join(base_dir, 'favicon.svg'), 'w') as f:
        f.write(svg_icon)

def main():
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'public'))
    os.makedirs(base_dir, exist_ok=True)

    print(f"Generating ULTRA+ vector SVGs in {base_dir}...")
    generate_svg_files(base_dir)

    print("Generating apple-touch-icon.png (180x180)...")
    apple_px = render_icon_pixels(180, is_apple=True)
    write_png(os.path.join(base_dir, 'apple-touch-icon.png'), 180, 180, apple_px)

    print("Generating pwa-192x192.png (192x192)...")
    pwa192_px = render_icon_pixels(192)
    write_png(os.path.join(base_dir, 'pwa-192x192.png'), 192, 192, pwa192_px)

    print("Generating pwa-512x512.png (512x512)...")
    pwa512_px = render_icon_pixels(512)
    write_png(os.path.join(base_dir, 'pwa-512x512.png'), 512, 512, pwa512_px)

    print("Generating pwa-maskable-512x512.png (512x512 with safe-zone margin)...")
    maskable_px = render_icon_pixels(512, is_maskable=True)
    write_png(os.path.join(base_dir, 'pwa-maskable-512x512.png'), 512, 512, maskable_px)

    print("SUCCESS: All ULTRA+ PWA icons and assets generated!")

if __name__ == '__main__':
    main()
