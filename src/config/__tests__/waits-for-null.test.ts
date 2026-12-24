// ─────────────────────────────────────────────────────────────────────────────
// The lint rule against waits that look for null still finds one (24 Dec 2026)
//
// No test waits like that any more, so lint is just as green when the rule finds
// nothing at all, after an upgrade of ESLint or an edit to its selector. Only
// this notices. Why such a wait fails at random is in `eslint.config.js`.
// ─────────────────────────────────────────────────────────────────────────────

import { Linter } from 'eslint/universal';
import { parser } from 'typescript-eslint';
import config from '../../../eslint.config.js';

const RULE = 'no-restricted-syntax';
const forTests = config.find(({ files }) => files?.includes('**/__tests__/**'));

/** What the rule says of one line, read with the parser that lint reads the tests with. */
function refusals(line: string): string[] {
  const found = new Linter().verify(line, {
    languageOptions: { parser },
    rules: { [RULE]: forTests?.rules?.[RULE] },
  });
  return found.map(({ message }) => message);
}

it.each([
  "waitFor(() => expect(screen.queryByText('Saving')).toBeNull())",
  "waitFor(() => expect(screen.queryByText('Saving')).toBeFalsy(), { timeout: 20000 })",
  "waitFor(() => { expect(within(row).queryByRole('button')).toBeUndefined(); })",
  "waitFor(() => expect(queryByText('Saving')).toBeNull())",
])('refuses %s', (line) => {
  expect(refusals(line)).toEqual([expect.stringContaining('`.not.toBeOnTheScreen()`')]);
});

it.each([
  "waitFor(() => expect(screen.queryByText('Saving')).not.toBeOnTheScreen())",
  // Not an element, so there is little to print.
  'waitFor(() => expect(result.current.error).toBeNull())',
  // One look, which does not have to wait.
  "expect(screen.queryByText('Saving')).toBeNull()",
])('allows %s', (line) => {
  expect(refusals(line)).toEqual([]);
});
