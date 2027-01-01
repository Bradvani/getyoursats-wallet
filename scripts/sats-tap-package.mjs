// Run after vite build -c sats-tap.config.mjs. No external scripts or routes.
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync('dist/sats-tap.html', 'utf8');
let count = 0;
function asset(path) {
  if (!/^\/assets\/sats-tap-[a-zA-Z0-9_-]+\.(js|css)$/.test(path)) throw Error('Unexpected asset');
  count++;
  return readFileSync('dist' + path, 'utf8');
}
const packed = html
  .replace('<html lang="en">', '<html lang="en" data-offline>')
  .replace(
    /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/,
    (_, path) => '<script type="module">' + asset(path).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(
    /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
    (_, path) => '<style>' + asset(path) + '</style>',
  );
if (count !== 2 || !packed.includes('Static BTC/USD practice chart'))
  throw Error('Incomplete standalone build');
writeFileSync('dist/Sats-Tap-Practice.html', packed);
