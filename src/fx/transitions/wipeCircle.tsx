// src/fx/transitions/wipeCircle.tsx — Circle wipe: a circle grows from a centre point.
// Params: easing (12) x color (8) x blur (4) x centre (5) = 1920 variants.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {applyEasing} from '../core/easing';

export type WipeCircleParams = {
  easing: string;
  color: string;
  blur: number;
  centre: string;
};

export const wipeCircleEngine: Engine<WipeCircleParams> = {
  id: 'wipeCircle',
  category: 'transitions',
  name: 'Circle Wipe',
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
    color: {
      kind: 'choice',
      values: ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#00ffff', '#ffff00'],
    },
    blur: {kind: 'choice', values: [0, 5, 10, 20]},
    centre: {kind: 'choice', values: ['centre', 'top', 'bottom', 'left', 'right']},
  },
  render: ({params, frame, durationInFrames, from, children}) => {
    const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
    const eased = applyEasing(params.easing, Math.min(1, Math.max(0, raw)));
    let pos = '50% 50%';
    if (params.centre === 'top') {
      pos = '50% 0%';
    } else if (params.centre === 'bottom') {
      pos = '50% 100%';
    } else if (params.centre === 'left') {
      pos = '0% 50%';
    } else if (params.centre === 'right') {
      pos = '100% 50%';
    }
    const radius = eased * 150;
    return (
      <AbsoluteFill>
        <AbsoluteFill>{from}</AbsoluteFill>
        <AbsoluteFill
          style={{
            clipPath: `circle(${radius}% at ${pos})`,
            filter: params.blur > 0 ? `blur(${params.blur}px)` : undefined,
          }}
        >
          {children}
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            backgroundColor: params.color,
            opacity: eased < 1 ? 1 : 0,
            clipPath: `circle(${radius}% at ${pos})`,
          }}
        />
      </AbsoluteFill>
    );
  },
};
