// src/fx/transitions/spin.tsx — Spin: incoming scene rotates in while scaling up.
// Params: easing (12) x turns (4) x direction (2) x scale (4) x color (8) = 3072 variants.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {applyEasing} from '../core/easing';

export type SpinParams = {
  easing: string;
  turns: number;
  direction: string;
  scale: number;
  color: string;
};

export const spinEngine: Engine<SpinParams> = {
  id: 'spin',
  category: 'transitions',
  name: 'Spin',
  params: {
    easing: {
      kind: 'choice',
      values: [
        'linear', 'easeInQuad', 'easeOutQuad', 'easeInOutQuad',
        'easeInCubic', 'easeOutCubic', 'easeInOutCubic',
        'easeInOutExpo', 'easeOutExpo', 'easeInQuart',
        'easeOutBack', 'easeInOutBack',
      ],
    },
    turns: {kind: 'choice', values: [0.5, 1, 2, 3]},
    direction: {kind: 'choice', values: ['cw', 'ccw']},
    scale: {kind: 'choice', values: [1, 1.5, 2, 3]},
    color: {
      kind: 'choice',
      values: ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#00ffff', '#ffff00'],
    },
  },
  render: ({params, frame, durationInFrames, from, children}) => {
    const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
    const eased = applyEasing(params.easing, Math.min(1, Math.max(0, raw)));
    const remain = 1 - eased;
    const sign = params.direction === 'cw' ? 1 : -1;
    const angle = sign * params.turns * 360 * remain;
    const currentScale = 1 + (params.scale - 1) * remain;
    return (
      <AbsoluteFill style={{backgroundColor: params.color}}>
        <AbsoluteFill>{from}</AbsoluteFill>
        <AbsoluteFill
          style={{
            transform: `rotate(${angle}deg) scale(${currentScale})`,
            opacity: eased,
          }}
        >
          {children}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  },
};
