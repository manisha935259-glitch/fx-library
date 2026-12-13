// src/fx/compose/index.tsx — Ordered, time-aware scene layers from registered FX variants.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Category, Engine, EngineRenderProps, ParamDef, Params, SequenceItem, Variant} from '../core/types';
import {getEngine, getVariant, pickVariant} from '../core/registry';

export type ComposeCategory = Exclude<Category, 'compose' | 'templates'>;
export type ComposeVariantSource =
  | {variantId: string}
  | {category: ComposeCategory; seed: string | number};
export type ComposeTextArea = {id: string; x: number; y: number; width: number; height: number};
export type ComposeLayer = {
  id: string;
  variant: ComposeVariantSource;
  startFrame: number;
  durationInFrames: number;
  opacity: number;
  /** Optional overrides, including exact per-item effect variant IDs for sequence layers. */
  paramsOverride?: Partial<Params>;
  /** A mask is applied to this layer over the accumulated scene. */
  mask?: ComposeVariantSource;
  /** Rendered by mask layers, or available to custom future layer engines. */
  content?: React.ReactNode;
  items?: readonly SequenceItem[];
};
export type ComposeScene = {
  id: string;
  width: number;
  height: number;
  durationInFrames: number;
  /** Base scene is always the bottom-most visual layer. */
  base: React.ReactNode;
  layers: readonly ComposeLayer[];
  importantTextAreas?: readonly ComposeTextArea[];
  /** Hard upper bound; values above six are rejected. */
  maxLayers?: number;
};
export type ComposeTransition = {
  from: ComposeScene;
  to: ComposeScene;
  variant: ComposeVariantSource;
  startFrame: number;
  durationInFrames: number;
};

export const DEFAULT_MAX_COMPOSE_LAYERS = 6;
export const COMPOSE_DEMOS = [
  {id: 'roadmapCameraOverlay', name: 'Roadmap + Camera + Overlay'},
  {id: 'photoMaskCaption', name: 'Photo Mask Reveal + Caption'},
  {id: 'sceneTransition', name: 'Transition Between Scenes'},
] as const;
export type ComposeDemoId = (typeof COMPOSE_DEMOS)[number]['id'];

function selectVariant(source: ComposeVariantSource): Variant {
  if ('variantId' in source) return getVariant(source.variantId);
  return pickVariant(source.category, String(source.seed));
}

function getLayerEngine(source: ComposeVariantSource): {variant: Variant; engine: Engine} {
  const variant = selectVariant(source);
  const engine = getEngine(variant.engineId);
  if (!engine) throw new Error(`No registered engine for compose layer variant ${variant.id}.`);
  if (engine.category === 'compose' || engine.category === 'templates') {
    throw new Error(`Compose layers cannot recursively include ${engine.category} engines (${variant.id}).`);
  }
  return {variant, engine};
}

function blendLayer(base: React.ReactNode, layer: React.ReactNode, opacity: number): React.ReactNode {
  const safeOpacity = Math.max(0, Math.min(1, opacity));
  if (safeOpacity >= 1) return layer;
  if (safeOpacity <= 0) return base;
  return <AbsoluteFill>{base}<AbsoluteFill style={{opacity: safeOpacity}}>{layer}</AbsoluteFill></AbsoluteFill>;
}

function applyLayerMask(layer: ComposeLayer, base: React.ReactNode, content: React.ReactNode, frame: number, scene: ComposeScene): React.ReactNode {
  if (!layer.mask) return content;
  const {variant, engine} = getLayerEngine(layer.mask);
  if (engine.category !== 'masks') throw new Error(`Compose layer ${layer.id} mask must resolve to the masks category.`);
  return engine.render({params: variant.params, frame, durationInFrames: layer.durationInFrames, width: scene.width, height: scene.height, from: base, children: content});
}

function layerFrameIsActive(layer: ComposeLayer, frame: number): boolean {
  return frame >= layer.startFrame && frame < layer.startFrame + layer.durationInFrames;
}

