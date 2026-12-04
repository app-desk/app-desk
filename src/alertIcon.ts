import appIconUrl from '../src-tauri/icons/128x128@2x.png';
import type { Button } from './api';
import { COLORS } from './Tile';

/**
 * Large icon of the alert. As Finder shows the item in question in its "can't be opened" alert,
 * draw the tile of the app concerned and badge it with the App desk icon at the bottom right.
 * NSAlert draws it scaled to 64pt, so draw at 256px (4x). The badge is 24pt of the 64pt.
 */
const SIZE = 256;
const TILE = 232; // Icon grid: the body is about 90% of the canvas, with the shadow below
const BADGE = 96;

const isEmoji = (s: string) => /\p{Extended_Pictographic}/u.test(s);

function squircle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, n = 5, steps = 240) {
  ctx.beginPath();
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    const px = x + size / 2 + (size / 2) * Math.sign(c) * Math.abs(c) ** (2 / n);
    const py = y + size / 2 + (size / 2) * Math.sign(s) * Math.abs(s) ** (2 / n);
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

export async function alertIcon(b: Pick<Button, 'icon' | 'name' | 'color'>): Promise<number[] | undefined> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d')!;
    const glyph = b.icon || [...b.name.trim()][0] || '';
    const emoji = isEmoji(glyph);
    const x = (SIZE - TILE) / 2, y = (SIZE - TILE) / 2 - 6;

    // Shadow and body. Same colors and light as the on-screen tile (.app-icon-face).
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    squircle(ctx, x, y, TILE);
    ctx.fillStyle = emoji ? '#f2f2f7' : b.color || COLORS[0];
    ctx.fill();
    ctx.restore();

    ctx.save();
    squircle(ctx, x, y, TILE);
    ctx.clip();
    const light = ctx.createLinearGradient(0, y, 0, y + TILE);
    light.addColorStop(0, emoji ? 'rgba(255, 255, 255, 0.6)' : 'rgba(255, 255, 255, 0.24)');
    light.addColorStop(0.52, 'rgba(255, 255, 255, 0)');
    light.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
    ctx.fillStyle = light;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (emoji) {
      ctx.font = `${TILE * 0.64}px "Apple Color Emoji"`;
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = `600 ${TILE * 0.45}px ui-rounded, -apple-system, "Apple SD Gothic Neo", sans-serif`;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 1;
    }
    ctx.fillText(glyph, x + TILE / 2, y + TILE / 2 + TILE * 0.02);
    ctx.shadowColor = 'transparent';

    const app = await loadImage(appIconUrl);
    ctx.drawImage(app, SIZE - BADGE, SIZE - BADGE, BADGE, BADGE);

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    return blob ? [...new Uint8Array(await blob.arrayBuffer())] : undefined;
  } catch {
    return undefined; // If drawing fails, the alert shows the App desk icon.
  }
}
