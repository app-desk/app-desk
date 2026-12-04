// Small icons drawn after SF Symbols. Stroke width and line caps match SF Symbols Regular.
import type { SVGProps } from 'react';

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.35,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

export const Plus = ({ size = 16 }) => (
  <svg {...base(size)}><path d="M8 2.75v10.5M2.75 8h10.5" /></svg>
);

export const MagnifyingGlass = ({ size = 13 }) => (
  <svg {...base(size)} strokeWidth={1.5}><circle cx="6.9" cy="6.9" r="4.4" /><path d="M10.2 10.2 13.6 13.6" /></svg>
);

export const XMarkCircleFill = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
    <circle cx="8" cy="8" r="7" fill="currentColor" />
    <path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="var(--xmark-stroke)" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const SquareGrid = ({ size = 48 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" aria-hidden>
    {[6, 19.5, 33].flatMap(y => [6, 19.5, 33].map(x => <rect key={`${x}-${y}`} x={x} y={y} width="9" height="9" rx="2.4" />))}
  </svg>
);

export const SmileyFace = ({ size = 15 }) => (
  <svg {...base(size)}><circle cx="8" cy="8" r="6.25" /><path d="M5.4 9.6q2.6 2.4 5.2 0" /><circle cx="6" cy="6.6" r=".55" fill="currentColor" stroke="none" /><circle cx="10" cy="6.6" r=".55" fill="currentColor" stroke="none" /></svg>
);

/** Up/down chevrons of a pop-up button (chevron.up.chevron.down). */
export const UpDownChevron = ({ size = 9 }) => (
  <svg width={size} height={size * 1.4} viewBox="0 0 9 13" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M1.5 4.5 4.5 1.5 7.5 4.5M1.5 8.5 4.5 11.5 7.5 8.5" />
  </svg>
);

/** Warning triangle (exclamationmark.triangle.fill). */
export const WarningTriangle = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
    <path d="M8 1.6c.5 0 .9.25 1.15.7l5.9 10.6c.5.9-.15 2-1.15 2H2.1c-1 0-1.65-1.1-1.15-2L6.85 2.3c.25-.45.65-.7 1.15-.7z" fill="#ffcc00" />
    <path d="M8 5.6v4" stroke="#1d1d1f" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="8" cy="12.1" r=".95" fill="#1d1d1f" />
  </svg>
);

export const Folder = ({ size = 14 }) => (
  <svg {...base(size)}><path d="M1.75 4.25a1 1 0 0 1 1-1h3.4l1.4 1.5h5.7a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H2.75a1 1 0 0 1-1-1z" /></svg>
);
