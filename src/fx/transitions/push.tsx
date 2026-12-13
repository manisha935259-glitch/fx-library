// src/fx/transitions/push.tsx — Push: both scenes move together in one direction.
// Params: direction (4) x easing (12) x color (8) x blur (4) = 1536 variants.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {getMotionProgress} from '../core/easing';

export type PushParams = {
  direction: string;
  easing: string;
  color: string;
  blur: number;
};

export function getPushProgress(easing: string, raw: number): number {
  // Back easings can overshoot; clamping preserves a continuous full-frame handoff.
  return Math.min(1, Math.max(0, getMotionProgress(easing, raw)));
}

export const pushEngine: Engine<PushParams> = {
  id: 'push',
  category: 'transitions',
  name: 'Push',
  params: {
    direction: {kind: 'choice', values: ['up', 'down', 'left', 'right']},
    easing: {
      kind: 'choice',
      values: [
        'linear', 'easeInQuad', 'easeOutQuad', 'easeInOutQuad',
        'easeInCubic', 'easeOutCubic', 'easeInOutCubic',
        'easeInOutExpo', 'easeOutExpo', 'easeInQuart',
        'easeOutBack', 'easeInOutBack',
      ],
    },
    color: {
      kind: 'choice',
      values: ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#00ffff', '#ffff00'],
    },
    blur: {kind: 'choice', values: [0, 5, 10, 20]},
  },
  render: ({params, frame, durationInFrames, width, height, from, children}) => {
    const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
    const eased = getPushProgress(params.easing, raw);
    const remain = 1 - eased;
    let inX = 0;
    let inY = 0;
    let outX = 0;
    let outY = 0;
    if (params.direction === 'left') {
      inX = remain * width;
      outX = -eased * width;
    } else if (params.direction === 'right') {
      inX = -remain * width;
      outX = eased * width;
    } else if (params.direction === 'up') {
      inY = remain * height;
      outY = -eased * height;
    } else {
      inY = -remain * height;
      outY = eased * height;
    }
    return (
      <AbsoluteFill style={{backgroundColor: params.color}}>
        <AbsoluteFill style={{transform: `translate(${outX}px, ${outY}px)`}}>
          {from}
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            transform: `translate(${inX}px, ${inY}px)`,
            filter: params.blur > 0 ? `blur(${params.blur * remain}px)` : undefined,
          }}
        >
          {children}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  },
};
