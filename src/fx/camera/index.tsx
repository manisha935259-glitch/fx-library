// src/fx/camera/index.tsx — Parametric camera moves for a single photo/clip child.
// Camera transforms use overscan computed from the viewport, pan, and tilt so empty edges stay covered.
import React from 'react';
import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill} from 'remotion';
import {MOTION_FONT_STACK} from '../motion';
import type {Engine} from '../core/types';

type Direction = 'left' | 'right' | 'up' | 'down';
type EaseName = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
export type CameraParams = {
  startScale: number;
  endScale: number;
  panDirection: Direction;
  panDistance: number;
  easing: EaseName;
  blurAmount: number;
  tiltAngle: number;
  perspective: number;
  shakeStrength: number;
  duration: number;
  caption: string;
};

type CameraMode =
  | 'kenBurns' | 'pushIn' | 'pullOut' | 'slowDrift' | 'handheld' | 'rackFocus'
  | 'blurZoom' | 'speedRampZoom' | 'whipPan' | 'tilt3D' | 'rotateIn3D'
  | 'perspectiveSlide' | 'parallaxLayers' | 'dollyZoom' | 'orbit' | 'dutchTilt'
  | 'verticalPan' | 'diagonalDrift' | 'snapZoom' | 'panAndFocus';
type CameraSpec = {id: string; name: string; mode: CameraMode};
type Vector = {x: number; y: number};

export const CAMERA_FONT_STACK = MOTION_FONT_STACK;
const directions: Record<Direction, Vector> = {
  left: {x: -1, y: 0}, right: {x: 1, y: 0}, up: {x: 0, y: -1}, down: {x: 0, y: 1},
};
const captions = ['Voyager 1', '1977', '24,000,000 km', 'भारत की अंतरिक्ष यात्रा'] as const;
const easingValues: readonly EaseName[] = ['linear', 'easeIn', 'easeOut', 'easeInOut'];

const specs: readonly CameraSpec[] = [
  {id: 'kenBurns', name: 'Documentary Ken Burns', mode: 'kenBurns'},
  {id: 'pushIn', name: 'Push In', mode: 'pushIn'},
  {id: 'pullOut', name: 'Pull Out', mode: 'pullOut'},
  {id: 'slowDrift', name: 'Slow Drift', mode: 'slowDrift'},
  {id: 'handheld', name: 'Handheld Shake', mode: 'handheld'},
  {id: 'rackFocus', name: 'Rack Focus', mode: 'rackFocus'},
  {id: 'blurZoom', name: 'Blur Zoom', mode: 'blurZoom'},
  {id: 'speedRampZoom', name: 'Speed-Ramp Zoom', mode: 'speedRampZoom'},
  {id: 'whipPan', name: 'Whip Pan with Blur', mode: 'whipPan'},
  {id: 'tilt3D', name: '3D Tilt', mode: 'tilt3D'},
  {id: 'rotateIn3D', name: '3D Rotate In', mode: 'rotateIn3D'},
  {id: 'perspectiveSlide', name: 'Perspective Slide', mode: 'perspectiveSlide'},
  {id: 'parallaxLayers', name: 'Layered Parallax', mode: 'parallaxLayers'},
  {id: 'dollyZoom', name: 'Dolly Zoom', mode: 'dollyZoom'},
  {id: 'orbit', name: 'Orbit Around Centre', mode: 'orbit'},
  {id: 'dutchTilt', name: 'Dutch Tilt', mode: 'dutchTilt'},
  {id: 'verticalPan', name: 'Vertical Pan', mode: 'verticalPan'},
  {id: 'diagonalDrift', name: 'Diagonal Drift', mode: 'diagonalDrift'},
  {id: 'snapZoom', name: 'Snap Zoom', mode: 'snapZoom'},
  {id: 'panAndFocus', name: 'Pan and Focus', mode: 'panAndFocus'},
];

const cameraParamSchema = {
  startScale: {kind: 'choice', values: [1.36, 1.45]},
  endScale: {kind: 'choice', values: [1.45, 1.58]},
  panDirection: {kind: 'choice', values: ['left', 'right', 'up', 'down']},
  panDistance: {kind: 'choice', values: [0.025, 0.055]},
  easing: {kind: 'choice', values: easingValues},
  blurAmount: {kind: 'choice', values: [0, 10]},
  tiltAngle: {kind: 'choice', values: [2, 4]},
  perspective: {kind: 'choice', values: [900, 1400]},
  shakeStrength: {kind: 'choice', values: [2, 5]},
  duration: {kind: 'choice', values: [90, 120]},
  caption: {kind: 'choice', values: captions},
} as const;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function ease(name: EaseName, value: number): number {
  const t = clamp01(value);
  switch (name) {
    case 'easeIn': return t * t;
    case 'easeOut': return 1 - (1 - t) * (1 - t);
    case 'easeInOut': return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case 'linear': return t;
  }
}

