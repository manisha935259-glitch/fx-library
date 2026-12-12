// src/fx/index.ts — Public entry for the FX library: exports core + every engine.
// Importing this file registers all engines. Later parts add more engines here.
import {registerEngine} from './core/registry';
import {fadeEngine} from './transitions/fade';

registerEngine(fadeEngine);

export const FX_LIBRARY_VERSION = '0.1.0-part1';

export {CATEGORIES} from './core/types';
export type {Category, Engine, EngineRenderProps, ParamDef, ParamValue, Params, Variant} from './core/types';
export {createRng, hashSeed, pickOne, randomInt} from './core/random';
export type {Seed} from './core/random';
export {EASINGS, EASING_NAMES, applyEasing} from './core/easing';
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
