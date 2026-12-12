// src/fx/transitions/zoom.tsx — Zoom: incoming scene scales up from a chosen centre.
// Params: easing (12) x scale (5) x centre (5) x blur (4) = 1200 variants.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {applyEasing} from '../core/easing';

export type ZoomParams = {
  easing: string;
  scale: number;
  centre: string;
  blur: number;
};

export const zoomEngine: Engine<ZoomParams> = {
  id: 'zoom',
  category: 'transitions',
  name: 'Zoom',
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
    scale: {kind: 'choice', values: [1.5, 2, 3, 4, 5]},
    centre: {kind: 'choice', values: ['centre', 'top', 'bottom', 'left', 'right']},
    blur: {kind: 'choice', values: [0, 5, 10, 20]},
  },
  render: ({params, frame, durationInFrames, from, children}) => {
    const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
    const eased = applyEasing(params.easing, Math.min(1, Math.max(0, raw)));
    const remain = 1 - eased;
    const currentScale = 1 + (params.scale - 1) * remain;
    let origin = '50% 50%';
    if (params.centre === 'top') {
      origin = '50% 0%';
    } else if (params.centre === 'bottom') {
      origin = '50% 100%';
    } else if (params.centre === 'left') {
      origin = '0% 50%';
    } else if (params.centre === 'right') {
      origin = '100% 50%';
    }
    return (
      <AbsoluteFill>
        <AbsoluteFill>{from}</AbsoluteFill>
        <AbsoluteFill
          style={{
            transform: `scale(${currentScale})`,
            transformOrigin: origin,
            opacity: eased,
            filter: params.blur > 0 ? `blur(${params.blur * remain}px)` : undefined,
          }}
        >
          {children}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  },
};
