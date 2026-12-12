// src/fx/core/registry.ts — Engine registry and variant indexing.
// A variant id "<engine>-<number>" maps to one exact param combination by
// mixed-radix indexing: params are taken in Object.keys order, the first
// param varies fastest. Same id always gives the same params.
import type {Category, Engine, ParamDef, ParamValue, Params, Variant} from './types';
import {CATEGORIES} from './types';
import {createRng, type Seed} from './random';

const engines = new Map<string, Engine>();

/** Register an engine. Throws if the id is already registered. */
export function registerEngine<P extends Params>(engine: Engine<P>): void {
  if (engines.has(engine.id)) {
    throw new Error(`Engine already registered: ${engine.id}`);
  }
  engines.set(engine.id, engine as Engine);
}

/** Get an engine by id, or undefined if it does not exist. */
export function getEngine(id: string): Engine | undefined {
  return engines.get(id);
}

/** List all registered engines, optionally filtered by category. */
export function listEngines(category?: Category): Engine[] {
  const all = Array.from(engines.values());
  if (!category) {
    return all;
  }
  return all.filter((engine) => engine.category === category);
}

/** Expand a param definition into its allowed values. */
export function getParamValues(def: ParamDef): ParamValue[] {
  if (def.kind === 'choice') {
    return Array.from(def.values);
  }
  const values: ParamValue[] = [];
  for (let v = def.min; v <= def.max + 1e-9; v += def.step) {
    values.push(Math.round(v * 1e9) / 1e9);
  }
  return values;
}

/** How many variants one engine has: product of its param option counts. */
export function countEngineVariants(engine: Engine): number {
  let total = 1;
  for (const key of Object.keys(engine.params)) {
    const def = engine.params[key];
    if (!def) {
      continue;
    }
    total *= getParamValues(def).length;
  }
  return total;
}

/** Decode a variant index into params (mixed-radix, first param fastest). */
export function decodeVariantIndex(engine: Engine, index: number): Params {
  const total = countEngineVariants(engine);
  if (!Number.isInteger(index) || index < 0 || index >= total) {
    throw new Error(
      `Variant index out of range for engine "${engine.id}": ${index} (valid 0..${total - 1})`,
    );
  }
  const params: Params = {};
  let rest = index;
  for (const key of Object.keys(engine.params)) {
    const def = engine.params[key];
    if (!def) {
      continue;
    }
    const values = getParamValues(def);
    params[key] = values[rest % values.length] as ParamValue;
    rest = Math.floor(rest / values.length);
  }
  return params;
}

/** Encode params back into a variant index (inverse of decodeVariantIndex). */
export function encodeVariantIndex(engine: Engine, params: Params): number {
  let index = 0;
  let multiplier = 1;
  for (const key of Object.keys(engine.params)) {
    const def = engine.params[key];
    if (!def) {
      continue;
    }
    const values = getParamValues(def);
    const position = values.indexOf(params[key] as ParamValue);
    if (position === -1) {
      throw new Error(
        `Invalid value for param "${key}" of engine "${engine.id}": ${String(params[key])}`,
      );
    }
    index += position * multiplier;
    multiplier *= values.length;
  }
  return index;
}

/** Format a variant id: "<engine>-<number>", number zero-padded to 5 digits. */
export function formatVariantId(engineId: string, index: number): string {
  return `${engineId}-${String(index).padStart(5, '0')}`;
}

/** Parse a variant id into engine id + index. Throws on bad format. */
export function parseVariantId(id: string): {engineId: string; index: number} {
  const dash = id.lastIndexOf('-');
  if (dash <= 0) {
    throw new Error(`Invalid variant id: ${id} (expected "<engine>-<number>")`);
  }
  const engineId = id.slice(0, dash);
  const index = Number(id.slice(dash + 1));
  if (!Number.isInteger(index) || index < 0) {
    throw new Error(`Invalid variant id: ${id} (number part must be a non-negative integer)`);
  }
  return {engineId, index};
}

/** Build a variant object from an engine and an index. */
export function buildVariant(engine: Engine, index: number): Variant {
  return {
    id: formatVariantId(engine.id, index),
    engineId: engine.id,
    index,
    params: decodeVariantIndex(engine, index),
  };
}

/** Get one variant by its id, e.g. getVariant("fade-00123"). Throws if unknown. */
export function getVariant(id: string): Variant {
  const {engineId, index} = parseVariantId(id);
  const engine = engines.get(engineId);
  if (!engine) {
    throw new Error(`Unknown engine in variant id: ${id}`);
  }
  return buildVariant(engine, index);
}

/** List every variant in a category. */
export function listVariants(category: Category): Variant[] {
  const result: Variant[] = [];
  for (const engine of listEngines(category)) {
    const total = countEngineVariants(engine);
    for (let i = 0; i < total; i++) {
      result.push(buildVariant(engine, i));
    }
  }
  return result;
}

/** How many variants exist in a category. */
export function countVariants(category: Category): number {
  let total = 0;
  for (const engine of listEngines(category)) {
    total += countEngineVariants(engine);
  }
  return total;
}

/** How many variants exist across all categories. */
export function countTotalVariants(): number {
  let total = 0;
  for (const category of CATEGORIES) {
    total += countVariants(category);
  }
  return total;
}

/**
 * Pick one variant from a category using a seed. Same seed = same variant.
 * The pick is uniform across all variants in the category.
 */
export function pickVariant(category: Category, seed: Seed): Variant {
  const categoryEngines = listEngines(category);
  const total = countVariants(category);
  if (total === 0) {
    throw new Error(`No variants in category: ${category}`);
  }
  const rng = createRng(seed);
  let pick = Math.floor(rng() * total);
  for (const engine of categoryEngines) {
    const size = countEngineVariants(engine);
    if (pick < size) {
      return buildVariant(engine, pick);
    }
    pick -= size;
  }
  throw new Error(`pickVariant failed for category: ${category}`);
}
