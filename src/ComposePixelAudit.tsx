// src/ComposePixelAudit.tsx — Sampled stills for compose demos and the transition library.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {getEngine, getVariant, listEngines} from './fx';
import {getComposeDemoTransitionVariant} from './fx/compose';

export const COMPOSE_AUDIT_PROGRESS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
export const TRANSITION_AUDIT_PROGRESS = COMPOSE_AUDIT_PROGRESS;
const FRAMES_PER_VARIANT = COMPOSE_AUDIT_PROGRESS.length;

export const ComposePixelAudit: React.FC<{variantIds: readonly string[]; overlaysEnabled: boolean}> = ({variantIds, overlaysEnabled}) => {
  const auditFrame = useCurrentFrame();
  const variantIndex = Math.floor(auditFrame / FRAMES_PER_VARIANT);
  const progressIndex = auditFrame % FRAMES_PER_VARIANT;
  const variantId = variantIds[variantIndex];
  if (!variantId) return null;
  const variant = getVariant(variantId);
  const engine = getEngine(variant.engineId);
  if (!engine || engine.category !== 'compose') throw new Error(`Compose pixel audit expected a compose variant, got ${variantId}.`);
  const progress = COMPOSE_AUDIT_PROGRESS[progressIndex] ?? 50;
  return (
    <div style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#010203'}}>
      {engine.render({params: variant.params, frame: Math.round(240 * progress / 100), durationInFrames: 241, width: 1280, height: 720, overlaysEnabled})}
    </div>
  );
};

const AUDIT_PAIRS = [
  {from: ['#e8590c', '#ffd43b'], to: ['#364fc7', '#f06595']},
  {from: ['#0b7285', '#94d82d'], to: ['#5f3dc4', '#ff922b']},
  {from: ['#c2255c', '#fcc419'], to: ['#087f5b', '#74c0fc']},
  {from: ['#343a40', '#ffa8a8'], to: ['#1864ab', '#d0bfff']},
  {from: ['#862e9c', '#91a7ff'], to: ['#a61e4d', '#8ce99a']},
] as const;

function auditScene(colors: readonly [string, string], title: string, reverse: boolean): React.ReactElement {
  return (
    <div style={{position: 'absolute', inset: 0, overflow: 'hidden', background: `linear-gradient(${reverse ? '35deg' : '145deg'}, ${colors[0]}, ${colors[1]})`, color: 'white', fontFamily: 'Arial, sans-serif'}}>
      <div style={{position: 'absolute', left: '8%', top: '11%', fontSize: 60, fontWeight: 900}}>{title}</div>
      <div style={{position: 'absolute', right: '12%', top: '21%', width: '29%', aspectRatio: '1', borderRadius: reverse ? '18%' : '50%', background: `linear-gradient(135deg, ${colors[1]}, ${colors[0]})`}} />
      <div style={{position: 'absolute', left: '12%', bottom: '15%', width: '63%', height: '9%', borderRadius: 40, background: colors[1], transform: `rotate(${reverse ? -8 : 7}deg)`}} />
      <div style={{position: 'absolute', right: '9%', bottom: '9%', fontSize: 36, fontWeight: 800}}>FULL-FRAME SCENE</div>
    </div>
  );
}

/** Audit exact registered transition variants against opaque, asymmetric A/B scene pairs. */
export const TransitionPixelAudit: React.FC<{variantIds: readonly string[]}> = ({variantIds}) => {
  const auditFrame = useCurrentFrame();
  const variantIndex = Math.floor(auditFrame / TRANSITION_AUDIT_PROGRESS.length);
  const progressIndex = auditFrame % TRANSITION_AUDIT_PROGRESS.length;
  const variantId = variantIds[variantIndex];
  if (!variantId) return null;
  const variant = getVariant(variantId);
  const engine = getEngine(variant.engineId);
  if (!engine || engine.category !== 'transitions') throw new Error(`Transition audit expected a transition variant, got ${variantId}.`);
  const pair = AUDIT_PAIRS[variantIndex % AUDIT_PAIRS.length] ?? AUDIT_PAIRS[0];
  const progress = TRANSITION_AUDIT_PROGRESS[progressIndex] ?? 50;
  const frame = Math.round(240 * progress / 100);
  return (
    <div style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#010203'}}>
      {engine.render({
        params: variant.params, frame, durationInFrames: 241, width: 1280, height: 720,
        from: auditScene(pair.from, `OUTGOING SCENE ${variantIndex + 1}`, false),
        children: auditScene(pair.to, `INCOMING SCENE ${variantIndex + 1}`, true),
      })}
    </div>
  );
};

export const TRANSITION_AUDIT_ENGINE_COUNT = listEngines('transitions').length;
