// src/fx/sequence/index.tsx — Continuous, caller-driven roadmap and timeline engines.
// Layout is CSS transforms + SVG connectors only; content always comes from EngineRenderProps.items.
import React from 'react';
import {AbsoluteFill, Img} from 'remotion';
import type {Engine, ParamDef, SequenceItem} from '../core/types';
import {applyEasing} from '../core/easing';
import {MOTION_FONT_STACK} from '../motion';
import type {Params} from '../core/types';
import {getEngine, getVariant} from '../core/registry';

type EaseName = 'linear' | 'easeInOutCubic' | 'easeOutSine' | 'easeInOutSine';
type Direction = 'forward' | 'backward';
type ConnectorStyle = 'line' | 'dots' | 'arrow' | 'dashedRoad' | 'numberedNodes';
export type SequenceLayoutName =
  | 'straightHorizontal' | 'verticalStrip' | 'sCurve' | 'zigzagRoadmap' | 'staircaseUp'
  | 'spiralPath' | 'carousel3D' | 'tunnelTrack' | 'filmstrip' | 'stackedCards'
  | 'parallaxStrip' | 'circularOrbit' | 'diagonalRoadmap' | 'waveTrack' | 'radialTimeline'
  | 'offsetArc' | 'squareCircuit';

export type SequenceParams = Params & {
  itemCount: number;
  gap: number;
  travelSpeed: number;
  pauseTime: number;
  easing: EaseName;
  direction: Direction;
  connectorStyle: ConnectorStyle;
  activeScale: number;
  inactiveDim: number;
  inactiveBlur: number;
  itemSize: number;
  itemEnter?: string;
  itemHighlight?: string;
  connectorDraw?: boolean;
  tilt?: number;
  perspective?: number;
};

type Point = {x: number; y: number; z: number};
type SequenceEngineSpec = {id: SequenceLayoutName; name: string; layout: SequenceLayoutName; threeD?: boolean; style?: 'film' | 'stack' | 'parallax' | 'tunnel'};
type SequenceRenderState = {
  segmentIndex: number;
  position: number;
  activeIndex: number;
  easedProgress: number;
  isPaused: boolean;
  segmentFrameCount: number;
  revealProgress: number;
};

const MIN_TRAVEL_SHARE = 0.4;
const MAX_PAUSE_SHARE = 1 - MIN_TRAVEL_SHARE;

const SEQUENCE_PARAM_SCHEMA: Record<string, ParamDef> = {
  itemCount: {kind: 'range', min: 3, max: 30, step: 1},
  gap: {kind: 'choice', values: [1.1, 1.5]},
  travelSpeed: {kind: 'choice', values: [0.5, 0.8, 1.15, 1.5]},
  pauseTime: {kind: 'choice', values: [0.08, 0.18, 0.5, 1, 1.5]},
  itemEnter: {kind: 'choice', values: ['none', 'circleMask-00000']},
  itemHighlight: {kind: 'choice', values: ['none', 'highlightBox-00000']},
  connectorDraw: {kind: 'choice', values: [false, true]},
  easing: {kind: 'choice', values: ['linear', 'easeInOutCubic', 'easeOutSine', 'easeInOutSine']},
  direction: {kind: 'choice', values: ['forward', 'backward']},
  connectorStyle: {kind: 'choice', values: ['line', 'dots', 'arrow', 'dashedRoad', 'numberedNodes']},
  activeScale: {kind: 'choice', values: [1.25, 1.45]},
  inactiveDim: {kind: 'choice', values: [0.3, 0.55]},
  inactiveBlur: {kind: 'choice', values: [0, 2]},
  itemSize: {kind: 'choice', values: [0.85, 1]},
};