function assertScene(scene: ComposeScene): void {
  if (!scene.id.trim()) throw new Error('Compose scene id cannot be empty.');
  if (!Number.isInteger(scene.durationInFrames) || scene.durationInFrames < 1) throw new Error(`Compose scene ${scene.id} needs a positive integer duration.`);
  if (!Number.isInteger(scene.width) || scene.width < 1 || !Number.isInteger(scene.height) || scene.height < 1) throw new Error(`Compose scene ${scene.id} needs positive integer dimensions.`);
  const maxLayers = scene.maxLayers ?? DEFAULT_MAX_COMPOSE_LAYERS;
  if (!Number.isInteger(maxLayers) || maxLayers < 1 || maxLayers > DEFAULT_MAX_COMPOSE_LAYERS) throw new Error(`Compose scene ${scene.id} maxLayers must be between 1 and ${DEFAULT_MAX_COMPOSE_LAYERS}.`);
  if (scene.layers.length > maxLayers) throw new Error(`Compose scene ${scene.id} has ${scene.layers.length} layers; maximum is ${maxLayers}.`);
  for (const layer of scene.layers) {
    if (!layer.id.trim()) throw new Error(`Compose scene ${scene.id} has a layer without an id.`);
    if (!Number.isInteger(layer.startFrame) || layer.startFrame < 0) throw new Error(`Compose layer ${layer.id} startFrame must be a non-negative integer.`);
    if (!Number.isInteger(layer.durationInFrames) || layer.durationInFrames < 1) throw new Error(`Compose layer ${layer.id} durationInFrames must be positive.`);
    if (!Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1) throw new Error(`Compose layer ${layer.id} opacity must be in [0, 1].`);
    const {engine} = getLayerEngine(layer.variant);
    if (engine.category === 'transitions') throw new Error(`Transition ${layer.id} belongs in ComposeTransition, between two scenes.`);
    if (layer.mask) {
      const {engine: maskEngine} = getLayerEngine(layer.mask);
      if (maskEngine.category !== 'masks') throw new Error(`Compose layer ${layer.id} mask must resolve to the masks category.`);
    }
  }
  for (const area of scene.importantTextAreas ?? []) {
    if (![area.x, area.y, area.width, area.height].every(Number.isFinite) || area.x < 0 || area.y < 0 || area.width <= 0 || area.height <= 0 || area.x + area.width > scene.width || area.y + area.height > scene.height) {
      throw new Error(`Compose scene ${scene.id} has an invalid important text area ${area.id}.`);
    }
  }
}

/** Resolve and stack an ordered scene at a requested frame. Each layer's frame is local to its startFrame. */
export function renderComposeScene(scene: ComposeScene, frame: number, overlaysEnabled = true): React.ReactNode {
  assertScene(scene);
  let accumulated: React.ReactNode = <AbsoluteFill data-compose-base="true">{scene.base}</AbsoluteFill>;
  for (const layer of scene.layers) {
    if (!layerFrameIsActive(layer, frame)) continue;
    const {variant, engine} = getLayerEngine(layer.variant);
    if (engine.category === 'overlays' && !overlaysEnabled) continue;
    const params: Params = {...variant.params};
    for (const [key, value] of Object.entries(layer.paramsOverride ?? {})) if (value !== undefined) params[key] = value;
    const localFrame = frame - layer.startFrame;
    let rendered: React.ReactNode;
    if (engine.category === 'camera') {
      rendered = engine.render({params, frame: localFrame, durationInFrames: layer.durationInFrames, width: scene.width, height: scene.height, children: accumulated});
      accumulated = blendLayer(accumulated, applyLayerMask(layer, accumulated, rendered, localFrame, scene), layer.opacity);
      continue;
    }
    if (engine.category === 'overlays' || engine.category === 'motion') {
      const content = engine.category === 'motion' && layer.content ? <AbsoluteFill>{layer.content}</AbsoluteFill> : undefined;
      rendered = engine.render({params, frame: localFrame, durationInFrames: layer.durationInFrames, width: scene.width, height: scene.height, children: content});
      accumulated = (
        <AbsoluteFill data-compose-layer={layer.id}>
          {accumulated}
          <AbsoluteFill style={{opacity: layer.opacity}}>{applyLayerMask(layer, accumulated, rendered, localFrame, scene)}</AbsoluteFill>
        </AbsoluteFill>
      );
      continue;
    }
    if (engine.category === 'sequence') {
      rendered = engine.render({params, frame: localFrame, durationInFrames: layer.durationInFrames, width: scene.width, height: scene.height, items: layer.items ?? []});
    } else if (engine.category === 'masks') {
      if (layer.content === undefined) throw new Error(`Mask layer ${layer.id} requires content to reveal.`);
      rendered = engine.render({params, frame: localFrame, durationInFrames: layer.durationInFrames, width: scene.width, height: scene.height, from: accumulated, children: layer.content});
      accumulated = blendLayer(accumulated, rendered, layer.opacity);
      continue;
    } else {
      throw new Error(`Unsupported compose layer category ${engine.category} for ${layer.id}.`);
    }
    accumulated = blendLayer(accumulated, applyLayerMask(layer, accumulated, rendered, localFrame, scene), layer.opacity);
  }
  return (
    <AbsoluteFill data-compose-scene={scene.id} data-compose-frame={frame} data-compose-layer-count={scene.layers.length}>
      {accumulated}
      {(scene.importantTextAreas ?? []).map((area) => (
        <div key={area.id} data-compose-important-text-area={area.id} style={{position: 'absolute', left: area.x, top: area.y, width: area.width, height: area.height, pointerEvents: 'none', zIndex: 9999}} />
      ))}
    </AbsoluteFill>
  );
}

