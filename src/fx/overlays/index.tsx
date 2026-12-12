// src/fx/overlays/index.tsx — 30 animated, translucent CSS/SVG overlay engines (72,000 variants).
// Opacity is tuned per effect from 22% (soft textures) to 70% (strong particles and light effects).
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';

type PaletteName = 'sunset' | 'ocean' | 'neon' | 'rose' | 'emerald' | 'mono';
export type OverlayParams = {
  opacity: number;
  palette: PaletteName;
  scale: number;
  speed: number;
  direction: string;
};

type OverlayMode =
  | 'bokeh' | 'grain' | 'scanlines' | 'filmGate' | 'lightLeak' | 'lensFlare'
  | 'dust' | 'sparkles' | 'confetti' | 'sunRays' | 'halftone' | 'blueprintGrid'
  | 'crosshatch' | 'vignette' | 'frameBorder' | 'chromaticFringe' | 'prism'
  | 'waveform' | 'equalizer' | 'ribbon' | 'sparkTrail' | 'rain' | 'snow'
  | 'bubbles' | 'glitchBars' | 'starfield' | 'orbitRings' | 'rippleRings'
  | 'pixelMosaic' | 'spotlightSweep';
type OverlaySpec = {id: string; name: string; mode: OverlayMode};
type Theme = {primary: string; secondary: string; tertiary: string; shadow: string};

const specs: readonly OverlaySpec[] = [
  {id: 'bokehOverlay', name: 'Floating Bokeh', mode: 'bokeh'},
  {id: 'grainOverlay', name: 'Film Grain Texture', mode: 'grain'},
  {id: 'scanlinesOverlay', name: 'Moving Scanlines', mode: 'scanlines'},
  {id: 'filmGateOverlay', name: 'Film Gate', mode: 'filmGate'},
  {id: 'lightLeakOverlay', name: 'Light Leak', mode: 'lightLeak'},
  {id: 'lensFlareOverlay', name: 'Lens Flare', mode: 'lensFlare'},
  {id: 'dustOverlay', name: 'Floating Dust', mode: 'dust'},
  {id: 'sparklesOverlay', name: 'Twinkling Sparkles', mode: 'sparkles'},
  {id: 'confettiOverlay', name: 'Falling Confetti', mode: 'confetti'},
  {id: 'sunRaysOverlay', name: 'Rotating Sun Rays', mode: 'sunRays'},
  {id: 'halftoneOverlay', name: 'Halftone Dots', mode: 'halftone'},
  {id: 'blueprintGridOverlay', name: 'Blueprint Grid', mode: 'blueprintGrid'},
  {id: 'crosshatchOverlay', name: 'Crosshatch Texture', mode: 'crosshatch'},
  {id: 'vignetteOverlay', name: 'Soft Vignette', mode: 'vignette'},
  {id: 'frameBorderOverlay', name: 'Animated Frame Border', mode: 'frameBorder'},
  {id: 'chromaticFringeOverlay', name: 'Chromatic Edge Fringe', mode: 'chromaticFringe'},
  {id: 'prismOverlay', name: 'Prism Refractions', mode: 'prism'},
  {id: 'waveformOverlay', name: 'Waveform Line', mode: 'waveform'},
  {id: 'equalizerOverlay', name: 'Equalizer Bars', mode: 'equalizer'},
  {id: 'ribbonOverlay', name: 'Flowing Ribbons', mode: 'ribbon'},
  {id: 'sparkTrailOverlay', name: 'Spark Trail', mode: 'sparkTrail'},
  {id: 'rainOverlay', name: 'Rain Streaks', mode: 'rain'},
  {id: 'snowOverlay', name: 'Snow Flurries', mode: 'snow'},
  {id: 'bubblesOverlay', name: 'Rising Bubbles', mode: 'bubbles'},
  {id: 'glitchBarsOverlay', name: 'Glitch Bars', mode: 'glitchBars'},
  {id: 'starfieldOverlay', name: 'Drifting Starfield', mode: 'starfield'},
  {id: 'orbitRingsOverlay', name: 'Orbit Rings', mode: 'orbitRings'},
  {id: 'rippleRingsOverlay', name: 'Water Ripples', mode: 'rippleRings'},
  {id: 'pixelMosaicOverlay', name: 'Pixel Mosaic', mode: 'pixelMosaic'},
  {id: 'spotlightSweepOverlay', name: 'Spotlight Sweep', mode: 'spotlightSweep'},
];

