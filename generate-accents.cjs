const fs = require('fs');

const accentNames = {
  White: '#FFFFFF',
  Silver: '#C0C0C0',
  Platinum: '#E5E4E2',
  Ice: '#A5F2F3',
  Cyan: '#06B6D4',
  Aqua: '#00FFFF',
  ElectricBlue: '#7DF9FF',
  Azure: '#007FFF',
  RoyalBlue: '#4169E1',
  Violet: '#8B5CF6',
  DeepPurple: '#673AB7',
  Lavender: '#E6E6FA',
  Magenta: '#FF00FF',
  Pink: '#EC4899',
  Crimson: '#DC143C',
  Ruby: '#E0115F',
  Red: '#EF4444',
  Orange: '#F97316',
  Amber: '#F59E0B',
  Gold: '#FFD700',
  Yellow: '#EAB308',
  Lime: '#84CC16',
  Green: '#22C55E',
  Emerald: '#10B981',
  Teal: '#14B8A6'
};

let output = "export const APPROVED_ACCENT_PRESETS: (AccentTokens & { id: string; name: string; category: string })[] = [\n";

for (const [name, color] of Object.entries(accentNames)) {
  const id = name.toLowerCase();
  output += `  { id: '${id}', name: '${name.replace(/([A-Z])/g, ' $1').trim()}', color: '${color}', category: 'vibrant', ...computeAccentTokens('${color}') },\n`;
}
output += "];\n";

const themeSystem = fs.readFileSync('src/lib/themeSystem.ts', 'utf8');

const regex = /export const APPROVED_ACCENT_PRESETS:.*?];/s;
if (regex.test(themeSystem)) {
  fs.writeFileSync('src/lib/themeSystem.ts', themeSystem.replace(regex, output));
  console.log('Replaced APPROVED_ACCENT_PRESETS');
} else {
  console.log('Could not find APPROVED_ACCENT_PRESETS');
}
