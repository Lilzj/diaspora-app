/**
 * Writes global.css's token block and src/design-system/theme.generated.json
 * from src/design-system/tokens.ts.
 *
 * tokens.ts is TypeScript, and this repository has no TypeScript runner but
 * Jest (no ts-node, no tsx), so this runs the theme-sync test in write mode:
 * the same code that checks the files in CI is the code that writes them.
 *
 *     npm run tokens:sync
 */
process.env.SYNC_TOKENS = '1';

require('jest')
  .run(['--runTestsByPath', 'src/design-system/__tests__/theme-sync.test.ts', '--runInBand'])
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
