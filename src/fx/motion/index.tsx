// src/fx/motion/index.tsx — Thirty code-only motion-graphics engines with parametric text and 69,120 variants.
// Every engine animates geometry or position; visible wording comes from its text/label/value params.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';

type Placement = 'top' | 'bottom';
export type MotionParams = {
  text: string;
  label: string;
  value: number;
  accent: string;
  scale: number;
  speed: number;
  placement: Placement;
};

type MotionMode =
  | 'animatedCounter' | 'numberRoll' | 'lowerThird' | 'titleReveal' | 'perLetterText'
  | 'arrow' | 'highlightBox' | 'calloutLine' | 'progressBar' | 'timelineBar'
  | 'dateStamp' | 'mapPin' | 'radarPing' | 'scribbleUnderline' | 'tagLabel'
  | 'quoteMark' | 'statCard' | 'wordReveal' | 'tickerTape' | 'notificationToast'
  | 'cornerBracket' | 'circleEmphasis' | 'countdownRing' | 'badgePop' | 'sideLabel'
  | 'chapterMarker' | 'speechBubble' | 'cursorType' | 'metricDelta' | 'bannerSlide';

type MotionSpec = {id: string; name: string; mode: MotionMode};
type TextOptions = {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  width?: number;
  fontSize?: number;
  color?: string;
  weight?: number;
  align?: React.CSSProperties['textAlign'];
  transform?: string;
  opacity?: number;
  letterSpacing?: number;
  lineHeight?: number;
};

export const MOTION_FONT_STACK = '"Noto Sans Devanagari", "Liberation Sans", "Noto Sans", "Mangal", "Kohinoor Devanagari", Arial, sans-serif';
const textValues = [
  'Voyager 1',
  '24,000,000 km',
  '1977',
  'A New Journey Begins',
  'नमस्ते दुनिया',
  'A long journey of discovery across the solar system',
] as const;
const labelValues = ['MISSION UPDATE', 'DISTANCE TRAVELED', 'मुख्य शीर्षक', 'EXPLORATION LOG'] as const;
const valueValues = [24, 42, 68] as const;
const accentValues = ['#00d1b2', '#ff5470', '#ffd166', '#9b7bff'] as const;
const scaleValues = [0.85, 1.15] as const;
const speedValues = [0.8, 1.2] as const;
const placementValues: readonly Placement[] = ['top', 'bottom'];

const specs: readonly MotionSpec[] = [
  {id: 'animatedCounter', name: 'Animated Counter', mode: 'animatedCounter'},
  {id: 'numberRoll', name: 'Number Roll', mode: 'numberRoll'},
  {id: 'lowerThird', name: 'Sliding Lower Third', mode: 'lowerThird'},
  {id: 'titleReveal', name: 'Title Reveal', mode: 'titleReveal'},
  {id: 'perLetterText', name: 'Per-Letter Text', mode: 'perLetterText'},
  {id: 'arrow', name: 'Animated Arrow', mode: 'arrow'},
  {id: 'highlightBox', name: 'Highlight Box', mode: 'highlightBox'},
  {id: 'calloutLine', name: 'Callout Line', mode: 'calloutLine'},
  {id: 'progressBar', name: 'Progress Bar', mode: 'progressBar'},
  {id: 'timelineBar', name: 'Timeline Bar', mode: 'timelineBar'},
  {id: 'dateStamp', name: 'Date Stamp', mode: 'dateStamp'},
  {id: 'mapPin', name: 'Map Pin', mode: 'mapPin'},
  {id: 'radarPing', name: 'Radar Ping Ring', mode: 'radarPing'},
  {id: 'scribbleUnderline', name: 'Scribble Underline', mode: 'scribbleUnderline'},
  {id: 'tagLabel', name: 'Tag Label', mode: 'tagLabel'},
  {id: 'quoteMark', name: 'Quote Mark', mode: 'quoteMark'},
  {id: 'statCard', name: 'Stat Card', mode: 'statCard'},
  {id: 'wordReveal', name: 'Word Reveal', mode: 'wordReveal'},
  {id: 'tickerTape', name: 'Ticker Tape', mode: 'tickerTape'},
  {id: 'notificationToast', name: 'Notification Toast', mode: 'notificationToast'},
  {id: 'cornerBracket', name: 'Corner Bracket', mode: 'cornerBracket'},
  {id: 'circleEmphasis', name: 'Circle Emphasis', mode: 'circleEmphasis'},
  {id: 'countdownRing', name: 'Countdown Ring', mode: 'countdownRing'},
  {id: 'badgePop', name: 'Badge Pop', mode: 'badgePop'},
  {id: 'sideLabel', name: 'Side Label', mode: 'sideLabel'},
  {id: 'chapterMarker', name: 'Chapter Marker', mode: 'chapterMarker'},
  {id: 'speechBubble', name: 'Speech Bubble', mode: 'speechBubble'},
  {id: 'cursorType', name: 'Typing Cursor', mode: 'cursorType'},
  {id: 'metricDelta', name: 'Metric Delta', mode: 'metricDelta'},
  {id: 'bannerSlide', name: 'Banner Slide', mode: 'bannerSlide'},
];