function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

function requiredCoverScale(width: number, height: number, angleDegrees: number, x: number, y: number): number {
  const radians = Math.abs(angleDegrees) * Math.PI / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  const panX = Math.abs(x) / Math.max(1, width);
  const panY = Math.abs(y) / Math.max(1, height);
  const horizontal = cosine + sine * height / width + 2 * panX;
  const vertical = cosine + sine * width / height + 2 * panY;
  // A small reserve handles perspective foreshortening and subpixel edges.
  return Math.max(horizontal, vertical) * 1.08 + 0.05;
}

function captionStyle(width: number, height: number, caption: string): CSSProperties {
  const maxHeight = height * 0.25;
  const horizontalPadding = Math.max(16, width * 0.018);
  const verticalPadding = Math.max(12, height * 0.012);
  const contentWidth = width * 0.86 - horizontalPadding * 2;
  const contentHeight = maxHeight - verticalPadding * 2;
  const characters = Math.max(1, Array.from(caption).length);
  const averageGlyphEm = 0.62;
  const heightFit = Math.sqrt(contentHeight * contentWidth / (characters * averageGlyphEm * 1.12));
  const fontSize = Math.max(18, Math.min(48, width * 0.038, heightFit));
  return {
    position: 'absolute', left: width * 0.07, bottom: height * 0.07,
    width: width * 0.86, maxWidth: width * 0.86, maxHeight,
    boxSizing: 'border-box', padding: `${verticalPadding}px ${horizontalPadding}px`,
    borderRadius: 14, background: 'rgba(8, 14, 28, 0.8)', color: '#fff',
    fontFamily: CAMERA_FONT_STACK, fontWeight: 750, fontSize, lineHeight: 1.12,
    whiteSpace: 'pre-line', overflow: 'hidden', overflowWrap: 'anywhere', wordBreak: 'break-word',
  };
}

