// src/fx/transitions/special.tsx — 24 additional code-only transition engines.
// Each has 1,920 variants: 12 easings × 8 colours × 5 strengths × 4 edge styles.
// Shared implementation keeps each effect lightweight and avoids pixel loops.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {getMotionProgress} from '../core/easing';

export type SpecialTransitionParams = {
  easing: string;
  color: string;
  strength: number;
  edge: string;
};

type TransitionMode =
  | 'diamond' | 'diagonal' | 'iris' | 'corner' | 'splitVertical' | 'splitHorizontal'
  | 'shutterVertical' | 'shutterHorizontal' | 'blindsVertical' | 'blindsHorizontal'
  | 'clock' | 'cross' | 'hexagon' | 'star' | 'curtain' | 'zoomOut'
  | 'rotateIn' | 'flipHorizontal' | 'flipVertical' | 'drop' | 'rise'
  | 'wipeCorners' | 'circleOut' | 'mosaic';

type TransitionSpec = {id: string; name: string; mode: TransitionMode};

const specs: readonly TransitionSpec[] = [
  {id: 'diamondWipe', name: 'Diamond Wipe', mode: 'diamond'},
  {id: 'diagonalWipe', name: 'Diagonal Wipe', mode: 'diagonal'},
  {id: 'irisWipe', name: 'Iris Wipe', mode: 'iris'},
  {id: 'cornerWipe', name: 'Corner Wipe', mode: 'corner'},
  {id: 'splitVertical', name: 'Vertical Split', mode: 'splitVertical'},
  {id: 'splitHorizontal', name: 'Horizontal Split', mode: 'splitHorizontal'},
  {id: 'shutterVertical', name: 'Vertical Shutter', mode: 'shutterVertical'},
  {id: 'shutterHorizontal', name: 'Horizontal Shutter', mode: 'shutterHorizontal'},
  {id: 'blindsVertical', name: 'Vertical Blinds', mode: 'blindsVertical'},
  {id: 'blindsHorizontal', name: 'Horizontal Blinds', mode: 'blindsHorizontal'},
  {id: 'clockWipe', name: 'Clock Wipe', mode: 'clock'},
  {id: 'crossWipe', name: 'Cross Wipe', mode: 'cross'},
  {id: 'hexagonWipe', name: 'Hexagon Wipe', mode: 'hexagon'},
  {id: 'starWipe', name: 'Star Wipe', mode: 'star'},
  {id: 'curtainWipe', name: 'Curtain Wipe', mode: 'curtain'},
  {id: 'zoomOut', name: 'Zoom Out Reveal', mode: 'zoomOut'},
  {id: 'rotateIn', name: 'Rotate In', mode: 'rotateIn'},
  {id: 'flipHorizontal', name: 'Horizontal Flip', mode: 'flipHorizontal'},
  {id: 'flipVertical', name: 'Vertical Flip', mode: 'flipVertical'},
  {id: 'dropIn', name: 'Drop In', mode: 'drop'},
  {id: 'riseIn', name: 'Rise In', mode: 'rise'},
  {id: 'cornerReveal', name: 'Four Corner Reveal', mode: 'wipeCorners'},
  {id: 'circleOut', name: 'Circle Out', mode: 'circleOut'},
  {id: 'mosaicWipe', name: 'Mosaic Wipe', mode: 'mosaic'},
];

const easingValues = [
  'linear', 'easeInQuad', 'easeOutQuad', 'easeInOutQuad',
  'easeInCubic', 'easeOutCubic', 'easeInOutCubic', 'easeInOutExpo',
  'easeOutExpo', 'easeInQuart', 'easeOutBack', 'easeInOutBack',
] as const;
const colorValues = [
  '#000000', '#ffffff', '#ff3344', '#12b886',
  '#4263eb', '#be4bdb', '#15aabf', '#fcc419',
] as const;
// Mild strength values preserve a visible middle transition instead of saturating by 25%.
const strengthValues = [0.85, 0.9, 1, 1.1, 1.25] as const;
const edgeValues = ['soft', 'clean', 'bold', 'feather'] as const;