const SPECS: readonly SequenceEngineSpec[] = [
  {id: 'straightHorizontal', name: 'Straight Horizontal Timeline', layout: 'straightHorizontal'},
  {id: 'verticalStrip', name: 'Vertical Milestone Strip', layout: 'verticalStrip'},
  {id: 'sCurve', name: 'S-Curve Roadmap', layout: 'sCurve'},
  {id: 'zigzagRoadmap', name: 'Zigzag Roadmap', layout: 'zigzagRoadmap'},
  {id: 'staircaseUp', name: 'Ascending Staircase', layout: 'staircaseUp'},
  {id: 'spiralPath', name: 'Expanding Spiral', layout: 'spiralPath'},
  {id: 'carousel3D', name: '3D Carousel Track', layout: 'carousel3D', threeD: true},
  {id: 'tunnelTrack', name: 'Perspective Tunnel', layout: 'tunnelTrack', threeD: true, style: 'tunnel'},
  {id: 'filmstrip', name: 'Cinematic Filmstrip', layout: 'filmstrip', style: 'film'},
  {id: 'stackedCards', name: 'Sliding Stacked Cards', layout: 'stackedCards', style: 'stack'},
  {id: 'parallaxStrip', name: 'Parallax Layer Strip', layout: 'parallaxStrip', style: 'parallax'},
  {id: 'circularOrbit', name: 'Circular Orbit Timeline', layout: 'circularOrbit'},
  {id: 'diagonalRoadmap', name: 'Diagonal Roadmap', layout: 'diagonalRoadmap'},
  {id: 'waveTrack', name: 'Wave-Shaped Track', layout: 'waveTrack'},
  {id: 'radialTimeline', name: 'Radial Timeline', layout: 'radialTimeline'},
  {id: 'offsetArc', name: 'Offset Arc Track', layout: 'offsetArc'},
  {id: 'squareCircuit', name: 'Square Circuit Roadmap', layout: 'squareCircuit'},
];

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easingValue(name: EaseName, value: number): number {
  return applyEasing(name, clamp01(value));
}

export function getSequenceLayoutPoints(layout: SequenceLayoutName, count: number, step: number): Point[] {
  const n = Math.max(1, Math.floor(count));
  const safeStep = Math.max(1, step);
  const ringRadius = safeStep / Math.max(0.2, 2 * Math.sin(Math.PI / Math.max(3, n)));
  return Array.from({length: n}, (_, index) => {
    const t = n <= 1 ? 0 : index / (n - 1);
    switch (layout) {
      case 'straightHorizontal':
      case 'filmstrip':
      case 'parallaxStrip':
        return {x: index * safeStep, y: layout === 'parallaxStrip' ? Math.sin(index * 0.55) * safeStep * 0.12 : 0, z: 0};
      case 'verticalStrip':
        return {x: 0, y: index * safeStep, z: 0};
      case 'sCurve':
        return {x: index * safeStep, y: Math.sin(t * Math.PI * 2) * safeStep * 0.85, z: 0};
      case 'zigzagRoadmap':
        return {x: index * safeStep, y: (index % 2 === 0 ? -1 : 1) * safeStep * 0.65, z: 0};
      case 'staircaseUp':
        return {x: index * safeStep, y: -index * safeStep * 0.68, z: 0};
      case 'spiralPath': {
        const angle = index * 0.88;
        const radius = safeStep * (1.2 + index * 0.54);
        return {x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: 0};
      }
      case 'carousel3D': {
        const angle = (index / n) * Math.PI * 2 - Math.PI / 2;
        const carouselRadius = ringRadius * 1.3;
        return {x: Math.cos(angle) * carouselRadius, y: Math.sin(angle) * carouselRadius, z: Math.sin(angle) * safeStep * 0.55};
      }
      case 'tunnelTrack':
        return {x: index * safeStep, y: Math.sin(index * 0.34) * safeStep * 0.1, z: Math.sin(t * Math.PI) * safeStep * 0.9};
      case 'stackedCards':
        return {x: index * safeStep, y: (index % 2 === 0 ? -1 : 1) * safeStep * 0.24, z: index * 2};
      case 'circularOrbit': {
        const angle = (index / n) * Math.PI * 2 - Math.PI / 2;
        const orbitRadius = ringRadius * 1.3;
        return {x: Math.cos(angle) * orbitRadius, y: Math.sin(angle) * orbitRadius, z: 0};
      }
      case 'radialTimeline': {
        const angle = (index / n) * Math.PI * 2 - Math.PI / 2;
        const radius = ringRadius * 1.75 * (index % 2 === 0 ? 0.72 : 1.28);
        return {x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: 0};
      }
      case 'diagonalRoadmap':
        return {x: index * safeStep, y: index * safeStep * 0.58, z: 0};
      case 'waveTrack':
        return {x: index * safeStep, y: Math.sin(index * 0.78) * safeStep * 0.62, z: 0};
      case 'offsetArc': {
        const angle = -Math.PI * 0.42 + t * Math.PI * 0.84;
        return {x: Math.cos(angle) * safeStep * n * 0.32, y: Math.sin(angle) * safeStep * n * 0.32, z: 0};
      }
      case 'squareCircuit': {
        const perimeter = safeStep * n;
        const sideLength = perimeter / 4;
        const distanceAlong = (index / n) * perimeter;
        const side = Math.min(3, Math.floor(distanceAlong / sideLength));
        const local = (distanceAlong - side * sideLength) / sideLength;
        const half = sideLength / 2;
        if (side === 0) return {x: local * sideLength - half, y: -half, z: 0};
        if (side === 1) return {x: half, y: local * sideLength - half, z: 0};
        if (side === 2) return {x: half - local * sideLength, y: half, z: 0};
        return {x: -half, y: half - local * sideLength, z: 0};
      }
    }
  });
}

