// src/ComposePixelAudit.tsx — Sampled stills for the registered compose demo engines.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {getEngine, getVariant} from './fx';

export const COMPOSE_AUDIT_PROGRESS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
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
    <div style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#ff00ff'}}>
      {engine.render({params: variant.params, frame: Math.round(240 * progress / 100), durationInFrames: 241, width: 1280, height: 720, overlaysEnabled})}
    </div>
  );
};
