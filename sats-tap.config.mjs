import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { exercisePoint } from './src/features/satsTap/journal.ts';

// Keep a chart in non-script viewers. React replaces this on mount.
function snapshot() {
  const points = Array.from({ length: 61 }, (_, i) => exercisePoint(179 + i).price);
  const low = Math.floor(Math.min(...points) / 100) * 100 - 100;
  const high = Math.ceil(Math.max(...points) / 100) * 100 + 100;
  const y = (n) => 24 + (264 * (high - n)) / (high - low);
  const fmt = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
  const candles = points.slice(1).map((close, i) => {
    const open = points[i];
    return `<rect x="${10 + i * 10}" y="${y(Math.max(open, close))}" width="7" height="${Math.max(2, Math.abs(y(open) - y(close)))}" fill="${close >= open ? '#4cdaa0' : '#ff8681'}"/>`;
  });
  const grid = Array.from({ length: 5 }, (_, i) => {
    const n = low + (i * (high - low)) / 4;
    return `<path d="M8 ${y(n)}H610" stroke="#343638"/><text x="624" y="${y(n) + 5}">${fmt(n)}</text>`;
  });
  return `<section style="margin:5vh auto;max-width:820px;padding:20px;color:#fbfaf6;font:16px/1.55 system-ui">
 <strong style="color:#f7931a">GetYourSats / Sats Tap</strong>
 <h1 style="font-size:26px;margin:14px 0 0">BTC / USD · Simulated</h1>
 <b style="font-size:34px">$${fmt(points.at(-1))}</b>
 <p>1 minute candles · 03:00 to 03:59 UTC · Virtual sats</p>
 <svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 710 315" role="img" aria-label="Static BTC/USD practice chart" fill="#bebfc4" font-size="17" style="display:block;background:#17191c;border-radius:14px">${grid.join('')}${candles.join('')}</svg>
 <p>Static preview. Download the HTML and open it in a browser with JavaScript enabled to advance the chart and practice orders.</p></section>`;
}
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'sats-tap-static-preview',
      transformIndexHtml(html) {
        return html.replace('<!--practice-chart-->', snapshot());
      },
    },
  ],
  build: { rollupOptions: { input: 'sats-tap.html' } },
});
