/**
 * `SCHEME_VARS` holds `global.css`'s colour variables, for scoping a scheme to
 * part of the screen with NativeWind's `vars()` (the guide reader's reading
 * themes). Both are generated from tokens.ts; this reads the stylesheet as the
 * app ships it and fails if the two schemes there and here ever disagree, in
 * either direction.
 */

// Node's globals declared locally, as props-width-ceiling does: adding "node"
// to the tsconfig `types` field breaks `__DEV__` in other suites.
declare const __dirname: string;
declare const require: (id: string) => unknown;

const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as { join: (...parts: string[]) => string };

import { SCHEME_VARS } from '@/design-system/scheme-vars';
import { withoutComments } from '@/lib/__tests__/support/source-text';

// The shared reader, as every guard here strips comments (source-text.test.ts);
// global.css has no `//` in it for the reader to mistake for one.
const CSS = withoutComments(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'global.css'), 'utf8'));

function variables(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--color-[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim().replace(/\s+/g, ' ');
  return out;
}

const darkStart = CSS.indexOf('@media (prefers-color-scheme: dark)');
const LIGHT = variables(CSS.slice(0, darkStart));
const DARK = variables(CSS.slice(darkStart));

describe('SCHEME_VARS matches global.css', () => {
  it('found both schemes in the stylesheet', () => {
    expect(darkStart).toBeGreaterThan(0);
    expect(Object.keys(LIGHT).length).toBeGreaterThanOrEqual(19);
    expect(Object.keys(DARK).length).toBeGreaterThanOrEqual(19);
  });

  it('light', () => {
    expect(SCHEME_VARS.light).toEqual(LIGHT);
  });

  it('dark', () => {
    expect(SCHEME_VARS.dark).toEqual(DARK);
  });
});