function renderCamera(
  mode: CameraMode,
  params: CameraParams,
  frame: number,
  durationInFrames: number,
  width: number,
  height: number,
  children?: ReactNode,
): React.ReactNode {
  const effectiveDuration = Math.max(1, durationInFrames * params.duration / 101);
  const progress = clamp01(frame / Math.max(1, effectiveDuration - 1));
  let eased = ease(params.easing, progress);
  if (mode === 'speedRampZoom') eased = eased * eased;
  if (mode === 'snapZoom') eased = Math.round(eased * 5) / 5;
  const direction = directions[params.panDirection];
  let directionX = direction.x;
  let directionY = direction.y;
  if (mode === 'diagonalDrift' || mode === 'parallaxLayers') {
    const magnitude = Math.SQRT1_2;
    directionX = directionX === 0 ? magnitude : directionX * magnitude;
    directionY = directionY === 0 ? magnitude : directionY * magnitude;
  }
  if (mode === 'verticalPan') {
    directionX = 0;
    directionY = direction.y === 0 ? 1 : direction.y;
  }
  let scale = lerp(params.startScale, params.endScale, eased);
  if (mode === 'pullOut' || mode === 'dollyZoom') scale = lerp(params.endScale, params.startScale, eased);
  if (mode === 'slowDrift') scale = params.startScale;
  if (mode === 'snapZoom') scale = params.startScale + (params.endScale - params.startScale) * eased;
  let translateX = directionX * width * params.panDistance * eased;
  let translateY = directionY * height * params.panDistance * eased;
  let rotateX = 0;
  let rotateY = 0;
  let rotateZ = 0;
  let blur = params.blurAmount * 0.25;
  const phase = progress * Math.PI * 2 * (params.duration / 30);

  switch (mode) {
    case 'kenBurns':
    case 'pushIn':
    case 'pullOut':
      break;
    case 'slowDrift':
      translateX = directionX * width * params.panDistance * Math.sin(progress * Math.PI / 2);
      translateY = directionY * height * params.panDistance * Math.sin(progress * Math.PI / 2);
      break;
    case 'handheld':
      translateX += Math.sin(phase * 1.7) * params.shakeStrength;
      translateY += Math.cos(phase * 1.31) * params.shakeStrength;
      rotateZ = Math.sin(phase * 1.1) * params.tiltAngle * 0.18;
      break;
    case 'rackFocus':
      blur = params.blurAmount * (1 - Math.abs(progress * 2 - 1));
      break;
    case 'blurZoom':
      blur = params.blurAmount * Math.sin(progress * Math.PI) * 0.8;
      break;
    case 'speedRampZoom':
      blur = params.blurAmount * (1 - eased) * 0.35;
      break;
    case 'whipPan':
      translateX = directionX * width * params.panDistance * (1 - eased);
      translateY = directionY * height * params.panDistance * (1 - eased);
      blur = params.blurAmount * Math.sin(progress * Math.PI) * 1.4;
      break;
    case 'tilt3D':
      rotateX = params.tiltAngle * directionY * eased;
      rotateY = -params.tiltAngle * directionX * eased;
      break;
    case 'rotateIn3D':
      rotateY = directionX === 0 ? params.tiltAngle * (1 - eased) : directionX * params.tiltAngle * (1 - eased);
      rotateX = directionY * params.tiltAngle * (1 - eased) * 0.5;
      break;
    case 'perspectiveSlide':
      rotateY = -directionX * params.tiltAngle * 1.6 * (1 - eased);
      rotateX = directionY * params.tiltAngle * (1 - eased);
      break;
    case 'parallaxLayers':
      break;
    case 'dollyZoom':
      rotateY = directionX * params.tiltAngle * (1 - eased);
      blur = params.blurAmount * Math.abs(progress - 0.5) * 0.22;
      break;
    case 'orbit':
      rotateZ = lerp(-params.tiltAngle, params.tiltAngle, eased);
      break;
    case 'dutchTilt':
      rotateZ = directionX === 0 ? params.tiltAngle * Math.sin(progress * Math.PI) : directionX * params.tiltAngle * (0.25 + eased * 0.75);
      break;
    case 'verticalPan':
    case 'diagonalDrift':
      break;
    case 'snapZoom':
      blur = eased < 1 ? params.blurAmount * 0.2 : 0;
      break;
    case 'panAndFocus':
      blur = params.blurAmount * (1 - eased) * 0.5;
      break;
  }

  const angleForCover = Math.abs(rotateX) + Math.abs(rotateY) + Math.abs(rotateZ);
  const requiredScale = requiredCoverScale(width, height, angleForCover, translateX, translateY);
  const safeScale = Math.max(scale, requiredScale);
  const coverageMargin = safeScale - requiredScale;
  const transform = `perspective(${params.perspective}px) translate3d(${translateX}px, ${translateY}px, 0) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg) scale(${safeScale})`;
  const commonImageStyle: CSSProperties = {
    position: 'absolute', inset: 0, width: '100%', height: '100%',
    transformOrigin: 'center center', backfaceVisibility: 'hidden',
    transform, filter: blur > 0 ? `blur(${blur}px)` : undefined,
    willChange: 'transform, filter', overflow: 'hidden',
  };
  const layers = mode === 'parallaxLayers'
    ? [
        {clip: 'inset(0 0 65% 0)', x: -translateX * 0.18, y: -translateY * 0.18, opacity: 0.88},
        {clip: 'inset(32% 0 32% 0)', x: translateX * 0.1, y: translateY * 0.1, opacity: 0.95},
        {clip: 'inset(65% 0 0 0)', x: translateX * 0.24, y: translateY * 0.24, opacity: 1},
      ]
    : [];
  return (
    <AbsoluteFill
      data-camera-root={mode}
      data-camera-shape-count={mode === 'parallaxLayers' ? 3 : 1}
      data-camera-coverage-margin={coverageMargin.toFixed(4)}
      data-camera-required-scale={requiredScale.toFixed(4)}
      data-camera-scale={safeScale.toFixed(4)}
      style={{backgroundColor: 'transparent', overflow: 'hidden', isolation: 'isolate'}}
    >
      {mode === 'parallaxLayers' ? layers.map((layer, index) => (
        <div key={`layer-${index}`} style={{...commonImageStyle, clipPath: layer.clip, opacity: layer.opacity, transform: `perspective(${params.perspective}px) translate3d(${translateX + layer.x}px, ${translateY + layer.y}px, 0) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg) scale(${safeScale})`}}>{children}</div>
      )) : <div data-camera-picture="true" style={commonImageStyle}>{children}</div>}
      <div data-camera-text="true" data-camera-caption="true" style={captionStyle(width, height, params.caption)}>{params.caption}</div>
    </AbsoluteFill>
  );
}

function makeCameraEngine(spec: CameraSpec): Engine<CameraParams> {
  return {
    id: spec.id,
    category: 'camera',
    name: spec.name,
    params: cameraParamSchema,
    render: ({params, frame, durationInFrames, width, height, children}) =>
      renderCamera(spec.mode, params, frame, durationInFrames, width, height, children),
  };
}

export const cameraEngines: Engine<CameraParams>[] = specs.map(makeCameraEngine);
export const CAMERA_ENGINE_COUNT = cameraEngines.length;