const paletteValues: readonly PaletteName[] = ['sunset', 'ocean', 'neon', 'rose', 'emerald', 'mono'];
const softOpacityValues = [0.22, 0.28, 0.34, 0.4, 0.46] as const;
const mediumOpacityValues = [0.35, 0.42, 0.5, 0.58, 0.65] as const;
const strongOpacityValues = [0.42, 0.5, 0.58, 0.64, 0.7] as const;
const softModes = new Set<OverlayMode>(['grain', 'vignette']);
const strongModes = new Set<OverlayMode>([
  'bokeh', 'lightLeak', 'lensFlare', 'dust', 'sparkles', 'confetti', 'sunRays',
  'prism', 'equalizer', 'sparkTrail', 'rain', 'snow', 'bubbles', 'starfield',
  'orbitRings', 'rippleRings', 'spotlightSweep',
]);
const scaleValues = [0.65, 0.85, 1, 1.2] as const;
const speedValues = [0.6, 0.8, 1, 1.25, 1.5] as const;
const directionValues = ['up', 'down', 'left', 'right'] as const;
const fullFrame: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  overflow: 'hidden',
};

function getTheme(name: PaletteName): Theme {
  switch (name) {
    case 'sunset':
      return {primary: '#ff8a5b', secondary: '#ffd166', tertiary: '#f72585', shadow: '#24123b'};
    case 'ocean':
      return {primary: '#4dd0e1', secondary: '#80ffdb', tertiary: '#5390d9', shadow: '#081c35'};
    case 'neon':
      return {primary: '#00f5d4', secondary: '#f15bb5', tertiary: '#fee440', shadow: '#12002f'};
    case 'rose':
      return {primary: '#ff8fab', secondary: '#ffc2d1', tertiary: '#c77dff', shadow: '#3a0f2e'};
    case 'emerald':
      return {primary: '#69db7c', secondary: '#b2f2bb', tertiary: '#38d9a9', shadow: '#092a20'};
    case 'mono':
      return {primary: '#ffffff', secondary: '#ced4da', tertiary: '#868e96', shadow: '#101318'};
  }
}

function getOpacityValues(mode: OverlayMode): readonly number[] {
  if (softModes.has(mode)) return softOpacityValues;
  if (strongModes.has(mode)) return strongOpacityValues;
  return mediumOpacityValues;
}

function unit(index: number): number {
  return ((index * 37 + 19) % 101) / 101;
}

function directionalOffset(direction: string, distance: number): string {
  if (direction === 'left') return `translateX(${-distance}px)`;
  if (direction === 'right') return `translateX(${distance}px)`;
  if (direction === 'up') return `translateY(${-distance}px)`;
  return `translateY(${distance}px)`;
}

function makeWavePath(phase: number, scale: number): string {
  const points: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * 1280;
    const y = 360 + Math.sin((i / 24) * Math.PI * 4 + phase) * 100 * scale;
    points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(' ');
}

