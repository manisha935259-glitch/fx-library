// src/fx/index.ts — Public entry for the FX library: exports core + every engine.
// Importing this file registers all engines. Parts 2–6 add engines by category.
import {registerEngine} from './core/registry';
import {fadeEngine} from './transitions/fade';
import {slideEngine} from './transitions/slide';
import {pushEngine} from './transitions/push';
import {zoomEngine} from './transitions/zoom';
import {spinEngine} from './transitions/spin';
import {wipeEngine} from './transitions/wipe';
import {wipeCircleEngine} from './transitions/wipeCircle';
import {specialTransitionEngines} from './transitions/special';
import {maskEngines} from './masks';
import {overlayEngines} from './overlays';
import {motionEngines} from './motion';
import {cameraEngines} from './camera';
import {sequenceEngines} from './sequence';
import {composeEngines} from './compose';

registerEngine(fadeEngine);
registerEngine(slideEngine);
registerEngine(pushEngine);
registerEngine(zoomEngine);
registerEngine(spinEngine);
registerEngine(wipeEngine);
registerEngine(wipeCircleEngine);
for (const engine of specialTransitionEngines) {
  registerEngine(engine);
}
for (const engine of maskEngines) {
  registerEngine(engine);
}
for (const engine of overlayEngines) {
  registerEngine(engine);
}
for (const engine of motionEngines) {
  registerEngine(engine);
}
for (const engine of cameraEngines) {
  registerEngine(engine);
}
for (const engine of sequenceEngines) {
  registerEngine(engine);
}
for (const engine of composeEngines) {
  registerEngine(engine);
}

export const FX_LIBRARY_VERSION = '0.6.0-compose';

export {CATEGORIES} from './core/types';
export type {Category, Engine, EngineRenderProps, ParamDef, ParamValue, Params, Variant} from './core/types';
export {createRng, hashSeed, pickOne, randomInt} from './core/random';
export type {Seed} from './core/random';
export {EASINGS, EASING_NAMES, applyEasing, getMotionProgress} from './core/easing';
export type {EasingFn} from './core/easing';
export {
  buildVariant,
  countEngineVariants,
  countTotalVariants,
  countVariants,
  decodeVariantIndex,
  encodeVariantIndex,
  formatVariantId,
  getEngine,
  getParamValues,
  getVariant,
  listEngines,
  listVariants,
  parseVariantId,
  pickVariant,
  registerEngine,
} from './core/registry';
export {fadeEngine} from './transitions/fade';
export type {FadeParams} from './transitions/fade';
export {slideEngine} from './transitions/slide';
export type {SlideParams} from './transitions/slide';
export {pushEngine} from './transitions/push';
export type {PushParams} from './transitions/push';
export {zoomEngine} from './transitions/zoom';
export type {ZoomParams} from './transitions/zoom';
export {spinEngine} from './transitions/spin';
export type {SpinParams} from './transitions/spin';
export {wipeEngine} from './transitions/wipe';
export type {WipeParams} from './transitions/wipe';
export {wipeCircleEngine} from './transitions/wipeCircle';
export type {WipeCircleParams} from './transitions/wipeCircle';
export {specialTransitionEngines, SPECIAL_TRANSITION_ENGINE_COUNT} from './transitions/special';
export type {SpecialTransitionParams} from './transitions/special';
export {maskEngines, MASK_ENGINE_COUNT} from './masks';
export type {MaskParams} from './masks';
export {overlayEngines, OVERLAY_ENGINE_COUNT} from './overlays';
export type {OverlayParams} from './overlays';
export {motionEngines, MOTION_ENGINE_COUNT, MOTION_FONT_STACK} from './motion';
export type {MotionParams} from './motion';
export {cameraEngines, CAMERA_ENGINE_COUNT, CAMERA_FONT_STACK} from './camera';
export type {CameraParams} from './camera';
export {sequenceEngines, SEQUENCE_ENGINE_COUNT} from './sequence';
export {SAMPLE_SEQUENCE_ITEMS} from './sequence/sampleItems';
export type {SequenceItem, SequenceLayoutName, SequenceParams} from './sequence';
export {getSequenceLayoutPoints, sequenceFrameState} from './sequence';
export {composeEngines, COMPOSE_DEMOS, DEFAULT_MAX_COMPOSE_LAYERS, renderComposeDemo, renderComposeScene, renderComposeTransition, getComposeDemoTextArea} from './compose';
export type {ComposeCategory, ComposeDemoId, ComposeLayer, ComposeScene, ComposeTextArea, ComposeTransition, ComposeVariantSource} from './compose';
