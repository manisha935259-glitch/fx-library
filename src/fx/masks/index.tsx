// src/fx/masks/index.tsx — 22 distinct CSS/SVG-style mask engines with 88,000 indexed variants.
// Each engine reveals Scene B over Scene A using its own shape or moving pattern; no pixel loops.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {getMotionProgress} from '../core/easing';

export type MaskParams = {
  easing: string;
  direction: string;
  anchor: string;
  scale: number;
  softness: number;
};

type MaskMode =
  | 'circle' | 'ellipse' | 'diamond' | 'square' | 'hexagon' | 'star' | 'heart'
  | 'diagonal' | 'horizontal' | 'vertical' | 'corner' | 'curtain' | 'cross'
  | 'checkerboard' | 'verticalSlats' | 'horizontalSlats' | 'zigzag' | 'wave'
  | 'radialRing' | 'spiral' | 'fan' | 'arrow';

type MaskSpec = {id: string; name: string; mode: MaskMode};

const specs: readonly MaskSpec[] = [
  {id: 'circleMask', name: 'Circle Reveal Mask', mode: 'circle'},
  {id: 'ellipseMask', name: 'Ellipse Reveal Mask', mode: 'ellipse'},
  {id: 'diamondMask', name: 'Diamond Reveal Mask', mode: 'diamond'},
  {id: 'squareMask', name: 'Rounded Square Mask', mode: 'square'},
  {id: 'hexagonMask', name: 'Hexagon Reveal Mask', mode: 'hexagon'},
  {id: 'starMask', name: 'Star Reveal Mask', mode: 'star'},
  {id: 'heartMask', name: 'Heart Reveal Mask', mode: 'heart'},
  {id: 'diagonalMask', name: 'Diagonal Sweep Mask', mode: 'diagonal'},
  {id: 'horizontalMask', name: 'Horizontal Wipe Mask', mode: 'horizontal'},
  {id: 'verticalMask', name: 'Vertical Wipe Mask', mode: 'vertical'},
  {id: 'cornerMask', name: 'Corner Expansion Mask', mode: 'corner'},
  {id: 'curtainMask', name: 'Curtain Split Mask', mode: 'curtain'},
  {id: 'crossMask', name: 'Cross Expansion Mask', mode: 'cross'},
  {id: 'checkerMask', name: 'Checkerboard Mask', mode: 'checkerboard'},
  {id: 'verticalSlatsMask', name: 'Vertical Slats Mask', mode: 'verticalSlats'},
  {id: 'horizontalSlatsMask', name: 'Horizontal Slats Mask', mode: 'horizontalSlats'},
  {id: 'zigzagMask', name: 'Zigzag Edge Mask', mode: 'zigzag'},
  {id: 'waveMask', name: 'Wave Edge Mask', mode: 'wave'},
  {id: 'radialRingMask', name: 'Radial Ring Mask', mode: 'radialRing'},
  {id: 'spiralMask', name: 'Spiral Sweep Mask', mode: 'spiral'},
  {id: 'fanMask', name: 'Fan Sweep Mask', mode: 'fan'},
  {id: 'arrowMask', name: 'Arrow Sweep Mask', mode: 'arrow'},
];