function polygonFor(mode: TransitionMode, p: number, strength: number): string {
  const q = Math.min(100, Math.max(0, p * 100));
  const half = q / 2;
  if (q <= 0) {
    return 'inset(0 100% 0 0)';
  }
  if (q >= 100) {
    return 'inset(0)';
  }
  switch (mode) {
    case 'diamond': {
      const radius = q * Math.SQRT2 / 2;
      return `polygon(50% ${50 - radius}%, ${50 + radius}% 50%, 50% ${50 + radius}%, ${50 - radius}% 50%)`;
    }
    case 'diagonal':
      return `polygon(0 0, ${q}% 0, 0 ${q}%)`;
    case 'iris':
    case 'circleOut':
      return `circle(${q * 0.7}% at 50% 50%)`;
    case 'corner':
      return `inset(0 ${100 - q}% ${100 - q}% 0)`;
    case 'splitVertical':
      return `inset(0 ${50 - half}% 0 ${50 - half}%)`;
    case 'splitHorizontal':
      return `inset(${50 - half}% 0 ${50 - half}% 0)`;
    case 'shutterVertical':
      return `inset(0 ${100 - q}% 0 0)`;
    case 'shutterHorizontal':
      return `inset(0 0 ${100 - q}% 0)`;
    case 'clock':
      return `circle(${q * Math.SQRT2}% at 50% 50%)`;
    case 'cross':
      return `polygon(${50 - half}% 0, ${50 + half}% 0, ${50 + half}% ${50 - half}%, 100% ${50 - half}%, 100% ${50 + half}%, ${50 + half}% ${50 + half}%, ${50 + half}% 100%, ${50 - half}% 100%, ${50 - half}% ${50 + half}%, 0 ${50 + half}%, 0 ${50 - half}%, ${50 - half}% ${50 - half}%)`;
    case 'hexagon':
      return `polygon(50% ${50 - half}%, ${50 + half}% ${50 - half / 2}%, ${50 + half}% ${50 + half / 2}%, 50% ${50 + half}%, ${50 - half}% ${50 + half / 2}%, ${50 - half}% ${50 - half / 2}%)`;
    case 'star': {
      const points: string[] = [];
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = (i % 2 === 0 ? q * 0.71 : q * 0.29);
        points.push(`${50 + Math.cos(angle) * radius}% ${50 + Math.sin(angle) * radius}%`);
      }
      return `polygon(${points.join(', ')})`;
    }
    case 'curtain':
      return `inset(0 ${50 - half}% 0 ${50 - half}% round ${Math.max(0, 12 - strength * 3)}px)`;
    case 'wipeCorners':
      return `inset(${100 - q}% 0)`;
    case 'mosaic':
      return `inset(0 ${100 - q}% 0 0)`;
    default:
      return `inset(0 ${100 - q}% 0 0)`;
  }
}

function makeEngine(spec: TransitionSpec): Engine<SpecialTransitionParams> {
  return {
    id: spec.id,
    category: 'transitions',
    name: spec.name,
    params: {
      easing: {kind: 'choice', values: easingValues},
      color: {kind: 'choice', values: colorValues},
      strength: {kind: 'choice', values: strengthValues},
      edge: {kind: 'choice', values: edgeValues},
    },
    render: ({params, frame, durationInFrames, width, height, from, children}) => {
      const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
      const progress = getMotionProgress(params.easing, raw);
      const remain = 1 - progress;
      // Strength adjusts motion details only; it must not accelerate the mask to completion.
      const revealProgress = progress;
      const clip = polygonFor(spec.mode, revealProgress, params.strength);
      const blur = params.edge === 'soft' ? 0.5 : params.edge === 'bold' ? 1.5 : params.edge === 'feather' ? 3 : 0;
      let transform = 'none';
      if (spec.mode === 'zoomOut') {
        transform = `scale(${1 + remain * params.strength})`;
      } else if (spec.mode === 'rotateIn') {
        transform = `rotate(${remain * 360 * params.strength}deg) scale(${1 + remain * 0.25})`;
      } else if (spec.mode === 'flipHorizontal') {
        transform = `perspective(${Math.max(width, height)}px) rotateY(${remain * 180}deg)`;
      } else if (spec.mode === 'flipVertical') {
        transform = `perspective(${Math.max(width, height)}px) rotateX(${remain * 180}deg)`;
      } else if (spec.mode === 'drop') {
        transform = `translateY(${-remain * height}px)`;
      } else if (spec.mode === 'rise') {
        transform = `translateY(${remain * height}px)`;
      }
      const isTransform = ['zoomOut', 'rotateIn', 'flipHorizontal', 'flipVertical', 'drop', 'rise'].includes(spec.mode);
      const showStyle: React.CSSProperties = isTransform
        ? {transform, opacity: progress}
        : {clipPath: clip, filter: blur > 0 ? `blur(${blur}px)` : undefined};
      if (spec.mode === 'blindsVertical' || spec.mode === 'blindsHorizontal') {
        const slat = Math.max(0.1, revealProgress * 24);
        const axis = spec.mode === 'blindsVertical' ? 'to right' : 'to bottom';
        const mask = `repeating-linear-gradient(${axis}, #000 0 ${slat}px, transparent ${slat}px 24px)`;
        showStyle.clipPath = 'none';
        showStyle.opacity = progress;
        showStyle.maskImage = revealProgress >= 1 ? 'none' : mask;
        showStyle.WebkitMaskImage = revealProgress >= 1 ? 'none' : mask;
      } else if (spec.mode === 'clock') {
        const angle = revealProgress * 360;
        const mask = `conic-gradient(from -90deg, #000 ${angle}deg, transparent ${angle}deg)`;
        showStyle.clipPath = 'none';
        showStyle.maskImage = progress >= 1 ? 'none' : mask;
        showStyle.WebkitMaskImage = progress >= 1 ? 'none' : mask;
      }
      return (
        <AbsoluteFill>
          <AbsoluteFill>{from}</AbsoluteFill>
          {spec.mode === 'mosaic' && progress < 1 ? (
            <AbsoluteFill style={{backgroundColor: params.color, opacity: remain * 0.35}} />
          ) : null}
          <AbsoluteFill style={showStyle}>{children}</AbsoluteFill>
          {!isTransform && progress < 1 ? (
            <AbsoluteFill style={{clipPath: clip, backgroundColor: params.color, opacity: remain * 0.12}} />
          ) : null}
        </AbsoluteFill>
      );
    },
  };
}

export const specialTransitionEngines: Engine<SpecialTransitionParams>[] = specs.map(makeEngine);

/** Engine count guard for accidental spec removal during maintenance. */
export const SPECIAL_TRANSITION_ENGINE_COUNT = specialTransitionEngines.length;
