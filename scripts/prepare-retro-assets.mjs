// Optional design-time compression. Runtime has no dependency on sharp.
// Usage: node scripts/prepare-retro-assets.mjs hero.png memory.png [path-to-sharp]
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
const [hero,memory,sharpPath] = process.argv.slice(2);
if (!hero || !memory) throw new Error('Provide the two generated source images.');
const sharp = require(sharpPath || 'sharp');
await mkdir('public/assets',{recursive:true});
for (const [source,name,width] of [[hero,'retro-afternoon.webp',1984],[memory,'memory-still-life.webp',1280]]) {
  const info = await sharp(source).resize({width,withoutEnlargement:true}).webp({quality:88,effort:5}).toFile(resolve('public/assets',name));
  console.log(`${name}: ${info.width}×${info.height}, ${Math.round(info.size/1024)} KiB`);
}