const easingValues = [
  'linear', 'easeInQuad', 'easeOutQuad', 'easeInOutQuad', 'easeInCubic',
  'easeOutCubic', 'easeInOutCubic', 'easeInOutSine', 'easeOutExpo', 'easeInOutBack',
] as const;
const directionValues = ['left', 'right', 'up', 'down'] as const;
const anchorValues = ['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
// Keep scale in a narrow range: scale controls size but cannot skip the middle of the reveal.
const scaleValues = [0.8, 0.9, 1, 1.1, 1.2] as const;
const softnessValues = [0, 2, 6, 12] as const;

function anchorPosition(anchor: string): {x: number; y: number} {
  if (anchor === 'top-left') return {x: 0, y: 0};
  if (anchor === 'top-right') return {x: 100, y: 0};
  if (anchor === 'bottom-left') return {x: 0, y: 100};
  if (anchor === 'bottom-right') return {x: 100, y: 100};
  return {x: 50, y: 50};
}

function directionalInset(progress: number, direction: string): string {
  const remainder = 100 * (1 - progress);
  if (direction === 'left') return `inset(0 ${remainder}% 0 0)`;
  if (direction === 'right') return `inset(0 0 0 ${remainder}%)`;
  if (direction === 'up') return `inset(${remainder}% 0 0 0)`;
  return `inset(0 0 ${remainder}% 0)`;
}

function regularPolygon(
  sides: number,
  progress: number,
  scale: number,
  anchor: {x: number; y: number},
  rotation = -Math.PI / 2,
  innerRatio = 1,
): string {
  const radius = Math.min(150, progress * 100 * scale);
  const points: string[] = [];
  const pointCount = innerRatio < 1 ? sides * 2 : sides;
  for (let i = 0; i < pointCount; i++) {
    const angle = rotation + (i * Math.PI * 2) / pointCount;
    const ratio = innerRatio < 1 && i % 2 === 1 ? innerRatio : 1;
    const x = Math.min(200, Math.max(-100, anchor.x + Math.cos(angle) * radius * ratio));
    const y = Math.min(200, Math.max(-100, anchor.y + Math.sin(angle) * radius * ratio));
    points.push(`${x}% ${y}%`);
  }
  return `polygon(${points.join(', ')})`;
}

function makeMaskStyle(
  mode: MaskMode,
  progress: number,
  params: MaskParams,
): React.CSSProperties {
  const p = Math.min(1, Math.max(0, progress));
  const pct = p * 100;
  const anchor = anchorPosition(params.anchor);
  const scale = params.scale;
  const softness = params.softness;
  const radius = Math.min(150, pct * scale * 0.8);
  const blur = softness > 0 ? `blur(${softness * (1 - p) * 0.3}px)` : undefined;
  const directionShift = (1 - p) * 18 * scale;
  const transform = params.direction === 'left'
    ? `translateX(${-directionShift}px)`
    : params.direction === 'right'
      ? `translateX(${directionShift}px)`
      : params.direction === 'up'
        ? `translateY(${directionShift}px)`
        : `translateY(${-directionShift}px)`;

  if (p >= 1) {
    return {filter: blur, transform: 'none'};
  }
  if (p <= 0) {
    return {clipPath: 'inset(0 100% 0 0)', filter: blur};
  }

  switch (mode) {
    case 'circle':
      return {clipPath: `circle(${radius}% at ${anchor.x}% ${anchor.y}%)`, filter: blur, transform};
    case 'ellipse':
      return {
        clipPath: `ellipse(${Math.min(150, pct * scale * 0.9)}% ${Math.min(100, pct * scale * 0.6)}% at ${anchor.x}% ${anchor.y}%)`,
        filter: blur,
        transform,
      };
    case 'diamond':
      return {clipPath: regularPolygon(4, p, scale * 1.45, anchor, 0), filter: blur, transform};
    case 'square': {
      const inset = Math.max(0, 50 - pct * scale * 0.55);
      return {clipPath: `inset(${inset}% round ${softness * 2}px)`, filter: blur, transform};
    }
    case 'hexagon':
      return {clipPath: regularPolygon(6, p, scale * 1.45, anchor), filter: blur, transform};
    case 'star':
      return {clipPath: regularPolygon(10, p, scale * 1.4, anchor, -Math.PI / 2, 0.42), filter: blur, transform};
    case 'heart': {
      const width = Math.min(150, pct * scale * 1.5);
      const x0 = anchor.x;
      const y0 = anchor.y;
      return {
        clipPath: `polygon(${x0}% ${y0 + width * 0.35}%, ${x0 - width * 0.85}% ${y0 - width * 0.45}%, ${x0 - width * 0.95}% ${y0 - width * 0.8}%, ${x0 - width * 0.65}% ${y0 - width}%, ${x0 - width * 0.3}% ${y0 - width * 0.95}%, ${x0}% ${y0 - width * 0.6}%, ${x0 + width * 0.3}% ${y0 - width * 0.95}%, ${x0 + width * 0.65}% ${y0 - width}%, ${x0 + width * 0.95}% ${y0 - width * 0.8}%, ${x0 + width * 0.85}% ${y0 - width * 0.45}%)`,
        filter: blur,
        transform,
      };
    }
    case 'diagonal': {
      const rotation = params.direction === 'right'
        ? Math.PI / 2
        : params.direction === 'up'
          ? Math.PI
          : params.direction === 'down'
            ? 0
            : -Math.PI / 2;
      return {
        clipPath: regularPolygon(3, p, scale * 1.5, anchor, rotation),
        filter: blur,
        transform,
      };
    }
    case 'horizontal':
      return {clipPath: directionalInset(p, params.direction === 'up' || params.direction === 'down' ? params.direction : 'right'), filter: blur};
    case 'vertical':
      return {clipPath: directionalInset(p, params.direction === 'left' || params.direction === 'right' ? params.direction : 'down'), filter: blur};
    case 'corner': {
      const size = Math.min(150, pct * scale * 1.5);
      const cornerX = anchor.x === 100 ? 100 : 0;
      const cornerY = anchor.y === 100 ? 100 : 0;
      return {
        clipPath: `polygon(${cornerX}% ${cornerY}%, ${cornerX + (cornerX === 0 ? size : -size)}% ${cornerY}%, ${cornerX}% ${cornerY + (cornerY === 0 ? size : -size)}%)`,
        filter: blur,
        transform,
      };
    }
    case 'curtain': {
      const inset = Math.max(0, 50 - pct * scale * 0.5);
      const axis = params.direction === 'up' || params.direction === 'down'
        ? `inset(${inset}% 0 ${inset}% 0 round ${softness * 2}px)`
        : `inset(0 ${inset}% 0 ${inset}% round ${softness * 2}px)`;
      return {clipPath: axis, filter: blur};
    }
    case 'cross': {
      const arm = Math.max(0, Math.min(50, pct * scale * 0.5));
      const c = 50;
      return {
        clipPath: `polygon(${c - arm}% 0, ${c + arm}% 0, ${c + arm}% ${c - arm}%, 100% ${c - arm}%, 100% ${c + arm}%, ${c + arm}% ${c + arm}%, ${c + arm}% 100%, ${c - arm}% 100%, ${c - arm}% ${c + arm}%, 0 ${c + arm}%, 0 ${c - arm}%, ${c - arm}% ${c - arm}%)`,
        filter: blur,
        transform,
      };
    }
    case 'checkerboard': {
      const cell = Math.max(4, 42 * scale * (1 - p * 0.45));
      const mask = `repeating-conic-gradient(#000 0% 25%, transparent 0% 50%)`;
      return {
        maskImage: p >= 0.98 ? 'none' : mask,
        WebkitMaskImage: p >= 0.98 ? 'none' : mask,
        maskSize: `${cell}px ${cell}px`,
        WebkitMaskSize: `${cell}px ${cell}px`,
        opacity: p,
        filter: blur,
      };
    }
    case 'verticalSlats':
    case 'horizontalSlats': {
      const vertical = mode === 'verticalSlats';
      const stripe = Math.max(1, 24 * p * scale);
      const period = Math.max(stripe + 2, 34 * scale);
      const axis = vertical ? 'to right' : 'to bottom';
      const mask = `repeating-linear-gradient(${axis}, #000 0 ${stripe}px, transparent ${stripe}px ${period}px)`;
      return {
        maskImage: mask,
        WebkitMaskImage: mask,
        maskSize: vertical ? `${Math.max(1, pct)}% 100%` : `100% ${Math.max(1, pct)}%`,
        WebkitMaskSize: vertical ? `${Math.max(1, pct)}% 100%` : `100% ${Math.max(1, pct)}%`,
        opacity: p,
        filter: blur,
      };
    }
    case 'zigzag':
    case 'wave': {
      const points: string[] = [];
      const steps = 18;
      const edge = 100 * p;
      points.push('0% 0%', `${edge}% 0%`);
      for (let i = steps; i >= 0; i--) {
        const y = (i / steps) * 100;
        const amplitude = mode === 'zigzag' ? (i % 2 === 0 ? 4 : -4) : Math.sin((i / steps) * Math.PI * 6) * 5;
        const x = params.direction === 'left' ? edge + amplitude : edge - amplitude;
        points.push(`${x}% ${y}%`);
      }
      points.push('0% 100%');
      return {clipPath: `polygon(${points.join(', ')})`, filter: blur};
    }
    case 'radialRing': {
      // Fill the expanding disc and feather only its moving edge; never reveal a detached ring alone.
      const corners = [
        Math.hypot(anchor.x, anchor.y),
        Math.hypot(100 - anchor.x, anchor.y),
        Math.hypot(anchor.x, 100 - anchor.y),
        Math.hypot(100 - anchor.x, 100 - anchor.y),
      ];
      const farthestCorner = Math.max(...corners);
      const edgeWidth = Math.max(1, softness * 0.7 + (scale - 0.8) * 2);
      const ringRadius = p * farthestCorner;
      const mask = `radial-gradient(circle at ${anchor.x}% ${anchor.y}%, #000 0%, #000 ${Math.max(0, ringRadius - edgeWidth)}%, rgba(0,0,0,0.9) ${ringRadius}%, transparent ${ringRadius + edgeWidth}%)`;
      return {maskImage: mask, WebkitMaskImage: mask, filter: blur, transform};
    }
    case 'spiral': {
      const degrees = p * 360 * scale;
      const mask = `conic-gradient(from ${degrees}deg at ${anchor.x}% ${anchor.y}%, #000 0deg, #000 ${degrees}deg, transparent ${degrees}deg, transparent 360deg)`;
      return {maskImage: mask, WebkitMaskImage: mask, opacity: p, filter: blur, transform};
    }
    case 'fan': {
      const degrees = p * 360;
      const mask = `conic-gradient(from -90deg at ${anchor.x}% ${anchor.y}%, #000 0deg ${degrees}deg, transparent ${degrees}deg 360deg)`;
      return {maskImage: mask, WebkitMaskImage: mask, filter: blur, transform};
    }
    case 'arrow': {
      const length = Math.min(150, pct * scale * 1.5);
      const clip = params.direction === 'left'
        ? `polygon(0 50%, ${length}% 0, ${length * 0.75}% 35%, 100% 35%, 100% 65%, ${length * 0.75}% 65%, ${length}% 100%)`
        : params.direction === 'up'
          ? `polygon(50% 0, 100% ${length}%, 65% ${length * 0.75}%, 65% 100%, 35% 100%, 35% ${length * 0.75}%, 0 ${length}%)`
          : `polygon(0 35%, ${length * 0.75}% 35%, ${length * 0.75}% 0, 100% 50%, ${length * 0.75}% 100%, ${length * 0.75}% 65%, 0 65%)`;
      return {clipPath: clip, filter: blur, transform};
    }
    default:
      return {clipPath: directionalInset(p, params.direction), filter: blur, transform};
  }
}

function makeMaskEngine(spec: MaskSpec): Engine<MaskParams> {
  return {
    id: spec.id,
    category: 'masks',
    name: spec.name,
    params: {
      easing: {kind: 'choice', values: easingValues},
      direction: {kind: 'choice', values: directionValues},
      anchor: {kind: 'choice', values: anchorValues},
      scale: {kind: 'choice', values: scaleValues},
      softness: {kind: 'choice', values: softnessValues},
    },
    render: ({params, frame, durationInFrames, from, children}) => {
      const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
      const eased = getMotionProgress(params.easing, raw);
      const progress = Math.min(1, Math.max(0, eased));
      return (
        <AbsoluteFill style={{overflow: 'hidden', perspective: '1200px'}}>
          <AbsoluteFill>{from}</AbsoluteFill>
          <AbsoluteFill style={makeMaskStyle(spec.mode, progress, params)}>{children}</AbsoluteFill>
        </AbsoluteFill>
      );
    },
  };
}

export const maskEngines: Engine<MaskParams>[] = specs.map(makeMaskEngine);
export const MASK_ENGINE_COUNT = maskEngines.length;
