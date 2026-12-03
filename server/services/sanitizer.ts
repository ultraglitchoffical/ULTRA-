// ULTRA+ Security Input Sanitizer & Output Escaper

export function sanitizeHtml(input: string): string {
  if (!input) return '';
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

export function sanitizeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const clean = url.trim();
  // Reject dangerous protocols
  if (/^(javascript|data|vbscript):/i.test(clean)) {
    return '#';
  }
  return clean;
}