export function sequenceFrameState(frame: number, durationInFrames: number, itemCount: number, params: Pick<SequenceParams, 'pauseTime' | 'travelSpeed' | 'easing' | 'direction'>): SequenceRenderState {
  const totalItems = Math.max(1, Math.floor(itemCount));
  const segmentCount = Math.max(1, totalItems - 1);
  const timelineFrames = Math.max(1, durationInFrames - 1);
  const segmentFrameCount = timelineFrames / segmentCount;
  const timelineFrame = clamp01(frame / timelineFrames) * timelineFrames;
  const segmentIndex = Math.min(segmentCount - 1, Math.floor(timelineFrame / segmentFrameCount));
  const localProgress = segmentCount === 0 ? 1 : clamp01((timelineFrame - segmentIndex * segmentFrameCount) / segmentFrameCount);
  const desiredPauseFrames = params.pauseTime * 30 / Math.max(0.1, params.travelSpeed);
  const pauseFrames = Math.min(desiredPauseFrames, segmentFrameCount * MAX_PAUSE_SHARE);
  const pauseFraction = Math.min(MAX_PAUSE_SHARE, pauseFrames / segmentFrameCount);
  const isPaused = localProgress <= pauseFraction && timelineFrame < timelineFrames;
  const travelProgress = pauseFraction >= 1 ? 1 : clamp01((localProgress - pauseFraction) / (1 - pauseFraction));
  const easedProgress = easingValue(params.easing, travelProgress);
  const forwardPosition = segmentIndex + easedProgress;
  const position = params.direction === 'backward' ? totalItems - 1 - forwardPosition : forwardPosition;
  const activeIndex = Math.max(0, Math.min(totalItems - 1, Math.round(position)));
  return {segmentIndex, position, activeIndex, easedProgress, isPaused, segmentFrameCount, revealProgress: isPaused && pauseFraction > 0 ? clamp01(localProgress / pauseFraction) : 1};
}

function connectorPath(points: readonly Point[], closed: boolean, extension: number): {d: string; start: Point; end: Point} {
  const first = points[0] ?? {x: 0, y: 0, z: 0};
  const second = points[1] ?? {x: 1, y: 0, z: 0};
  const last = points[points.length - 1] ?? first;
  const prior = points[points.length - 2] ?? last;
  const startLength = Math.hypot(second.x - first.x, second.y - first.y) || 1;
  const endLength = Math.hypot(last.x - prior.x, last.y - prior.y) || 1;
  const start = closed ? first : {x: first.x - ((second.x - first.x) / startLength) * extension, y: first.y - ((second.y - first.y) / startLength) * extension, z: 0};
  const end = closed ? last : {x: last.x + ((last.x - prior.x) / endLength) * extension, y: last.y + ((last.y - prior.y) / endLength) * extension, z: 0};
  const coordinates = [start, ...points, ...(!closed ? [end] : [])];
  const d = `M ${coordinates.map((point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' L ')}${closed ? ' Z' : ''}`;
  return {d, start, end};
}