/** Apply a registered transition engine between two independently composed scenes. */
export function renderComposeTransition(transition: ComposeTransition, frame: number, overlaysEnabled = true): React.ReactNode {
  assertScene(transition.from);
  assertScene(transition.to);
  if (!Number.isInteger(transition.startFrame) || transition.startFrame < 0 || !Number.isInteger(transition.durationInFrames) || transition.durationInFrames < 1) throw new Error('ComposeTransition requires a non-negative startFrame and positive integer durationInFrames.');
  const variant = selectVariant(transition.variant);
  const engine = getEngine(variant.engineId);
  if (!engine || engine.category !== 'transitions') throw new Error('ComposeTransition.variant must resolve to the transitions category.');
  const local = Math.max(0, frame - transition.startFrame);
  const from = renderComposeScene(transition.from, frame, overlaysEnabled);
  const to = renderComposeScene(transition.to, local, overlaysEnabled);
  return engine.render({params: variant.params, frame: local, durationInFrames: transition.durationInFrames, width: transition.to.width, height: transition.to.height, from, children: to});
}

const DEMO_ITEMS: readonly SequenceItem[] = [
  {id: 'mission', kind: 'text', title: 'A Mission Begins', detail: 'Launch and first contact', color: '#38bdf8'},
  {id: 'orbit', kind: 'date', title: 'Into Orbit', detail: 'A new point of view', color: '#a78bfa'},
  {id: 'signal', kind: 'number', title: 'Signal Acquired', detail: 'The journey continues', value: '01', color: '#fb7185'},
  {id: 'arrival', kind: 'text', title: 'A New Horizon', detail: 'The next chapter', color: '#34d399'},
  {id: 'beyond', kind: 'text', title: 'Beyond the Map', detail: 'Keep exploring', color: '#fbbf24'},
];

const baseScene = (id: string, color: string, title: string): ComposeScene => ({
  id, width: 1280, height: 720, durationInFrames: 241, maxLayers: DEFAULT_MAX_COMPOSE_LAYERS,
  base: <div style={{position: 'absolute', inset: 0, background: `radial-gradient(circle at 72% 22%, #334155 0, ${color} 72%)`, color: 'white', fontFamily: 'Arial, sans-serif'}}><div style={{position: 'absolute', left: 72, top: 56, fontSize: 38, fontWeight: 800}}>{title}</div><div style={{position: 'absolute', right: 110, top: 160, width: 310, height: 310, borderRadius: '50%', background: 'linear-gradient(135deg,#fcd34d,#f97316 55%,#312e81)', boxShadow: '0 20px 80px #020617'}} /><div style={{position: 'absolute', left: 78, bottom: 88, fontSize: 24, color: '#cbd5e1'}}>COMPOSE DEMO · INPUT-READY SCENE</div></div>,
  layers: [],
  importantTextAreas: [{id: 'title', x: 60, y: 40, width: 830, height: 90}],
});