const OverlayVisual: React.FC<{
  mode: OverlayMode;
  params: OverlayParams;
  frame: number;
  durationInFrames: number;
}> = ({mode, params, frame, durationInFrames}) => {
  const theme = getTheme(params.palette);
  const phase = (frame / Math.max(1, durationInFrames - 1)) * Math.PI * 2 * params.speed;
  const scale = params.scale;
  const travel = Math.sin(phase) * 42 * scale;
  const spin = phase * 57.2958 * (params.direction === 'left' || params.direction === 'up' ? -1 : 1);
  const nodes: React.ReactNode[] = [];

  switch (mode) {
    case 'bokeh':
      for (let i = 0; i < 16; i++) {
        const size = 58 + unit(i) * 112 * scale;
        nodes.push(<div key={i} style={{position: 'absolute', left: `${unit(i + 13) * 100}%`, top: `${unit(i + 31) * 100}%`, width: size, height: size, borderRadius: '50%', border: `3px solid ${i % 2 ? theme.primary : theme.secondary}`, background: `${i % 2 ? theme.primary : theme.tertiary}44`, boxShadow: `0 0 24px ${theme.primary}55`, transform: `translateY(${Math.sin(phase + i) * 38}px)`}} />);
      }
      break;
    case 'grain':
      nodes.push(<div key="grain" style={{...fullFrame, opacity: 0.7, backgroundImage: `radial-gradient(${theme.secondary} 0 ${1.25 * scale}px, transparent ${1.8 * scale}px), radial-gradient(${theme.primary} 0 ${1.1 * scale}px, transparent ${1.7 * scale}px)`, backgroundSize: `${4.5 * scale}px ${4.5 * scale}px, ${6.5 * scale}px ${6.5 * scale}px`, backgroundPosition: `${Math.sin(phase) * 5}px ${Math.cos(phase) * 4}px, ${Math.cos(phase) * 7}px ${Math.sin(phase) * 6}px`, mixBlendMode: 'screen'}} />);
      break;
    case 'scanlines':
      nodes.push(<div key="scanlines" style={{...fullFrame, backgroundImage: `repeating-linear-gradient(0deg, transparent 0 ${5 * scale}px, ${theme.primary}aa ${5 * scale}px ${8.5 * scale}px)`, transform: `translateY(${(frame * params.speed * 8) % 12}px)`}} />);
      break;
    case 'filmGate':
      nodes.push(<div key="gate" style={{...fullFrame, border: `${Math.max(8, 18 * scale)}px solid ${theme.secondary}aa`, boxSizing: 'border-box'}} />);
      for (let i = 0; i < 9; i++) {
        nodes.push(<div key={`hole-${i}`} style={{position: 'absolute', left: 3, top: `${4 + i * 11}%`, width: 15 * scale, height: 30 * scale, borderRadius: 4, backgroundColor: theme.shadow, border: `2px solid ${theme.secondary}`, transform: `translateY(${Math.sin(phase + i) * 4}px)`}} />);
        nodes.push(<div key={`hole-r-${i}`} style={{position: 'absolute', right: 3, top: `${4 + i * 11}%`, width: 15 * scale, height: 30 * scale, borderRadius: 4, backgroundColor: theme.shadow, border: `2px solid ${theme.secondary}`, transform: `translateY(${Math.sin(phase + i) * 4}px)`}} />);
      }
      break;
    case 'lightLeak':
      nodes.push(<div key="leak" style={{...fullFrame, background: `radial-gradient(ellipse at ${50 + Math.sin(phase) * 36}% ${50 + Math.cos(phase) * 30}%, ${theme.secondary}88 0%, ${theme.primary}55 18%, transparent 58%)`, mixBlendMode: 'screen'}} />);
      nodes.push(<div key="leak-band" style={{position: 'absolute', inset: '-30%', background: `linear-gradient(${25 + spin}deg, transparent 38%, ${theme.primary}55 48%, ${theme.secondary}66 52%, transparent 63%)`, transform: `translateX(${travel}px)`}} />);
      break;
    case 'lensFlare':
      nodes.push(<div key="flare" style={{position: 'absolute', left: '50%', top: `${48 + Math.sin(phase) * 10}%`, width: `${55 * scale}%`, height: `${8 * scale}px`, borderRadius: '50%', background: `linear-gradient(90deg, transparent, ${theme.primary}aa, ${theme.secondary}, ${theme.primary}aa, transparent)`, filter: 'blur(3px)', transform: `translateX(-50%) rotate(${spin * 0.08}deg)`}} />);
      for (let i = 0; i < 5; i++) nodes.push(<div key={`flare-dot-${i}`} style={{position: 'absolute', left: `${20 + i * 15 + Math.sin(phase) * 4}%`, top: `${48 + Math.sin(phase) * 10}%`, width: (18 + (i % 3) * 12) * scale, height: (18 + (i % 3) * 12) * scale, borderRadius: '50%', background: `radial-gradient(circle, ${theme.secondary}bb, ${theme.primary}33 60%, transparent 72%)`, transform: 'translate(-50%, -50%)'}} />);
      break;
    case 'dust':
      for (let i = 0; i < 60; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${unit(i + 2) * 100}%`, top: `${(unit(i + 22) * 100 + (frame * params.speed * (8 + i % 7)) % 100) % 100}%`, width: (9 + unit(i + 40) * 9) * scale, height: (9 + unit(i + 40) * 9) * scale, borderRadius: '50%', backgroundColor: i % 2 ? theme.secondary : theme.primary, boxShadow: `0 0 12px ${theme.primary}`}} />);
      break;
    case 'sparkles':
      for (let i = 0; i < 28; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${unit(i + 9) * 100}%`, top: `${unit(i + 42) * 100}%`, width: (13 + (i % 5) * 4) * scale, height: (13 + (i % 5) * 4) * scale, backgroundColor: i % 2 ? theme.secondary : theme.primary, clipPath: 'polygon(50% 0, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0 50%, 39% 39%)', opacity: 0.5 + 0.5 * Math.abs(Math.sin(phase * 2 + i)), transform: `rotate(${spin + i * 17}deg)`}} />);
      break;
    case 'confetti':
      for (let i = 0; i < 32; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${unit(i + 17) * 100}%`, top: `${(unit(i + 53) * 100 + frame * params.speed * (30 + i % 8)) % 112 - 6}%`, width: (13 + i % 9) * scale, height: (22 + i % 13) * scale, borderRadius: i % 3 === 0 ? '50%' : 2, backgroundColor: [theme.primary, theme.secondary, theme.tertiary][i % 3], transform: `rotate(${spin + i * 29}deg)`}} />);
      break;
    case 'sunRays':
      nodes.push(<div key="rays" style={{...fullFrame, background: `repeating-conic-gradient(from ${spin}deg at 50% 50%, ${theme.secondary}33 0deg 7deg, transparent 7deg 19deg)`, maskImage: 'radial-gradient(ellipse, transparent 0 16%, #000 40% 100%)', WebkitMaskImage: 'radial-gradient(ellipse, transparent 0 16%, #000 40% 100%)'}} />);
      break;
    case 'halftone':
      nodes.push(<div key="dots" style={{...fullFrame, backgroundImage: `radial-gradient(${theme.primary}dd ${3.2 * scale}px, transparent ${4.2 * scale}px)`, backgroundSize: `${10 * scale}px ${10 * scale}px`, backgroundPosition: `${travel}px ${-travel}px`, maskImage: 'radial-gradient(ellipse, #000 0 60%, transparent 100%)', WebkitMaskImage: 'radial-gradient(ellipse, #000 0 60%, transparent 100%)'}} />);
      break;
    case 'blueprintGrid':
      nodes.push(<div key="grid" style={{...fullFrame, backgroundImage: `linear-gradient(${theme.secondary}bb 0 ${2.5 * scale}px, transparent ${2.5 * scale}px), linear-gradient(90deg, ${theme.secondary}bb 0 ${2.5 * scale}px, transparent ${2.5 * scale}px), linear-gradient(${theme.primary}99 0 ${3.5 * scale}px, transparent ${3.5 * scale}px), linear-gradient(90deg, ${theme.primary}99 0 ${3.5 * scale}px, transparent ${3.5 * scale}px)`, backgroundSize: `${20 * scale}px ${20 * scale}px, ${20 * scale}px ${20 * scale}px, ${100 * scale}px ${100 * scale}px, ${100 * scale}px ${100 * scale}px`, backgroundPosition: `${travel}px 0, 0 ${travel}px, 0 0, 0 0`}} />);
      break;
    case 'crosshatch':
      nodes.push(<div key="crosshatch" style={{...fullFrame, backgroundImage: `repeating-linear-gradient(45deg, transparent 0 ${8 * scale}px, ${theme.primary}66 ${8 * scale}px ${9 * scale}px), repeating-linear-gradient(-45deg, transparent 0 ${11 * scale}px, ${theme.secondary}55 ${11 * scale}px ${12 * scale}px)`, backgroundPosition: `${travel}px ${-travel}px`}} />);
      break;
    case 'vignette':
      nodes.push(<div key="vignette" style={{...fullFrame, background: `radial-gradient(ellipse ${55 + scale * 8}% ${55 + scale * 8}% at ${50 + Math.sin(phase) * 3}% ${50 + Math.cos(phase) * 3}%, transparent 42%, ${theme.shadow}aa 100%)`}} />);
      break;
    case 'frameBorder':
      nodes.push(<div key="frame" style={{position: 'absolute', inset: `${28 * scale}px`, border: `${5 * scale}px solid ${theme.primary}`, borderRadius: `${18 * scale}px`, boxShadow: `inset 0 0 24px ${theme.primary}44, 0 0 18px ${theme.secondary}55`, transform: `scale(${1 + Math.sin(phase) * 0.015})`}} />);
      for (let i = 0; i < 4; i++) nodes.push(<div key={`corner-${i}`} style={{position: 'absolute', width: 60 * scale, height: 60 * scale, borderColor: theme.secondary, borderStyle: 'solid', borderWidth: `${5 * scale}px 0 0 ${5 * scale}px`, left: i % 2 === 0 ? 20 : undefined, right: i % 2 === 1 ? 20 : undefined, top: i < 2 ? 20 : undefined, bottom: i >= 2 ? 20 : undefined, transform: `rotate(${i === 0 ? 0 : i === 1 ? 90 : i === 2 ? -90 : 180}deg)`}} />);
      break;
    case 'chromaticFringe':
      nodes.push(<div key="fringe-l" style={{position: 'absolute', inset: '0 auto 0 0', width: `${8 + 3 * scale}%`, background: `linear-gradient(90deg, ${theme.primary}88, transparent)`, transform: `translateX(${travel * 0.15}px)`}} />);
      nodes.push(<div key="fringe-r" style={{position: 'absolute', inset: '0 0 0 auto', width: `${8 + 3 * scale}%`, background: `linear-gradient(270deg, ${theme.tertiary}88, transparent)`, transform: `translateX(${-travel * 0.15}px)`}} />);
      nodes.push(<div key="fringe-line" style={{position: 'absolute', top: `${30 + Math.sin(phase) * 35}%`, left: 0, right: 0, height: `${2 * scale}px`, background: `linear-gradient(90deg, ${theme.primary}88, transparent 38%, transparent 62%, ${theme.tertiary}88)`}} />);
      break;
    case 'prism':
      for (let i = 0; i < 5; i++) nodes.push(<div key={i} style={{position: 'absolute', width: `${35 + i * 7}%`, height: `${55 + (i % 2) * 18}%`, left: `${-8 + i * 20}%`, top: `${10 + (i % 3) * 12}%`, clipPath: i % 2 ? 'polygon(50% 0, 100% 100%, 0 75%)' : 'polygon(15% 0, 100% 30%, 70% 100%, 0 70%)', background: `linear-gradient(${45 + spin}deg, ${theme.primary}66, ${theme.secondary}44, transparent)`, transform: `translateY(${Math.sin(phase + i) * 14}px) rotate(${(i - 2) * 3}deg)`}} />);
      break;
    case 'waveform':
      nodes.push(<svg key="wave" viewBox="0 0 1280 720" style={{...fullFrame}}><path d={makeWavePath(phase, scale)} fill="none" stroke={theme.primary} strokeWidth={7 * scale} opacity="0.9" /><path d={makeWavePath(phase + 1.2, scale * 0.55)} fill="none" stroke={theme.secondary} strokeWidth={3.5 * scale} opacity="0.8" /></svg>);
      break;
    case 'equalizer':
      for (let i = 0; i < 22; i++) {
        const barHeight = (35 + (0.5 + 0.5 * Math.sin(phase * 2 + i * 0.7)) * 210) * scale;
        nodes.push(<div key={i} style={{position: 'absolute', left: `${4 + i * 4.3}%`, bottom: `${8 + (i % 3) * 4}%`, width: `${2.1 * scale}%`, height: barHeight, borderRadius: `${5 * scale}px ${5 * scale}px 0 0`, background: `linear-gradient(0deg, ${theme.primary}aa, ${theme.secondary}bb)`, boxShadow: `0 0 10px ${theme.primary}66`}} />);
      }
      break;
    case 'ribbon':
      for (let i = 0; i < 4; i++) nodes.push(<div key={i} style={{position: 'absolute', left: '-15%', top: `${22 + i * 17}%`, width: '130%', height: `${10 + i * 3}px`, borderRadius: '50%', background: `linear-gradient(90deg, transparent, ${i % 2 ? theme.secondary : theme.primary}99, transparent)`, transform: `rotate(${Math.sin(phase + i) * 8}deg) translateY(${Math.sin(phase * 1.3 + i) * 22}px)`, filter: 'blur(2px)'}} />);
      break;
    case 'sparkTrail':
      for (let i = 0; i < 24; i++) {
        const x = (frame * params.speed * 2 + i * 4.1) % 100;
        const y = 50 + Math.sin(phase + i * 0.45) * 28;
        nodes.push(<div key={i} style={{position: 'absolute', left: `${x}%`, top: `${y}%`, width: (9 + (i % 4) * 3) * scale, height: (9 + (i % 4) * 3) * scale, borderRadius: '50%', background: i % 2 ? theme.secondary : theme.primary, boxShadow: `0 0 14px ${theme.secondary}`, opacity: 1 - i / 30, transform: 'translate(-50%, -50%)'}} />);
      }
      break;
    case 'rain':
      for (let i = 0; i < 72; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${unit(i + 30) * 100}%`, top: `${(unit(i + 9) * 100 + frame * params.speed * (45 + i % 13)) % 120 - 10}%`, width: `${4 * scale}px`, height: `${52 + (i % 5) * 12}px`, borderRadius: 4, background: `linear-gradient(180deg, ${theme.primary}22, ${theme.primary}ee)`, transform: `rotate(${params.direction === 'left' ? -18 : 18}deg)`}} />);
      break;
    case 'snow':
      for (let i = 0; i < 56; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${(unit(i + 8) * 100 + Math.sin(phase + i) * 4) % 100}%`, top: `${(unit(i + 33) * 100 + frame * params.speed * (9 + i % 6)) % 110 - 5}%`, width: (10 + (i % 5) * 2) * scale, height: (10 + (i % 5) * 2) * scale, borderRadius: '50%', backgroundColor: i % 3 ? theme.secondary : '#ffffff', boxShadow: `0 0 10px ${theme.primary}`}} />);
      break;
    case 'bubbles':
      for (let i = 0; i < 18; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${unit(i + 19) * 100}%`, top: `${(unit(i + 65) * 100 - frame * params.speed * (10 + i % 9) + 120) % 110 - 5}%`, width: (42 + unit(i + 73) * 66) * scale, height: (42 + unit(i + 73) * 66) * scale, border: `3px solid ${i % 2 ? theme.secondary : theme.primary}dd`, borderRadius: '50%', background: `radial-gradient(circle at 30% 25%, ${theme.secondary}77, ${theme.primary}33 55%, transparent 72%)`, boxShadow: `inset -4px -4px 14px ${theme.primary}55, 0 0 12px ${theme.secondary}44`}} />);
      break;
    case 'glitchBars':
      for (let i = 0; i < 11; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${Math.sin(phase * 3 + i) * 8}%`, top: `${i * 9 + (i % 2) * 2}%`, width: `${45 + (i * 17) % 55}%`, height: `${3 + (i % 4) * 2}px`, background: i % 2 ? theme.primary : theme.tertiary, opacity: 0.3 + Math.abs(Math.sin(phase * 4 + i)) * 0.45, transform: `translateX(${Math.sin(phase * 5 + i) * 26}px)`}} />);
      break;
    case 'starfield':
      for (let i = 0; i < 64; i++) nodes.push(<div key={i} style={{position: 'absolute', left: `${(unit(i + 15) * 100 + frame * params.speed * (i % 2 ? 3 : -2) + 100) % 100}%`, top: `${unit(i + 57) * 100}%`, width: (7 + i % 7 * 2) * scale, height: (7 + i % 7 * 2) * scale, borderRadius: '50%', backgroundColor: i % 3 ? theme.secondary : '#ffffff', boxShadow: i % 4 === 0 ? `0 0 12px ${theme.primary}` : undefined, opacity: 0.55 + 0.45 * Math.abs(Math.sin(phase + i))}} />);
      break;
    case 'orbitRings':
      for (let i = 0; i < 3; i++) nodes.push(<div key={i} style={{position: 'absolute', left: '50%', top: '50%', width: `${(35 + i * 18) * scale}%`, height: `${(20 + i * 12) * scale}%`, border: `${3.5 * scale}px solid ${i % 2 ? theme.primary : theme.secondary}bb`, borderRadius: '50%', transform: `translate(-50%, -50%) rotate(${spin * (i % 2 ? -1 : 1) + i * 24}deg)`, boxShadow: `0 0 12px ${theme.primary}33`}} />);
      break;
    case 'rippleRings':
      for (let i = 0; i < 5; i++) {
        const pulse = (frame * params.speed / 55 + i / 5) % 1;
        const size = (12 + pulse * 74) * scale;
        nodes.push(<div key={i} style={{position: 'absolute', left: `${50 + Math.sin(i * 2) * 24}%`, top: `${50 + Math.cos(i * 2) * 20}%`, width: `${size}%`, height: `${size * 0.55}%`, border: `${3.5 * scale}px solid ${i % 2 ? theme.primary : theme.secondary}`, borderRadius: '50%', opacity: 1 - pulse, transform: 'translate(-50%, -50%)'}} />);
      }
      break;
    case 'pixelMosaic':
      for (let i = 0; i < 24; i++) {
        const active = Math.sin(phase * 2 + i * 1.7) > -0.45;
        nodes.push(<div key={i} style={{position: 'absolute', left: `${unit(i + 44) * 100}%`, top: `${unit(i + 80) * 100}%`, width: `${(4 + (i % 4) * 2) * scale}%`, height: `${(5 + (i % 3) * 3) * scale}%`, backgroundColor: i % 2 ? theme.primary : theme.secondary, opacity: active ? 0.75 : 0.18, transform: `translate(${Math.sin(phase + i) * 5}px, ${Math.cos(phase + i) * 5}px)`}} />);
      }
      break;
    case 'spotlightSweep':
      nodes.push(<div key="spotlight" style={{...fullFrame, background: `radial-gradient(ellipse ${27 * scale}% ${40 * scale}% at ${50 + Math.sin(phase) * 38}% ${50 + Math.cos(phase * 0.7) * 22}%, ${theme.secondary}bb 0%, ${theme.primary}77 38%, transparent 78%)`, mixBlendMode: 'screen'}} />);
      break;
  }

  return <div data-fx-overlay-shape-count={nodes.length} style={{...fullFrame, transform: directionalOffset(params.direction, travel), filter: 'saturate(1.15)'}}>{nodes}</div>;
};

function makeOverlayEngine(spec: OverlaySpec): Engine<OverlayParams> {
  return {
    id: spec.id,
    category: 'overlays',
    name: spec.name,
    params: {
      opacity: {kind: 'choice', values: getOpacityValues(spec.mode)},
      palette: {kind: 'choice', values: paletteValues},
      scale: {kind: 'choice', values: scaleValues},
      speed: {kind: 'choice', values: speedValues},
      direction: {kind: 'choice', values: directionValues},
    },
    render: ({params, frame, durationInFrames, children}) => {
      const blendMode: React.CSSProperties['mixBlendMode'] = spec.mode === 'vignette' ? 'multiply' : 'screen';
      return (
        <AbsoluteFill style={{overflow: 'hidden', pointerEvents: 'none'}}>
          <AbsoluteFill>{children}</AbsoluteFill>
          <AbsoluteFill
            data-fx-overlay-root={spec.id}
            data-fx-overlay-opacity={params.opacity}
            data-fx-overlay-covers-base="false"
            style={{...fullFrame, opacity: params.opacity, mixBlendMode: blendMode}}
          >
            <OverlayVisual mode={spec.mode} params={params} frame={frame} durationInFrames={durationInFrames} />
          </AbsoluteFill>
        </AbsoluteFill>
      );
    },
  };
}

export const overlayEngines: Engine<OverlayParams>[] = specs.map(makeOverlayEngine);
export const OVERLAY_ENGINE_COUNT = overlayEngines.length;