function renderConnector(points: readonly Point[], style: ConnectorStyle, closed: boolean, extension: number, worldWidth: number, worldHeight: number, drawProgress = 1): React.ReactNode {
  const {d} = connectorPath(points, closed, extension);
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <svg aria-hidden="true" style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none'}} viewBox={`0 0 ${worldWidth} ${worldHeight}`} preserveAspectRatio="none">
      <defs>
        <marker id="sequence-arrow" markerWidth="12" markerHeight="12" refX="9" refY="6" orient="auto">
          <path d="M 0 0 L 12 6 L 0 12 z" fill="#f8fafc" />
        </marker>
      </defs>
      {style === 'dashedRoad' && <path d={d} pathLength={1} fill="none" stroke="#020617" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={drawProgress < 1 ? `${drawProgress} 1` : undefined} />}
      {style !== 'dots' && style !== 'numberedNodes' && (
        <path
          d={d}
          pathLength={1}
          fill="none"
          stroke={style === 'dashedRoad' ? '#f8fafc' : '#94a3b8'}
          strokeWidth={style === 'dashedRoad' ? 4 : 8}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={drawProgress < 1 ? `${drawProgress} 1` : style === 'dashedRoad' ? '16 12' : undefined}
          markerEnd={style === 'arrow' && !closed && drawProgress >= 1 ? 'url(#sequence-arrow)' : undefined}
        />
      )}
      {(style === 'dots' || style === 'numberedNodes') && points.slice(0, Math.max(1, Math.ceil(points.length * drawProgress))).map((point, index) => (
        <g key={`connector-node-${index}`}>
          <circle cx={point.x} cy={point.y} r={style === 'dots' ? 12 : 16} fill={index === 0 || index === points.length - 1 ? '#f8fafc' : '#38bdf8'} stroke="#0f172a" strokeWidth="4" />
          {style === 'numberedNodes' && <text x={point.x} y={point.y + 6} textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="900">{index + 1}</text>}
        </g>
      ))}
      {style === 'arrow' && first && !closed && <circle cx={first.x} cy={first.y} r="6" fill="#f8fafc" />}
      {style === 'arrow' && last && closed && <circle cx={last.x} cy={last.y} r="6" fill="#f8fafc" />}
    </svg>
  );
}