const fullFrame: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  overflow: 'hidden',
};

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function containsDevanagari(value: string): boolean {
  return /\p{Script=Devanagari}/u.test(value);
}

function splitGraphemes(value: string): string[] {
  const clusters: string[] = [];
  for (const character of Array.from(value)) {
    const previous = clusters[clusters.length - 1] ?? '';
    const isMarkOrJoiner = /[\p{M}\u200d]/u.test(character);
    const followsVirama = /[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0bcd\u0c4d\u0ccd\u0d4d]$/u.test(previous);
    if (clusters.length > 0 && (isMarkOrJoiner || followsVirama || previous.endsWith('\u200d'))) {
      clusters[clusters.length - 1] = previous + character;
    } else {
      clusters.push(character);
    }
  }
  return clusters;
}

function fittedFontSize(text: string, width: number, requestedSize: number, maxHeight = Number.POSITIVE_INFINITY, lineHeight = 1.12): number {
  const visibleLength = Math.max(1, Array.from(text).length);
  const lengthScale = visibleLength > 36 ? 0.72 : visibleLength > 22 ? 0.84 : 1;
  const averageGlyphEm = 0.62;
  const heightFit = Math.sqrt(maxHeight * width / (visibleLength * averageGlyphEm * lineHeight));
  return Math.max(18, Math.min(requestedSize * lengthScale, width * 0.085, heightFit));
}

function textNode(text: string, width: number, height: number, options: TextOptions = {}): React.ReactElement {
  const maxWidth = Math.max(80, Math.min(width - 40, options.width ?? width * 0.82));
  const maxHeight = height * 0.36;
  const fontSize = fittedFontSize(text, maxWidth, options.fontSize ?? 54, maxHeight, options.lineHeight ?? 1.12);
  const left = options.left === undefined ? undefined : clamp(options.left, 16, width - maxWidth - 16);
  const top = options.top === undefined ? undefined : clamp(options.top, 16, height - maxHeight - 16);
  const right = options.right === undefined ? undefined : clamp(options.right, 16, width - maxWidth - 16);
  const bottom = options.bottom === undefined ? undefined : clamp(options.bottom, 16, height - maxHeight - 16);
  return (
    <div
      data-motion-text="true"
      style={{
        position: 'absolute', left, top, right, bottom, width: maxWidth, maxWidth,
        maxHeight, boxSizing: 'border-box', overflow: 'hidden', overflowWrap: 'anywhere',
        wordBreak: 'break-word', whiteSpace: 'pre-line', fontFamily: MOTION_FONT_STACK,
        fontSize, lineHeight: options.lineHeight ?? 1.12, fontWeight: options.weight ?? 750,
        color: options.color ?? '#ffffff', textAlign: options.align ?? 'left',
        letterSpacing: options.letterSpacing, transform: options.transform, opacity: options.opacity,
      }}
    >
      {text}
    </div>
  );
}

function textPair(params: MotionParams, width: number, height: number, y: number, align: React.CSSProperties['textAlign'] = 'left'): React.ReactNode[] {
  const lineWidth = width * 0.8;
  const left = align === 'center' ? width * 0.1 : width * 0.08;
  return [
    <React.Fragment key="label">{textNode(params.label, width, height, {left, top: y, width: lineWidth, fontSize: 22 * params.scale, color: params.accent, weight: 800, align, letterSpacing: 1.5})}</React.Fragment>,
    <React.Fragment key="text">{textNode(params.text, width, height, {left, top: y + height * 0.055, width: lineWidth, fontSize: 58 * params.scale, align, lineHeight: 1.06})}</React.Fragment>,
  ];
}

