# Create a temporary file
cat > temp_theme.ts << 'INNER_EOF'
import {
  OBSIDIAN_THEME_SURFACES,
  MIDNIGHT_THEME_SURFACES,
  GRAPHITE_THEME_SURFACES,
  CINEMA_THEME_SURFACES,
  PEARL_THEME_SURFACES,
  CARBON_THEME_SURFACES,
  MONOCHROME_THEME_SURFACES
} from './themeTokens';

INNER_EOF

# Add to the top of themeSystem.ts
cat src/lib/themeSystem.ts >> temp_theme.ts
mv temp_theme.ts src/lib/themeSystem.ts
