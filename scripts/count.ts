// scripts/count.ts — Prints how many variants exist per category and in total.
// Uses the real registry from src/fx/index.ts. Run with: npm run count
import {CATEGORIES, countTotalVariants, countVariants, listEngines} from '../src/fx/index';

console.log('FX Library variant counts');
console.log('--------------------------------------------------');
for (const category of CATEGORIES) {
  const engines = listEngines(category).length;
  const variants = countVariants(category);
  console.log(
    `${category.padEnd(12)} engines=${String(engines).padEnd(4)} variants=${variants}`,
  );
}
console.log('--------------------------------------------------');
console.log(`${'TOTAL'.padEnd(12)} variants=${countTotalVariants()}`);
