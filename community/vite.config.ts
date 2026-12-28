// Standalone Vite configuration for the extracted Community SPA.
// Redirects shared Social component imports of AuthContext, ThemeContext, and supabase
// to standalone Community implementations so zero ULTRA+ streaming code enters the bundle.

import path from 'node:path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const communityRoot = __dirname;
const repoRoot = path.resolve(communityRoot, '..');

function communityDecouplePlugin(): Plugin {
  const redirects = new Map<string, string>([
    [path.resolve(repoRoot, 'src/context/AuthContext.tsx'), path.resolve(communityRoot, 'src/context/CommunityAuthContext.tsx')],
    [path.resolve(repoRoot, 'src/context/AuthContext'), path.resolve(communityRoot, 'src/context/CommunityAuthContext.tsx')],
    [path.resolve(repoRoot, 'src/context/ThemeContext.tsx'), path.resolve(communityRoot, 'src/context/CommunityThemeContext.tsx')],
    [path.resolve(repoRoot, 'src/context/ThemeContext'), path.resolve(communityRoot, 'src/context/CommunityThemeContext.tsx')],
    [path.resolve(repoRoot, 'src/lib/supabase.ts'), path.resolve(communityRoot, 'src/lib/supabase.ts')],
    [path.resolve(repoRoot, 'src/lib/supabase'), path.resolve(communityRoot, 'src/lib/supabase.ts')]
  ]);

  return {
    name: 'community-decouple-host-contexts',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer) return null;
      const target = source.startsWith('.')
        ? path.resolve(path.dirname(importer), source)
        : null;
      if (!target) return null;
      return redirects.get(target) || null;
    }
  };
}

export default defineConfig({
  root: communityRoot,
  base: process.env.VITE_COMMUNITY_BASE || '/community/',
  plugins: [communityDecouplePlugin(), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': repoRoot
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api/social': {
        target: process.env.COMMUNITY_API_PROXY_TARGET || 'http://localhost:4000',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: path.resolve(communityRoot, 'dist'),
    emptyOutDir: true
  }
});
