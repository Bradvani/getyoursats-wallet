import { formatWithSpaces } from '../../utils/formatNumber';
export function saveCard(net: number, exits: number, wins: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Card export unavailable.');
  ctx.fillStyle = '#0b0b0b';
  ctx.fillRect(0, 0, 1200, 720);
  function line(text: string, y: number, size: number, color = '#faf9f6') {
    if (!ctx) return;
    ctx.font = 'bold ' + size + 'px system-ui';
    ctx.fillStyle = color;
    ctx.fillText(text, 76, y, 1048);
  }
  line('getyoursats   /   Sats Tap', 110, 48, '#f7931a');
  line('PRACTICE   ·   BTC/USD   ·   VIRTUAL SATS', 202, 32);
  line('Realised result after simulated costs', 310, 34, '#b2b4bb');
  line((net > 0 ? '+' : '') + formatWithSpaces(net) + ' sats', 435, 104);
  line(wins + ' profitable exits out of ' + exits, 520, 38);
  line('Simulation only. No Bitcoin earned or lost.', 640, 32, '#f7931a');
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = 'sats-tap-practice.png';
  link.click();
}