const SequenceItemCard: React.FC<{
  item: SequenceItem;
  order: number;
  active: boolean;
  styleName?: SequenceEngineSpec['style'];
  cardWidth: number;
  cardHeight: number;
  opacity: number;
  blur: number;
  activeScale: number;
  x: number;
  y: number;
  z: number;
  tilt: number;
  revealProgress: number;
}> = ({item, order, active, styleName, cardWidth, cardHeight, opacity, blur, activeScale, x, y, z, tilt, revealProgress}) => {
  const color = item.color ?? '#2563eb';
  const cardTransform = `translate3d(0, 0, ${z}px) rotateY(${tilt}deg) scale(${active ? activeScale : 1})`;
  const photoBackground = item.imageUrl ? undefined : `linear-gradient(145deg, ${color}, #0f172a 140%)`;
  const titleWords = item.title.trim().split(/\s+/u).filter(Boolean);
  const title = titleWords.map((word, index) => {
    const wordProgress = active ? clamp01(revealProgress * titleWords.length - index) : 1;
    return <React.Fragment key={`${item.id}-word-${index}`}><span data-sequence-word-index={index} style={{opacity: wordProgress, display: 'inline-block'}}>{word}</span>{index < titleWords.length - 1 ? ' ' : ''}</React.Fragment>;
  });
  return (
    <article
      data-sequence-item={item.id}
      data-sequence-order={order + 1}
      data-sequence-active={active ? 'true' : 'false'}
      style={{
        position: 'absolute', left: x - cardWidth / 2, top: y - cardHeight / 2,
        width: cardWidth, height: cardHeight, boxSizing: 'border-box', overflow: 'hidden',
        borderRadius: styleName === 'film' ? 8 : 18,
        border: styleName === 'film' ? '10px solid #f8fafc' : '2px solid rgba(255,255,255,0.45)',
        background: photoBackground ?? '#0f172a', color: '#fff',
        boxShadow: active ? '0 20px 50px rgba(0,0,0,0.55)' : '0 12px 28px rgba(0,0,0,0.35)',
        opacity, filter: blur > 0 ? `blur(${blur}px)` : undefined,
        transform: cardTransform, transformOrigin: 'center center',
        zIndex: active ? 20 : Math.max(1, 10 - Math.round(Math.abs(order) * 0.1)),
        backfaceVisibility: 'hidden',
      }}
    >
      {styleName === 'film' && <div style={{position: 'absolute', left: 7, right: 7, top: 4, height: 7, background: 'repeating-linear-gradient(90deg,#0f172a 0 10px,transparent 10px 21px)'}} />}
      {item.imageUrl ? <Img src={item.imageUrl} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.55}} /> : (
        <div style={{position: 'absolute', inset: 0, background: `radial-gradient(circle at 75% 25%, ${color} 0 9%, transparent 10%), linear-gradient(145deg, ${color} 0%, #0f172a 110%)`}} />
      )}
      <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(15,23,42,0.02),rgba(15,23,42,0.86))'}} />
      <div style={{position: 'absolute', left: 12, top: 11, minWidth: 30, height: 30, padding: '0 8px', borderRadius: 20, background: '#f8fafc', color: '#0f172a', fontSize: 15, lineHeight: '30px', textAlign: 'center', fontWeight: 900}}>{String(order + 1).padStart(2, '0')}</div>
      <div style={{position: 'absolute', left: 15, right: 15, bottom: 14, textAlign: 'left'}}>
        <div data-sequence-text="true" data-sequence-word-animation="word" style={{fontSize: item.kind === 'number' ? 21 : 22, lineHeight: 1.12, fontWeight: 900, maxHeight: 52, overflow: 'hidden', overflowWrap: 'anywhere', wordBreak: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical'}}>{title}</div>
        {item.detail && <div data-sequence-text="true" style={{marginTop: 5, fontSize: 13, lineHeight: 1.2, fontWeight: 650, maxHeight: 30, overflow: 'hidden', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', color: '#e2e8f0'}}>{item.detail}</div>}
      </div>
      {styleName === 'film' && <div style={{position: 'absolute', left: 7, right: 7, bottom: 4, height: 7, background: 'repeating-linear-gradient(90deg,#0f172a 0 10px,transparent 10px 21px)'}} />}
    </article>
  );
};

function SequenceTrack({
  spec,
  params,
  frame,
  durationInFrames,
  width,
  height,
  items,
}: {
  spec: SequenceEngineSpec;
  params: SequenceParams;
  frame: number;
  durationInFrames: number;
  width: number;
  height: number;
  items: readonly SequenceItem[];
}): React.ReactElement {
  const itemCount = Math.max(1, Math.min(items.length, Math.round(params.itemCount)));
  const originalItems = items.slice(0, itemCount);
  const displayItems = params.direction === 'backward' ? [...originalItems].reverse() : originalItems;
  const step = Math.max(500, 375 * params.gap);
  const rawPoints = getSequenceLayoutPoints(spec.layout, itemCount, step);
  const extension = Math.max(width, height) * 1.5;
  const closed = spec.layout === 'carousel3D' || spec.layout === 'circularOrbit' || spec.layout === 'radialTimeline' || spec.layout === 'squareCircuit';
  const rawMinX = Math.min(...rawPoints.map((point) => point.x)) - extension - 240;
  const rawMaxX = Math.max(...rawPoints.map((point) => point.x)) + extension + 240;
  const rawMinY = Math.min(...rawPoints.map((point) => point.y)) - extension - 200;
  const rawMaxY = Math.max(...rawPoints.map((point) => point.y)) + extension + 200;
  const points = rawPoints.map((point) => ({x: point.x - rawMinX, y: point.y - rawMinY, z: point.z}));
  const worldWidth = rawMaxX - rawMinX;
  const worldHeight = rawMaxY - rawMinY;
  const connectorExtension = Math.max(width, height) * 1.35;
  const pathPoints = points.map((point) => ({x: point.x, y: point.y, z: point.z}));
  const state = sequenceFrameState(frame, durationInFrames, itemCount, params);
  const connectorProgress = params.connectorDraw
    ? (params.direction === 'backward' ? itemCount - 1 - state.position : state.position) / Math.max(1, itemCount - 1)
    : 1;
  const connector = renderConnector(pathPoints, params.connectorStyle, closed, connectorExtension, worldWidth, worldHeight, clamp01(connectorProgress));
  const leftIndex = Math.min(itemCount - 1, Math.floor(state.position));
  const rightIndex = Math.min(itemCount - 1, leftIndex + 1);
  const fraction = Math.max(0, Math.min(1, state.position - leftIndex));
  const leftPoint = points[leftIndex] ?? points[0] ?? {x: 0, y: 0, z: 0};
  const rightPoint = points[rightIndex] ?? leftPoint;
  const cameraX = leftPoint.x + (rightPoint.x - leftPoint.x) * fraction;
  const cameraY = leftPoint.y + (rightPoint.y - leftPoint.y) * fraction;
  const cameraZ = leftPoint.z + (rightPoint.z - leftPoint.z) * fraction;
  const cameraLeft = width / 2 - cameraX;
  const cameraTop = height / 2 - cameraY;
  const compactTrack = spec.layout === 'squareCircuit';
  const offsetArcTrack = spec.layout === 'offsetArc';
  const cardWidth = (compactTrack ? 135 : offsetArcTrack ? 160 : 210) * params.itemSize;
  const cardHeight = (compactTrack ? 115 : offsetArcTrack ? 100 : 160) * params.itemSize;
  const activeItem = displayItems[state.activeIndex];
  const tilt = params.tilt ?? 0;
  const perspective = params.perspective ?? 1200;

  return (
    <AbsoluteFill
      data-sequence-root={spec.layout}
      data-sequence-shape-count={itemCount}
      data-sequence-active-index={state.activeIndex}
      data-sequence-active-item={activeItem?.id ?? 'none'}
      data-sequence-centered="true"
      data-sequence-paused={state.isPaused ? 'true' : 'false'}
      data-sequence-position={state.position.toFixed(4)}
      data-sequence-travel-easing={params.easing}
      data-sequence-segment-frames={state.segmentFrameCount.toFixed(4)}
      data-sequence-connector-continues-start="true"
      data-sequence-connector-continues-end="true"
      data-sequence-camera-z={cameraZ.toFixed(2)}
      style={{backgroundColor: '#08111f', overflow: 'hidden', isolation: 'isolate', perspective: `${perspective}px`, fontFamily: MOTION_FONT_STACK}}
    >
      <div aria-hidden="true" style={{position: 'absolute', inset: 0, opacity: spec.style === 'parallax' ? 0.28 : 0.12, backgroundImage: 'linear-gradient(rgba(148,163,184,0.22) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,0.22) 1px,transparent 1px)', backgroundSize: '48px 48px', transform: `translate3d(${-(cameraX % 48) * 0.25}px,${-(cameraY % 48) * 0.25}px,0)`}} />
      <div style={{position: 'absolute', left: cameraLeft, top: cameraTop, width: worldWidth, height: worldHeight, transform: `translate3d(0,0,${-cameraZ}px)`, transformStyle: 'preserve-3d'}}>
        {connector}
        {points.map((point, index) => {
          const item = displayItems[index];
          if (!item) return null;
          const distance = Math.abs(index - state.position);
          const isActive = index === state.activeIndex;
          const opacity = isActive ? 1 : Math.max(0.32, 1 - params.inactiveDim * Math.min(1, distance / 2));
          const blur = isActive ? 0 : params.inactiveBlur * Math.min(1, distance / 2);
          const stackOffset = spec.style === 'stack' && !isActive ? (index % 2 === 0 ? 1 : -1) * 8 : 0;
          const tunnelTilt = spec.style === 'tunnel' ? Math.max(-10, Math.min(10, (index - state.position) * 0.8)) : 0;
          let card: React.ReactNode = (
            <SequenceItemCard
              item={item}
              order={index}
              active={isActive}
              styleName={spec.style}
              cardWidth={cardWidth}
              cardHeight={cardHeight}
              opacity={opacity}
              blur={blur}
              activeScale={params.activeScale}
              x={cardWidth / 2}
              y={cardHeight / 2}
              z={point.z}
              tilt={tilt + tunnelTilt}
              revealProgress={state.revealProgress}
            />
          );
          if (isActive && params.itemEnter && params.itemEnter !== 'none') {
            const enterVariant = getVariant(params.itemEnter);
            const enterEngine = getEngine(enterVariant.engineId);
            if (!enterEngine || enterEngine.category !== 'masks') throw new Error(`itemEnter must reference a registered mask: ${params.itemEnter}`);
            card = enterEngine.render({params: enterVariant.params, frame: Math.round(state.revealProgress * 100), durationInFrames: 101, width: cardWidth, height: cardHeight, children: card});
          }
          if (isActive && params.itemHighlight && params.itemHighlight !== 'none') {
            const highlightVariant = getVariant(params.itemHighlight);
            const highlightEngine = getEngine(highlightVariant.engineId);
            if (!highlightEngine || highlightEngine.category !== 'motion') throw new Error(`itemHighlight must reference registered motion graphics: ${params.itemHighlight}`);
            card = highlightEngine.render({params: highlightVariant.params, frame, durationInFrames, width: cardWidth, height: cardHeight, children: card});
          }
          return (
            <div key={item.id} data-sequence-effect-item={item.id} style={{position: 'absolute', left: point.x - cardWidth / 2, top: point.y + stackOffset - cardHeight / 2, width: cardWidth, height: cardHeight, overflow: 'visible', zIndex: isActive ? 30 : Math.max(1, 10 - Math.round(Math.abs(index) * 0.1))}}>
              {card}
            </div>
          );
        })}
      </div>
      <div aria-hidden="true" style={{position: 'absolute', left: 18, top: 18, color: '#cbd5e1', fontSize: 14, fontWeight: 700, letterSpacing: 1}}>{String(state.activeIndex + 1).padStart(2, '0')} / {String(itemCount).padStart(2, '0')}</div>
    </AbsoluteFill>
  );
}

function makeSequenceEngine(spec: SequenceEngineSpec): Engine<SequenceParams> {
  const params: Record<string, ParamDef> = {...SEQUENCE_PARAM_SCHEMA};
  if (spec.threeD) {
    params.tilt = {kind: 'choice', values: [-8, 0, 8]};
    params.perspective = {kind: 'choice', values: [900, 1300]};
  }
  return {
    id: spec.id,
    category: 'sequence',
    name: spec.name,
    params,
    render: ({params: rawParams, frame, durationInFrames, width, height, items = []}) => (
      <SequenceTrack
        spec={spec}
        params={rawParams as SequenceParams}
        frame={frame}
        durationInFrames={durationInFrames}
        width={width}
        height={height}
        items={items}
      />
    ),
  };
}

export const sequenceEngines: Engine<SequenceParams>[] = SPECS.map(makeSequenceEngine);
export const SEQUENCE_ENGINE_COUNT = sequenceEngines.length;
export type {SequenceItem} from '../core/types';
