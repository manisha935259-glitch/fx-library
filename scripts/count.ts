// scripts/count.ts — Prints how many variants exist per category and in total.
// Part 0: the registry does not exist yet, so every category is 0. Part 1
// replaces this with the real registry-based count. Run with: npm run count
const CATEGORIES = [
  'transitions',
  'masks',
  'overlays',
  'motion',
  'templates',
] as const;

console.log('FX Library variant counts (Part 0 — no engines yet)');
console.log('--------------------------------------------------');
for (const category of CATEGORIES) {
  console.log(`${category.padEnd(12)} 0`);
}
console.log('--------------------------------------------------');
console.log(`${'TOTAL'.padEnd(12)} 0`);
