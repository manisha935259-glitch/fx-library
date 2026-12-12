// src/Root.tsx — Composition list for the test still and transition preview.
import React from 'react';
import {Composition} from 'remotion';
import {TestStill} from './TestStill';
import {TransitionPreview} from './TransitionPreview';

export const Root: React.FC = () => {
  return (
    <>
      <Composition
        id="TestStill"
        component={TestStill}
        durationInFrames={30}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="TransitionPreview"
        component={TransitionPreview}
        durationInFrames={101}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{variantId: 'fade-00000'}}
      />
    </>
  );
};
