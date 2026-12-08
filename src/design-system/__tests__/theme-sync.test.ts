/**
 * The class system's theme is generated from `tokens.ts` — visual audit, Wave 1.
 *
 * The audit found the same role resolving to different colours in the two
 * styling systems (VI-015): `global.css` and `tailwind.config.js` each held their
 * own copy of the values, "taken from tokens.ts" by hand, and the copies had
 * drifted. Now `tokens.ts` is the only place a value is written. This test
 * renders what the two files must contain and fails if either differs.
 *
 * Fix a failure with `npm run tokens:sync`, which runs this file with
 * SYNC_TOKENS=1 so it writes the files instead of comparing them.
 */
import {
  GENERATED_END,
  GENERATED_START,
  renderCssBlock,
  tailwindTheme,
} from '@/design-system/theme-export';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as {
  readFileSync: (p: string, enc: string) => string;
  writeFileSync: (p: string, data: string) => void;
};
const path = require('path') as { join: (...parts: string[]) => string };

const ROOT = process.cwd();
const CSS_PATH = path.join(ROOT, 'global.css');
const THEME_PATH = path.join(ROOT, 'src', 'design-system', 'theme.generated.json');
const WRITE = process.env.SYNC_TOKENS === '1';

/** Line endings are Git's business (autocrlf), not the theme's. */
const lf = (text: string) => text.replace(/\r\n/g, '\n');

/** Keep a file's own line endings when writing it back. */
function writeLike(file: string, previous: string, next: string) {
  fs.writeFileSync(file, previous.includes('\r\n') ? next.replace(/\n/g, '\r\n') : next);
}

function withGeneratedBlock(css: string): string {
  const start = css.indexOf(GENERATED_START);
  const end = css.indexOf(GENERATED_END);
  if (start < 0 || end < start) {
    throw new Error('global.css has lost its tokens:start / tokens:end markers.');
  }
  return css.slice(0, start) + renderCssBlock() + css.slice(end + GENERATED_END.length);
}

describe('the theme generated from tokens.ts', () => {
  it('is what global.css declares', () => {
    const css = lf(fs.readFileSync(CSS_PATH, 'utf8'));
    const expected = withGeneratedBlock(css);
    if (WRITE) {
      writeLike(CSS_PATH, fs.readFileSync(CSS_PATH, 'utf8'), expected);
      return;
    }
    // Run `npm run tokens:sync` if this fails.
    expect(css).toBe(expected);
  });

  it('is what tailwind.config.js reads', () => {
    const expected = `${JSON.stringify(tailwindTheme(), null, 2)}\n`;
    if (WRITE) {
      let previous = '';
      try {
        previous = fs.readFileSync(THEME_PATH, 'utf8');
      } catch {
        // First run: nothing to keep the line endings of.
      }
      writeLike(THEME_PATH, previous, expected);
      return;
    }
    // Run `npm run tokens:sync` if this fails.
    expect(lf(fs.readFileSync(THEME_PATH, 'utf8'))).toBe(expected);
  });

  it('reaches Tailwind unchanged', () => {
    if (WRITE) return;
    const config = require(path.join(ROOT, 'tailwind.config.js')) as {
      theme: { extend: Record<string, unknown> };
    };
    const theme = tailwindTheme();
    expect(config.theme.extend.colors).toEqual(theme.colors);
    expect(config.theme.extend.fontSize).toEqual(theme.fontSize);
    expect(config.theme.extend.spacing).toEqual(theme.spacing);
    expect(config.theme.extend.borderRadius).toEqual(theme.borderRadius);
  });
});