function renderVisual(mode: MotionMode, params: MotionParams, frame: number, durationInFrames: number, width: number, height: number): React.ReactNode[] {
  const rawProgress = clamp(frame / Math.max(1, durationInFrames - 1));
  const progress = clamp(rawProgress * params.speed * (0.78 + params.value / 310));
  const easeOut = 1 - Math.pow(1 - progress, 3);
  const phase = rawProgress * Math.PI * 2 * params.speed;
  const size = params.scale;
  const anchorY = params.placement === 'top' ? height * 0.18 : height * 0.62;
  const barY = params.placement === 'top' ? height * 0.32 : height * 0.8;
  const cardWidth = Math.min(width * 0.82, 760 * size);
  const cardLeft = (width - cardWidth) / 2;
  const accent = params.accent;
  const valueText = params.value.toLocaleString('en-IN');
  const panel: React.CSSProperties = {
    position: 'absolute', left: cardLeft, top: anchorY, width: cardWidth,
    minHeight: height * 0.16, borderRadius: 18 * size, background: 'rgba(12, 19, 35, 0.88)',
    border: `2px solid ${accent}99`, boxShadow: `0 18px 44px rgba(0,0,0,0.28), 0 0 0 1px ${accent}33`, overflow: 'hidden',
  };
  const nodes: React.ReactNode[] = [];

  switch (mode) {
    case 'animatedCounter': {
      const count = Math.round(params.value * easeOut);
      nodes.push(<div key="card" style={panel} />);
      nodes.push(textNode(params.label, width, height, {left: cardLeft + 30, top: anchorY + 22, width: cardWidth - 60, fontSize: 22 * size, color: accent, weight: 800}));
      nodes.push(textNode(String(count), width, height, {left: cardLeft + 30, top: anchorY + 56, width: cardWidth - 60, fontSize: 82 * size, transform: `translateY(${(1 - easeOut) * 24}px)`, opacity: easeOut}));
      nodes.push(textNode(params.text, width, height, {left: cardLeft + 30, top: anchorY + 154 * size, width: cardWidth - 60, fontSize: 29 * size, weight: 550}));
      break;
    }
    case 'numberRoll': {
      const finalNumber = Math.round(params.value * 1000);
      const currentNumber = Math.floor(finalNumber * easeOut);
      nodes.push(<div key="roll-track" style={{position: 'absolute', left: width * 0.12, top: anchorY, width: width * 0.76, height: height * 0.26, borderLeft: `8px solid ${accent}`, overflow: 'hidden', transform: `translateY(${Math.sin(phase) * 8}px)`}} />);
      nodes.push(textNode(currentNumber.toLocaleString('en-IN'), width, height, {left: width * 0.16, top: anchorY + 8, width: width * 0.7, fontSize: 92 * size, transform: `translateY(${(1 - easeOut) * 75}px)`, opacity: 0.35 + easeOut * 0.65}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.16, top: anchorY + height * 0.15, width: width * 0.72, fontSize: 38 * size}));
      nodes.push(textNode(params.label, width, height, {left: width * 0.16, top: anchorY + height * 0.22, width: width * 0.72, fontSize: 21 * size, color: accent, weight: 800}));
      break;
    }
    case 'lowerThird': {
      nodes.push(<div key="plate" style={{...panel, transform: `translateX(${(1 - easeOut) * -width * 0.9})`, borderLeft: `${12 * size}px solid ${accent}`}} />);
      nodes.push(textNode(params.label, width, height, {left: cardLeft + 42, top: anchorY + 18, width: cardWidth - 72, fontSize: 20 * size, color: accent, weight: 800, opacity: easeOut}));
      nodes.push(textNode(params.text, width, height, {left: cardLeft + 42, top: anchorY + 54, width: cardWidth - 72, fontSize: 46 * size, transform: `translateX(${(1 - easeOut) * -50}px)`, opacity: easeOut}));
      break;
    }
    case 'titleReveal': {
      nodes.push(<div key="wipe" style={{position: 'absolute', left: width * 0.08, top: anchorY, width: width * 0.84, height: height * 0.22, background: `${accent}55`, transform: `scaleX(${easeOut})`, transformOrigin: 'left center', borderRadius: 8}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.1, top: anchorY + 8, width: width * 0.8, fontSize: 20 * size, color: accent, weight: 850, opacity: easeOut}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.1, top: anchorY + 44, width: width * 0.8, fontSize: 64 * size, transform: `translateX(${(1 - easeOut) * 80}px)`, opacity: easeOut}));
      break;
    }
    case 'perLetterText': {
      const devanagari = containsDevanagari(params.text);
      const units = devanagari ? params.text.split(/(\s+)/u) : splitGraphemes(params.text);
      let animatedUnitIndex = 0;
      const animatedContent = units.map((unit, index) => {
        if (!unit || (devanagari && /^\s+$/u.test(unit))) return <React.Fragment key={`space-${index}`}>{unit}</React.Fragment>;
        const unitIndex = animatedUnitIndex++;
        const delay = unitIndex / Math.max(1, units.filter((item) => item && !(devanagari && /^\s+$/u.test(item))).length) * 0.32;
        const unitProgress = clamp((rawProgress * params.speed - delay) / 0.68);
        return <span key={`${index}-${unit}`} style={{display: 'inline-block', opacity: 0.15 + unitProgress * 0.85, transform: `translateY(${(1 - unitProgress) * 24}px)`}}>{unit}</span>;
      });
      nodes.push(textNode(params.label, width, height, {left: width * 0.1, top: anchorY, width: width * 0.8, fontSize: 21 * size, color: accent, weight: 800}));
      nodes.push(<div key="letters" data-motion-text="true" style={{position: 'absolute', left: width * 0.1, top: clamp(anchorY + 40, 16, height - height * 0.36 - 16), width: width * 0.8, maxHeight: height * 0.36, overflow: 'hidden', overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'pre-wrap', fontFamily: MOTION_FONT_STACK, fontSize: fittedFontSize(params.text, width * 0.8, 60 * size, height * 0.36, 1.12), lineHeight: 1.12, fontWeight: 800, color: '#ffffff'}}>{animatedContent}</div>);
      break;
    }
    case 'arrow': {
      const shaftWidth = width * 0.54 * easeOut;
      nodes.push(<div key="shaft" style={{position: 'absolute', left: width * 0.12, top: anchorY + height * 0.16, width: shaftWidth, height: 9 * size, background: accent, borderRadius: 8, transform: `translateX(${(1 - easeOut) * -30}px)`}} />);
      nodes.push(<div key="head" style={{position: 'absolute', left: width * (0.12 + 0.54 * easeOut) - 18, top: anchorY + height * 0.16 - 13, width: 34 * size, height: 34 * size, borderTop: `${9 * size}px solid ${accent}`, borderRight: `${9 * size}px solid ${accent}`, transform: `rotate(45deg) scale(${0.5 + easeOut * 0.5})`}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.12, top: anchorY, width: width * 0.7, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.12, top: anchorY + height * 0.21, width: width * 0.75, fontSize: 42 * size}));
      break;
    }
    case 'highlightBox': {
      const boxWidth = width * (0.18 + 0.62 * easeOut);
      nodes.push(<div key="box" style={{position: 'absolute', left: width * 0.1, top: anchorY, width: boxWidth, height: height * 0.24, border: `${5 * size}px solid ${accent}`, borderRadius: 12, boxShadow: `0 0 0 8px ${accent}22`, transform: `scale(${0.84 + easeOut * 0.16})`}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.13, top: anchorY + 12, width: width * 0.72, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.13, top: anchorY + 48, width: width * 0.72, fontSize: 46 * size}));
      break;
    }
    case 'calloutLine': {
      nodes.push(<svg key="line" viewBox={`0 0 ${width} ${height}`} style={fullFrame}><path d={`M${width * 0.2},${anchorY + 110} Q${width * 0.36},${anchorY + 20} ${width * (0.22 + easeOut * 0.5)},${anchorY + 40}`} fill="none" stroke={accent} strokeWidth={5 * size} strokeDasharray="600" strokeDashoffset={600 * (1 - easeOut)} /><circle cx={width * 0.2} cy={anchorY + 110} r={10 * size} fill={accent} /></svg>);
      nodes.push(textNode(params.label, width, height, {left: width * 0.5, top: anchorY + 12, width: width * 0.4, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.5, top: anchorY + 50, width: width * 0.4, fontSize: 34 * size}));
      break;
    }
    case 'progressBar': {
      const trackWidth = width * 0.76;
      nodes.push(<div key="track" style={{position: 'absolute', left: width * 0.12, top: barY, width: trackWidth, height: 24 * size, background: 'rgba(255,255,255,0.24)', borderRadius: 24, overflow: 'hidden'}}><div style={{height: '100%', width: `${Math.min(100, easeOut * params.value)}%`, background: `linear-gradient(90deg, ${accent}, #ffffff)`, borderRadius: 24, transition: 'none'}} /></div>);
      nodes.push(textNode(params.label, width, height, {left: width * 0.12, top: barY - 62, width: trackWidth, fontSize: 21 * size, color: accent, weight: 800}));
      nodes.push(textNode(`${Math.round(easeOut * params.value)}% · ${params.text}`, width, height, {left: width * 0.12, top: barY + 36, width: trackWidth, fontSize: 28 * size}));
      break;
    }
    case 'timelineBar': {
      const x0 = width * 0.12;
      const lineWidth = width * 0.76;
      nodes.push(<div key="rail" style={{position: 'absolute', left: x0, top: anchorY + 105, width: lineWidth, height: 6 * size, background: 'rgba(255,255,255,0.55)', borderRadius: 8}} />);
      nodes.push(<div key="progress" style={{position: 'absolute', left: x0, top: anchorY + 105, width: lineWidth * easeOut, height: 6 * size, background: accent, borderRadius: 8}} />);
      for (let index = 0; index < 4; index++) {
        const mark = (index + 1) / 4;
        nodes.push(<div key={`dot-${index}`} style={{position: 'absolute', left: x0 + lineWidth * mark - 10, top: anchorY + 92, width: 24 * size, height: 24 * size, borderRadius: '50%', background: easeOut >= mark ? accent : '#ffffff', border: '3px solid #ffffff', transform: `scale(${easeOut >= mark ? 1.1 : 0.82})`}} />);
      }
      nodes.push(textNode(params.label, width, height, {left: x0, top: anchorY + 20, width: lineWidth, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: x0, top: anchorY + 52, width: lineWidth, fontSize: 40 * size}));
      nodes.push(textNode(valueText, width, height, {left: x0 + lineWidth * 0.73, top: anchorY + 125, width: lineWidth * 0.24, fontSize: 25 * size, align: 'right'}));
      break;
    }
    case 'dateStamp': {
      nodes.push(<div key="stamp" style={{position: 'absolute', left: width * 0.12, top: anchorY, width: width * 0.38, height: height * 0.22, border: `${5 * size}px solid ${accent}`, background: 'rgba(20,28,45,0.78)', transform: `rotate(${(1 - easeOut) * -12}deg) scale(${0.72 + easeOut * 0.28})`, boxShadow: `10px 10px 0 ${accent}55`}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.15, top: anchorY + 15, width: width * 0.32, fontSize: 19 * size, color: accent, weight: 850, align: 'center'}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.15, top: anchorY + 58, width: width * 0.32, fontSize: 39 * size, align: 'center'}));
      nodes.push(textNode(valueText, width, height, {left: width * 0.56, top: anchorY + 48, width: width * 0.3, fontSize: 62 * size, transform: `translateY(${(1 - easeOut) * -32}px)`}));
      break;
    }
    case 'mapPin': {
      const pinX = width * (0.22 + easeOut * 0.05);
      nodes.push(<svg key="pin" viewBox="0 0 100 130" style={{position: 'absolute', left: pinX, top: anchorY, width: 90 * size, height: 120 * size, transform: `translateY(${(1 - easeOut) * -60}px) scale(${0.75 + easeOut * 0.25})`}}><path d="M50 4C23 4 5 24 5 50c0 35 45 75 45 75s45-40 45-75C95 24 77 4 50 4z" fill={accent} stroke="#fff" strokeWidth="5"/><circle cx="50" cy="49" r="17" fill="#ffffff"/></svg>);
      nodes.push(textNode(params.label, width, height, {left: width * 0.4, top: anchorY + 20, width: width * 0.45, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.4, top: anchorY + 57, width: width * 0.48, fontSize: 39 * size}));
      break;
    }
    case 'radarPing': {
      for (let ring = 0; ring < 3; ring++) {
        const radius = (30 + ring * 54 + easeOut * 62) * size;
        nodes.push(<div key={`ring-${ring}`} style={{position: 'absolute', left: width * 0.18 - radius, top: anchorY + height * 0.12 - radius, width: radius * 2, height: radius * 2, border: `4px solid ${accent}${ring === 0 ? 'bb' : '66'}`, borderRadius: '50%', transform: `scale(${0.75 + easeOut * 0.25})`}} />);
      }
      nodes.push(<div key="ping" style={{position: 'absolute', left: width * 0.18 - 9, top: anchorY + height * 0.12 - 9, width: 18 * size, height: 18 * size, borderRadius: '50%', background: '#ffffff', boxShadow: `0 0 0 8px ${accent}88`}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.42, top: anchorY + 20, width: width * 0.46, fontSize: 21 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.42, top: anchorY + 60, width: width * 0.46, fontSize: 39 * size}));
      break;
    }
    case 'scribbleUnderline': {
      nodes.push(textNode(params.label, width, height, {left: width * 0.11, top: anchorY, width: width * 0.78, fontSize: 21 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.11, top: anchorY + 42, width: width * 0.78, fontSize: 54 * size}));
      nodes.push(<svg key="scribble" viewBox={`0 0 ${width} 64`} style={{position: 'absolute', left: width * 0.1, top: anchorY + 125, width: width * 0.8, height: 64}}><path d={`M4 34 Q${width * 0.12} ${15 + Math.sin(phase) * 10} ${width * 0.24} 35 T${width * 0.48} 35 T${width * 0.72} 34 T${width * 0.96} 31`} fill="none" stroke={accent} strokeWidth={8 * size} strokeLinecap="round" strokeDasharray={width} strokeDashoffset={width * (1 - easeOut)} /></svg>);
      break;
    }
    case 'tagLabel': {
      nodes.push(<div key="tag" style={{position: 'absolute', left: width * 0.1, top: anchorY, width: width * (0.35 + easeOut * 0.5), minHeight: 76 * size, padding: `${20 * size}px ${32 * size}px`, boxSizing: 'border-box', background: accent, color: '#142033', clipPath: 'polygon(0 0, 88% 0, 100% 50%, 88% 100%, 0 100%)', transform: `translateX(${(1 - easeOut) * -100}px)`}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.14, top: anchorY + 10, width: width * 0.68, fontSize: 19 * size, color: '#142033', weight: 850}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.14, top: anchorY + 43, width: width * 0.72, fontSize: 38 * size, color: '#142033'}));
      break;
    }
    case 'quoteMark': {
      nodes.push(<svg key="quote-shape" viewBox="0 0 180 130" style={{position: 'absolute', left: width * 0.1, top: anchorY - 32, width: 110 * size, height: 80 * size, opacity: 0.3 + easeOut * 0.6, transform: `translateY(${(1 - easeOut) * 24}px) scale(${0.82 + easeOut * 0.18})`}}><path d="M12 68C12 28 34 8 70 6v22c-16 4-22 14-23 26h25v58H12zM90 68c0-40 22-60 58-62v22c-16 4-22 14-23 26h25v58H90z" fill={accent}/></svg>);
      nodes.push(textNode(params.text, width, height, {left: width * 0.2, top: anchorY + 35, width: width * 0.68, fontSize: 48 * size, lineHeight: 1.15, opacity: easeOut, transform: `translateY(${(1 - easeOut) * 30}px)`}));
      nodes.push(textNode(params.label, width, height, {left: width * 0.2, top: anchorY + height * 0.25, width: width * 0.65, fontSize: 19 * size, color: accent, weight: 800}));
      break;
    }
    case 'statCard': {
      nodes.push(<div key="card" style={{...panel, transform: `translateY(${(1 - easeOut) * 70}px) scale(${0.92 + easeOut * 0.08})`}} />);
      nodes.push(<div key="accent" style={{position: 'absolute', left: cardLeft, top: anchorY, width: 12 * size, height: height * 0.2, background: accent, borderRadius: '18px 0 0 18px'}} />);
      nodes.push(textNode(params.label, width, height, {left: cardLeft + 35, top: anchorY + 18, width: cardWidth - 70, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(valueText, width, height, {left: cardLeft + 35, top: anchorY + 52, width: cardWidth - 70, fontSize: 68 * size}));
      nodes.push(textNode(params.text, width, height, {left: cardLeft + 35, top: anchorY + 135 * size, width: cardWidth - 70, fontSize: 27 * size, weight: 550}));
      break;
    }
    case 'wordReveal': {
      const words = params.text.split(/(\s+)/u);
      const wordCount = words.filter((word) => word && !/^\s+$/u.test(word)).length;
      let wordIndex = 0;
      const wordNodes = words.map((word, index) => {
        if (!word || /^\s+$/u.test(word)) return <React.Fragment key={`space-${index}`}>{word}</React.Fragment>;
        const revealIndex = wordIndex++;
        const wordProgress = clamp(easeOut * wordCount - revealIndex);
        return <span key={`${index}-${word}`} style={{display: 'inline-block', opacity: 0.1 + wordProgress * 0.9, transform: `translateY(${(1 - wordProgress) * 22}px)`}}>{word}</span>;
      });
      nodes.push(textNode(params.label, width, height, {left: width * 0.1, top: anchorY, width: width * 0.8, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(<div key="words" data-motion-text="true" style={{position: 'absolute', left: width * 0.1, top: clamp(anchorY + 43, 16, height - height * 0.38 - 16), width: width * 0.8, maxHeight: height * 0.38, overflow: 'hidden', overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'pre-line', fontFamily: MOTION_FONT_STACK, fontSize: fittedFontSize(params.text, width * 0.8, 58 * size, height * 0.38, 1.1), lineHeight: 1.1, fontWeight: 800, color: '#ffffff'}}>{wordNodes}</div>);
      break;
    }
    case 'tickerTape': {
      const stripWidth = width * 1.6;
      nodes.push(<div key="strip" style={{position: 'absolute', left: -stripWidth * (1 - easeOut), top: anchorY + height * 0.1, width: stripWidth, minHeight: 88 * size, background: accent, display: 'flex', alignItems: 'center', gap: 36 * size, whiteSpace: 'nowrap', overflow: 'hidden', transform: `skewX(${(1 - easeOut) * -8}deg)`}}><div style={{fontFamily: MOTION_FONT_STACK, fontWeight: 850, fontSize: 34 * size, color: '#162033', whiteSpace: 'nowrap'}}>{params.label} · {params.text} · {params.label}</div></div>);
      nodes.push(textNode(params.value.toLocaleString('en-IN'), width, height, {left: width * 0.12, top: anchorY - 45, width: width * 0.76, fontSize: 24 * size, color: accent, weight: 800}));
      break;
    }
    case 'notificationToast': {
      nodes.push(<div key="toast" style={{position: 'absolute', right: width * 0.08, top: anchorY, width: width * 0.68, minHeight: height * 0.18, borderRadius: 20 * size, padding: `${22 * size}px ${28 * size}px`, boxSizing: 'border-box', background: 'rgba(14,22,39,0.92)', border: `2px solid ${accent}`, boxShadow: '0 20px 55px rgba(0,0,0,0.35)', transform: `translateX(${(1 - easeOut) * 120}%)`}} />);
      nodes.push(<div key="dot" style={{position: 'absolute', right: width * 0.68, top: anchorY + 25, width: 18 * size, height: 18 * size, background: accent, borderRadius: '50%', transform: `scale(${0.6 + easeOut * 0.4})`}} />);
      nodes.push(textNode(params.label, width, height, {right: width * 0.13, top: anchorY + 22, width: width * 0.56, fontSize: 20 * size, color: accent, weight: 800, align: 'right'}));
      nodes.push(textNode(params.text, width, height, {right: width * 0.13, top: anchorY + 58, width: width * 0.56, fontSize: 35 * size, align: 'right'}));
      break;
    }
    case 'cornerBracket': {
      const side = Math.min(width, height) * (0.22 + easeOut * 0.08);
      const stroke = 7 * size;
      const positions: Array<React.CSSProperties> = [
        {left: width * 0.08, top: anchorY},
        {right: width * 0.08, top: anchorY, transform: 'rotate(90deg)'},
        {left: width * 0.08, bottom: height * 0.12, transform: 'rotate(-90deg)'},
        {right: width * 0.08, bottom: height * 0.12, transform: 'rotate(180deg)'},
      ];
      positions.forEach((position, index) => nodes.push(<div key={`corner-${index}`} style={{position: 'absolute', ...position, width: side, height: side, borderTop: `${stroke}px solid ${accent}`, borderLeft: `${stroke}px solid ${accent}`, opacity: 0.35 + easeOut * 0.65}} />));
      nodes.push(...textPair(params, width, height, anchorY + height * 0.07, 'center'));
      break;
    }
    case 'circleEmphasis': {
      const diameter = Math.min(width, height) * (0.16 + easeOut * 0.24);
      nodes.push(<div key="circle" style={{position: 'absolute', left: width * 0.16, top: anchorY, width: diameter, height: diameter, border: `${8 * size}px solid ${accent}`, borderRadius: '50%', transform: `scale(${0.7 + easeOut * 0.3})`, boxShadow: `0 0 0 12px ${accent}22`}} />);
      nodes.push(textNode(params.value.toLocaleString('en-IN'), width, height, {left: width * 0.19, top: anchorY + diameter * 0.32, width: diameter * 0.82, fontSize: 32 * size, align: 'center', weight: 850}));
      nodes.push(textNode(params.label, width, height, {left: width * 0.43, top: anchorY + 8, width: width * 0.46, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.43, top: anchorY + 47, width: width * 0.46, fontSize: 39 * size}));
      break;
    }
    case 'countdownRing': {
      const radius = Math.min(width, height) * 0.12;
      const remaining = Math.max(0, params.value - Math.floor(params.value * easeOut));
      nodes.push(<svg key="ring" viewBox="0 0 240 240" style={{position: 'absolute', left: width * 0.13, top: anchorY, width: radius * 2.2, height: radius * 2.2, transform: `rotate(-90deg) scale(${0.88 + easeOut * 0.12})`}}><circle cx="120" cy="120" r="95" fill="rgba(10,20,38,0.7)" stroke="rgba(255,255,255,0.35)" strokeWidth="12"/><circle cx="120" cy="120" r="95" fill="none" stroke={accent} strokeWidth="14" strokeLinecap="round" strokeDasharray="598" strokeDashoffset={598 * (1 - easeOut)}/></svg>);
      nodes.push(textNode(String(remaining), width, height, {left: width * 0.17, top: anchorY + radius * 0.74, width: radius * 1.35, fontSize: 55 * size, align: 'center'}));
      nodes.push(textNode(params.label, width, height, {left: width * 0.43, top: anchorY + 22, width: width * 0.45, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.43, top: anchorY + 60, width: width * 0.45, fontSize: 37 * size}));
      break;
    }
    case 'badgePop': {
      const badgeSize = Math.min(width, height) * (0.16 + easeOut * 0.1);
      nodes.push(<div key="badge" style={{position: 'absolute', left: width * 0.11, top: anchorY, width: badgeSize, height: badgeSize, background: accent, clipPath: 'polygon(50% 0%, 61% 31%, 95% 22%, 78% 51%, 100% 77%, 66% 77%, 50% 100%, 35% 77%, 0 78%, 22% 51%, 5% 22%, 39% 31%)', transform: `rotate(${(1 - easeOut) * -55}deg) scale(${0.5 + easeOut * 0.5})`}} />);
      nodes.push(textNode(params.value.toLocaleString('en-IN'), width, height, {left: width * 0.16, top: anchorY + badgeSize * 0.39, width: badgeSize * 0.74, fontSize: 30 * size, align: 'center', color: '#132033', weight: 900}));
      nodes.push(textNode(params.label, width, height, {left: width * 0.44, top: anchorY + 18, width: width * 0.45, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.44, top: anchorY + 55, width: width * 0.45, fontSize: 38 * size}));
      break;
    }
    case 'sideLabel': {
      nodes.push(<div key="rail" style={{position: 'absolute', left: width * 0.08, top: height * 0.12, width: 12 * size, height: height * 0.76, background: accent, borderRadius: 12, transform: `scaleY(${easeOut})`, transformOrigin: 'top'}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.13, top: anchorY, width: width * 0.7, fontSize: 21 * size, color: accent, weight: 800, letterSpacing: 1}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.13, top: anchorY + 45, width: width * 0.72, fontSize: 50 * size, transform: `translateX(${(1 - easeOut) * 40}px)`}));
      break;
    }
    case 'chapterMarker': {
      nodes.push(<div key="number" data-motion-text="true" style={{position: 'absolute', left: width * 0.11, top: anchorY, width: 100 * size, height: 100 * size, maxHeight: 100 * size, borderRadius: '50%', border: `${6 * size}px solid ${accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontFamily: MOTION_FONT_STACK, fontSize: 36 * size, fontWeight: 900, overflow: 'hidden', overflowWrap: 'anywhere'}}>{String(params.value).padStart(2, '0')}</div>);
      nodes.push(textNode(params.label, width, height, {left: width * 0.28, top: anchorY + 6, width: width * 0.62, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.28, top: anchorY + 45, width: width * 0.62, fontSize: 44 * size}));
      nodes.push(<div key="rule" style={{position: 'absolute', left: width * 0.28, top: anchorY + height * 0.2, width: width * 0.62 * easeOut, height: 4 * size, background: accent}} />);
      break;
    }
    case 'speechBubble': {
      nodes.push(<div key="bubble" style={{position: 'absolute', left: width * 0.12, top: anchorY, width: width * 0.72, minHeight: height * 0.19, padding: `${24 * size}px ${34 * size}px`, boxSizing: 'border-box', borderRadius: 28 * size, background: 'rgba(12,20,36,0.86)', border: `3px solid ${accent}`, transform: `translateY(${(1 - easeOut) * 45}px) scale(${0.94 + easeOut * 0.06})`}} />);
      nodes.push(<div key="tail" style={{position: 'absolute', left: width * 0.22, top: anchorY + height * 0.17, width: 30 * size, height: 30 * size, background: accent, clipPath: 'polygon(0 0, 100% 0, 0 100%)', transform: `rotate(${(1 - easeOut) * -10}deg)`}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.17, top: anchorY + 20, width: width * 0.62, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.17, top: anchorY + 58, width: width * 0.62, fontSize: 39 * size}));
      break;
    }
    case 'cursorType': {
      let visibleText: string;
      if (containsDevanagari(params.text)) {
        const tokens = params.text.split(/(\s+)/u);
        const totalWords = tokens.filter((token) => token && !/^\s+$/u.test(token)).length;
        const visibleWords = Math.max(1, Math.ceil(totalWords * easeOut));
        let revealed = 0;
        visibleText = tokens.reduce((text, token) => {
          if (!token || revealed >= visibleWords) return text;
          if (/^\s+$/u.test(token)) return text + token;
          revealed++;
          return text + token;
        }, '');
      } else {
        const graphemes = splitGraphemes(params.text);
        const visibleCount = Math.max(1, Math.ceil(graphemes.length * easeOut));
        visibleText = graphemes.slice(0, visibleCount).join('');
      }
      nodes.push(textNode(params.label, width, height, {left: width * 0.1, top: anchorY, width: width * 0.8, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(<div key="typed" data-motion-text="true" style={{position: 'absolute', left: width * 0.1, top: clamp(anchorY + 42, 16, height - height * 0.38 - 16), width: width * 0.8, maxHeight: height * 0.38, overflow: 'hidden', overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'pre-line', fontFamily: MOTION_FONT_STACK, fontSize: fittedFontSize(params.text, width * 0.8, 55 * size, height * 0.38, 1.12), lineHeight: 1.12, fontWeight: 800, color: '#fff'}}>{visibleText}<span style={{display: 'inline-block', width: 5 * size, height: '1em', marginLeft: 5, background: accent, opacity: rawProgress % 0.35 < 0.2 ? 0 : 1, verticalAlign: 'text-bottom'}} /></div>);
      break;
    }
    case 'metricDelta': {
      nodes.push(<div key="metric-rule" style={{position: 'absolute', left: width * 0.1, top: anchorY + height * 0.22, width: width * 0.8 * easeOut, height: 5 * size, background: accent, transformOrigin: 'left'}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.1, top: anchorY, width: width * 0.8, fontSize: 20 * size, color: accent, weight: 800}));
      nodes.push(textNode(`+${Math.round(params.value * easeOut)}%`, width, height, {left: width * 0.1, top: anchorY + 32, width: width * 0.5, fontSize: 72 * size, transform: `translateY(${(1 - easeOut) * 35}px)`}));
      nodes.push(<div key="trend" style={{position: 'absolute', left: width * 0.65, top: anchorY + 75, width: 60 * size, height: 60 * size, borderTop: `${10 * size}px solid ${accent}`, borderRight: `${10 * size}px solid ${accent}`, transform: `rotate(-45deg) scale(${0.4 + easeOut * 0.6})`}} />);
      nodes.push(textNode(params.text, width, height, {left: width * 0.1, top: anchorY + height * 0.22 + 20, width: width * 0.8, fontSize: 31 * size}));
      break;
    }
    case 'bannerSlide': {
      const bannerY = params.placement === 'top' ? height * 0.12 : height * 0.72;
      nodes.push(<div key="banner" style={{position: 'absolute', left: 0, top: bannerY, width: width * easeOut, height: height * 0.16, background: accent, transform: `skewX(${(1 - easeOut) * -10}deg)`}} />);
      nodes.push(textNode(params.label, width, height, {left: width * 0.08, top: bannerY + 10, width: width * 0.82, fontSize: 20 * size, color: '#122033', weight: 850}));
      nodes.push(textNode(params.text, width, height, {left: width * 0.08, top: bannerY + 42, width: width * 0.84, fontSize: 42 * size, color: '#122033'}));
      break;
    }
  }

  return nodes;
}

function makeMotionEngine(spec: MotionSpec): Engine<MotionParams> {
  return {
    id: spec.id,
    category: 'motion',
    name: spec.name,
    params: {
      text: {kind: 'choice', values: textValues},
      label: {kind: 'choice', values: labelValues},
      value: {kind: 'choice', values: valueValues},
      accent: {kind: 'choice', values: accentValues},
      scale: {kind: 'choice', values: scaleValues},
      speed: {kind: 'choice', values: speedValues},
      placement: {kind: 'choice', values: placementValues},
    },
    render: ({params, frame, durationInFrames, width, height, children}) => {
      const nodes = renderVisual(spec.mode, params, frame, durationInFrames, width, height);
      return (
        <AbsoluteFill data-motion-root={spec.id} data-motion-shape-count={nodes.length} style={{...fullFrame, zIndex: 10}}>
          <AbsoluteFill style={{...fullFrame, zIndex: 0}}>{children}</AbsoluteFill>
          <AbsoluteFill style={{...fullFrame, zIndex: 1}}>{nodes.map((node, index) => <React.Fragment key={`${spec.id}-${index}`}>{node}</React.Fragment>)}</AbsoluteFill>
        </AbsoluteFill>
      );
    },
  };
}

export const motionEngines: Engine<MotionParams>[] = specs.map(makeMotionEngine);
export const MOTION_ENGINE_COUNT = motionEngines.length;
