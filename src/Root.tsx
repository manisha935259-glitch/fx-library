// src/Root.tsx — Composition list for the test still and transition preview.
import React from 'react';
import {Composition} from 'remotion';
import {TestStill} from './TestStill';
import {FXPreview} from './FXPreview';
import {OverlayPixelAudit} from './OverlayPixelAudit';
import {MotionPixelAudit} from './MotionPixelAudit';
import {CameraPixelAudit, CAMERA_AUDIT_PROGRESS_FRAMES} from './CameraPixelAudit';
import {SequencePixelAudit, SEQUENCE_PIXEL_RENDER_FRAMES} from './SequencePixelAudit';
import {ComposePixelAudit, COMPOSE_AUDIT_PROGRESS, TransitionPixelAudit, TRANSITION_AUDIT_PROGRESS} from './ComposePixelAudit';
import {ArtifactImageAudit, PreviewPage, PreviewPageSelfTest} from './PreviewPage';
import type {PreviewPageProps} from './PreviewPage';
import {countVariants} from './fx';
import {OVERLAY_VISIBILITY_AUDIT_CONFIG} from './fx/overlays/auditConfig';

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
        durationInFrames={241}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{category: 'transitions', variantId: 'fade-00000'}}
      />
      <Composition
        id="FXPreviewPage"
        component={PreviewPage}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={920}
        defaultProps={{category: '', engineName: '', variantId: '', paramsText: '', frames: []} satisfies PreviewPageProps}
      />
      <Composition
        id="FXArtifactImageAudit"
        component={ArtifactImageAudit}
        durationInFrames={1}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{src: ''}}
      />
      <Composition
        id="FXPreviewPageSelfTest"
        component={PreviewPageSelfTest}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={920}
      />
      <Composition
        id="OverlayPixelAudit"
        component={OverlayPixelAudit}
        durationInFrames={countVariants('overlays') * OVERLAY_VISIBILITY_AUDIT_CONFIG.progressFrames.length}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="MotionPixelAudit"
        component={MotionPixelAudit}
        durationInFrames={countVariants('motion') * OVERLAY_VISIBILITY_AUDIT_CONFIG.progressFrames.length}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="CameraPixelAudit"
        component={CameraPixelAudit}
        durationInFrames={countVariants('camera') * CAMERA_AUDIT_PROGRESS_FRAMES.length}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="SequencePixelAudit"
        component={SequencePixelAudit}
        durationInFrames={countVariants('sequence') * SEQUENCE_PIXEL_RENDER_FRAMES.length}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="ComposePixelAudit"
        component={ComposePixelAudit}
        durationInFrames={countVariants('compose') * COMPOSE_AUDIT_PROGRESS.length}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{variantIds: ['roadmapCameraOverlay-00000'], overlaysEnabled: true}}
      />
      <Composition
        id="TransitionPixelAudit"
        component={TransitionPixelAudit}
        durationInFrames={countVariants('transitions') * TRANSITION_AUDIT_PROGRESS.length}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{variantIds: ['fade-00000']}}
      />
    </>
  );
};
