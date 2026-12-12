// src/Root.tsx — Composition list for the test still and transition preview.
import React from 'react';
import {Composition} from 'remotion';
import {TestStill} from './TestStill';
import {FXPreview} from './FXPreview';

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
        id="FXPreview"
        component={FXPreview}
        durationInFrames={101}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{category: 'transitions', variantId: 'fade-00000'}}
      />
    </>
  );
};
