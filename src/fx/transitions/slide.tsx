// src/fx/transitions/slide.tsx — Slide: incoming scene slides in over the outgoing one.
// Params: direction (4) x easing (12) x blur (4) x scale (4) = 768 variants.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {applyEasing} from '../core/easing';

export type SlideParams = {
  direction: string;
  easing: string;
  blur: number;
  scale: number;
};

export const slideEngine: Engine<SlideParams> = {
  id: 'slide',
  category: 'transitions',
  name: 'Slide',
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
    blur: {kind: 'choice', values: [0, 5, 10, 20]},
    scale: {kind: 'choice', values: [1, 1.05, 1.1, 1.2]},
  },
  render: ({params, frame, durationInFrames, width, height, from, children}) => {
    const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
    const eased = applyEasing(params.easing, Math.min(1, Math.max(0, raw)));
    const remain = 1 - eased;
    let x = 0;
    let y = 0;
    if (params.direction === 'left') {
      x = remain * width;
    } else if (params.direction === 'right') {
      x = -remain * width;
    } else if (params.direction === 'up') {
      y = remain * height;
    } else {
      y = -remain * height;
    }
    const currentScale = 1 + (params.scale - 1) * remain;
    return (
      <AbsoluteFill>
        <AbsoluteFill>{from}</AbsoluteFill>
        <AbsoluteFill
          style={{
            transform: `translate(${x}px, ${y}px) scale(${currentScale})`,
            filter: params.blur > 0 ? `blur(${params.blur * remain}px)` : undefined,
          }}
        >
          {children}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  },
};