function makeDemoScene(demo: ComposeDemoId, seed: string): ComposeScene {
  if (demo === 'roadmapCameraOverlay') {
    const scene = baseScene('roadmapCameraOverlay', '#0b1c32', 'MISSION ROADMAP');
    return {...scene, importantTextAreas: [getComposeDemoTextArea('roadmapCameraOverlay')], layers: [
      {id: 'roadmap-sequence', variant: {category: 'sequence', seed: `${seed}:sequence`}, paramsOverride: {itemEnter: 'circleMask-00000', itemHighlight: 'highlightBox-00000', connectorDraw: true}, startFrame: 0, durationInFrames: 241, opacity: 1, items: DEMO_ITEMS},
      {id: 'camera-whole-track', variant: {category: 'camera', seed: `${seed}:camera`}, startFrame: 0, durationInFrames: 241, opacity: 1},
      {id: 'film-overlay', variant: {category: 'overlays', seed: `${seed}:overlay`}, startFrame: 0, durationInFrames: 241, opacity: 0.72},
    ]};
  }
  const photo = <div data-compose-slot="image" style={{position: 'absolute', inset: '7%', borderRadius: 32, overflow: 'hidden', background: 'linear-gradient(145deg,#0ea5e9 0%,#064e3b 38%,#fbbf24 68%,#7c2d12 100%)'}}><div style={{position: 'absolute', left: '12%', top: '13%', width: '45%', height: '54%', background: 'linear-gradient(140deg,#bbf7d0,#16a34a 60%,#14532d)', clipPath: 'polygon(0 100%,44% 12%,68% 57%,100% 0,100% 100%)'}} /><div style={{position: 'absolute', right: '15%', top: '16%', width: 150, height: 150, borderRadius: '50%', background: '#fde68a', boxShadow: '0 0 100px #fde68a'}} /><div style={{position: 'absolute', left: '10%', bottom: '11%', color: 'white', fontSize: 28, fontWeight: 800}}>PHOTO INPUT · LANDSCAPE</div></div>;
  const scene = baseScene('photoMaskCaption', '#101827', 'PHOTO REVEAL');
  return {...scene, layers: [
    {id: 'photo-mask-reveal', variant: {variantId: 'circleMask-00000'}, startFrame: 0, durationInFrames: 241, opacity: 1, content: photo},
    {id: 'photo-camera-move', variant: {category: 'camera', seed: `${seed}:camera`}, startFrame: 0, durationInFrames: 241, opacity: 1},
    {id: 'motion-caption', variant: {category: 'motion', seed: `${seed}:caption`}, startFrame: 40, durationInFrames: 201, opacity: 1, content: <div data-compose-important-text-area="caption" style={{position: 'absolute', left: 72, bottom: 60, width: 800, padding: 24, color: 'white', background: '#08111fee', borderRadius: 20, fontFamily: 'Arial, sans-serif', fontSize: 42, fontWeight: 800}}>A story in one frame<br/><span style={{fontSize: 25, fontWeight: 500}}>A caption remains legible above the image.</span></div>},
    {id: 'film-grain-overlay', variant: {category: 'overlays', seed: `${seed}:overlay`}, startFrame: 0, durationInFrames: 241, opacity: 0.68},
  ], importantTextAreas: [{id: 'caption', x: 60, y: 480, width: 840, height: 180}]};
}

export function getComposeDemoTransitionVariant(seed: string | number): Variant {
  return selectVariant({category: 'transitions', seed: `${String(seed)}:transition`});
}

function renderDemoTransition(frame: number, seed: string, overlaysEnabled = true): React.ReactNode {
  const from = makeDemoScene('roadmapCameraOverlay', `${seed}:from`);
  const to = makeDemoScene('photoMaskCaption', `${seed}:to`);
  const transition: ComposeTransition = {from, to, variant: {variantId: getComposeDemoTransitionVariant(seed).id}, startFrame: 0, durationInFrames: 241};
  return renderComposeTransition(transition, frame, overlaysEnabled);
}

export function renderComposeDemo(demo: ComposeDemoId, frame: number, seed: string | number, width = 1280, height = 720, overlaysEnabled = true): React.ReactNode {
  const seedKey = String(seed);
  if (demo === 'sceneTransition') return renderDemoTransition(frame, seedKey, overlaysEnabled);
  const scene = makeDemoScene(demo, seedKey);
  return renderComposeScene({...scene, width, height}, frame, overlaysEnabled);
}

export function getComposeDemoTextArea(demo: ComposeDemoId): ComposeTextArea {
  if (demo === 'roadmapCameraOverlay') return {id: 'active-roadmap-card', x: 410, y: 255, width: 460, height: 210};
  return {id: 'caption', x: 60, y: 480, width: 840, height: 180};
}

function makeComposeDemoEngine(demo: (typeof COMPOSE_DEMOS)[number]): Engine<Params & {seed: number}> {
  const params: Record<string, ParamDef> = {seed: {kind: 'range', min: 1, max: 60, step: 1}};
  return {
    id: demo.id,
    category: 'compose',
    name: demo.name,
    params,
    render: ({params: raw, frame, durationInFrames, width, height, overlaysEnabled}: EngineRenderProps<Params & {seed: number}>) => (
      <AbsoluteFill style={{backgroundColor: '#08111f'}}>
        {renderComposeDemo(demo.id, Math.round(frame * 240 / Math.max(1, durationInFrames - 1)), raw.seed, width, height, overlaysEnabled ?? true)}
      </AbsoluteFill>
    ),
  };
}

export const composeEngines: Engine<Params & {seed: number}>[] = COMPOSE_DEMOS.map(makeComposeDemoEngine);
