// src/fx/transitions/wipe.tsx — Wipe: a coloured edge sweeps across revealing the new scene.
// Params: direction (4) x easing (12) x color (8) x blur (4) = 1536 variants.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {applyEasing} from '../core/easing';

export type WipeParams = {
  direction: string;
  easing: string;
  color: string;
  blur: number;
};

export const wipeEngine: Engine<WipeParams> = {
  id: 'wipe',
  category: 'transitions',
  name: 'Wipe',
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
  render: ({params, frame, durationInFrames, from, children}) => {
    const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
    const eased = applyEasing(params.easing, Math.min(1, Math.max(0, raw)));
    const pct = eased * 100;
    let clip = 'inset(0 100% 0 0)';
    if (params.direction === 'left') {
      clip = `inset(0 ${100 - pct}% 0 0)`;
    } else if (params.direction === 'right') {
      clip = `inset(0 0 0 ${100 - pct}%)`;
    } else if (params.direction === 'up') {
      clip = `inset(${100 - pct}% 0 0 0)`;
    } else {
      clip = `inset(0 0 ${100 - pct}% 0)`;
    }
    return (
      <AbsoluteFill>
        <AbsoluteFill>{from}</AbsoluteFill>
        <AbsoluteFill
          style={{
            clipPath: clip,
            filter: params.blur > 0 ? `blur(${params.blur}px)` : undefined,
          }}
        >
          {children}
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            backgroundColor: params.color,
            opacity: eased < 1 ? 1 : 0,
            clipPath: clip,
          }}
        />
      </AbsoluteFill>
    );
  },
};
