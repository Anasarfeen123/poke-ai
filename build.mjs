// Builds the page into dist/. The battle engine is large, so data that only matters
// for checking hand-made teams (which moves each Pokémon may learn) is left out.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const slim = {
  name: 'slim',
  setup(b) {
    b.onLoad({ filter: /@pkmn[\\/]sim[\\/].*(learnsets|legality)\.mjs$/ }, ({ path }) => {
      const name = path.includes('learnsets') ? 'Learnsets' : 'Legality';
      return { contents: `const empty = {}; export { empty as ${name} };` };
    });
  },
};
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/fonts', { recursive: true });
await build({ entryPoints: { battle: 'src/battle.worker.js' }, outdir: 'dist', bundle: true, minify: true, keepNames: true, format: 'iife', target: 'es2022', plugins: [slim], define: { global: 'globalThis' }, logLevel: 'warning' });
await build({ entryPoints: ['src/ui/main.js', 'src/ui/style.css'], outdir: 'dist', bundle: true, minify: true, format: 'esm', target: 'es2022', external: ['/fonts/*'], logLevel: 'warning' });
for (const f of ['index.html', 'icon.svg', '_headers']) cpSync(`src/ui/${f}`, `dist/${f}`);
const font = (pkg) => `node_modules/@fontsource-variable/${pkg}/files/${pkg}-latin-wght-normal.woff2`;
cpSync(font('pixelify-sans'), 'dist/fonts/pixel.woff2');
cpSync(font('atkinson-hyperlegible-next'), 'dist/fonts/body.woff2');
