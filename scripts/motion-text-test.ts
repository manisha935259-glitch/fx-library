// scripts/motion-text-test.ts — Shared text-test constants and tofu comparison helper.
import {PNG} from 'pngjs';

export const HINDI_TEXT_SAMPLE = 'भारत की अंतरिक्ष यात्रा\nक्ष त्र ज्ञ श्र द्य';
export const ENGLISH_TEXT_SAMPLE = 'Voyager 1 - 24,000,000 km';

export type TofuComparison = {meanDifference: number; changedPixels: number; comparedPixels: number};

/** Compare raster output exactly enough to catch an all-tofu Hindi render. */
export function compareHindiToMissingGlyph(hindiPng: Buffer, missingGlyphPng: Buffer): TofuComparison {
  const hindi = PNG.sync.read(hindiPng);
  const missing = PNG.sync.read(missingGlyphPng);
  if (hindi.width !== missing.width || hindi.height !== missing.height) {
    throw new Error(`Hindi/tofu render dimensions differ: ${hindi.width}x${hindi.height} vs ${missing.width}x${missing.height}`);
  }
  let channelDifference = 0;
  let changedPixels = 0;
  const comparedPixels = hindi.width * hindi.height;
  for (let y = 0; y < hindi.height; y++) {
    for (let x = 0; x < hindi.width; x++) {
      const offset = (y * hindi.width + x) * 4;
      let pixelDifference = 0;
      for (let channel = 0; channel < 3; channel++) {
        pixelDifference += Math.abs((hindi.data[offset + channel] ?? 0) - (missing.data[offset + channel] ?? 0));
      }
      channelDifference += pixelDifference;
      if (pixelDifference > 3) changedPixels++;
    }
  }
  return {meanDifference: channelDifference / (comparedPixels * 3 * 255), changedPixels, comparedPixels};
}
