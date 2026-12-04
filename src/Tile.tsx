import type { CSSProperties, PointerEvent } from 'react';
import type { Button } from './api';
import { s } from './i18n';

/** macOS accent color palette (in the order of System Settings > Appearance). */
export const COLORS = ['#0a84ff', '#bf5af2', '#ff375f', '#ff453a', '#ff9f0a', '#ffd60a', '#30d158', '#8e8e93'];
export const colorName = (c: string) => s.colorNames[c] ?? c;

/** Mask approximating the continuous-curvature corners of Apple app icons with a superellipse (n=5). */
function squircle(n = 5, steps = 120) {
  let d = '';
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    const x = 50 + 50 * Math.sign(c) * Math.abs(c) ** (2 / n);
    const y = 50 + 50 * Math.sign(s) * Math.abs(s) ** (2 / n);
    d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='${d}Z'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
document.documentElement.style.setProperty('--squircle', squircle());

const isEmoji = (s: string) => /\p{Extended_Pictographic}/u.test(s);

export function AppIcon({ icon, name, color, size }: Pick<Button, 'icon' | 'name' | 'color'> & { size: number }) {
  const glyph = icon || [...name.trim()][0] || '';
  const style = { '--tint': color || COLORS[0], '--size': `${size}px` } as CSSProperties;
  return (
    <span className={isEmoji(glyph) ? 'app-icon emoji' : 'app-icon'} style={style} aria-hidden>
      <span className="app-icon-face">
        <span className={isEmoji(glyph) ? 'glyph emoji' : 'glyph'}>{glyph}</span>
      </span>
    </span>
  );
}

interface Props {
  button: Button;
  running: boolean;
  selected: boolean;
  arranging: boolean;
  dragging: boolean;
  launching: boolean;
  onPointerDown: (e: PointerEvent<HTMLDivElement>) => void;
  onContextMenu: (x: number, y: number) => void;
  onDelete: () => void;
  register: (el: HTMLDivElement | null) => void;
  index: number;
}

export default function Tile(p: Props) {
  const kind = p.button.kind === 'url' ? s.kindUrl : s.kindCommand;
  return (
    <div
      ref={p.register}
      role="gridcell"
      aria-selected={p.selected}
      aria-label={`${p.button.name}, ${kind}${p.running ? `, ${s.running}` : ''}`}
      className={['tile', p.selected && 'selected', p.arranging && 'arranging', p.dragging && 'dragging', p.launching && 'launching'].filter(Boolean).join(' ')}
      style={{ '--i': p.index, '--jiggle': `${120 + ((p.index * 7) % 30)}ms` } as CSSProperties}
      onPointerDown={p.onPointerDown}
      onContextMenu={e => { e.preventDefault(); p.onContextMenu(e.clientX, e.clientY); }}
    >
      <span className="plate">
        <AppIcon icon={p.button.icon} name={p.button.name} color={p.button.color} size={64} />
        {p.arranging && (
          <button className="delete-badge" aria-label={s.deleteApp(p.button.name)}
            onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); p.onDelete(); }}>
            <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden><path d="M1.5 1.5l5 5M6.5 1.5l-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          </button>
        )}
      </span>
      <span className="label">
        <span className="label-text">{p.button.name}</span>
        <span className={p.running ? 'run-dot on' : 'run-dot'} />
      </span>
    </div>
  );
}
