// ─────────────────────────────────────────────────────────────────────────────
// The secret scan runs where it is enforced, over every commit (BSEC-008)
//
// ── What this holds ─────────────────────────────────────────────────────────
//
// The `Secret scan` step in `.github/workflows/ci.yml` runs gitleaks over every
// commit reachable from HEAD. Three things about it are facts of the file
// rather than of one run, and this holds all three:
//
// - It is in `static-and-unit`. The branch ruleset on master requires
//   `Typecheck and unit tests` by name, so a scan in any other job would be
//   advisory: a red check that does not block the merge.
// - It reads the whole history. A default checkout is one commit deep, and
//   without `--log-opts=HEAD` gitleaks reads every ref the checkout fetched,
//   branches nobody is merging included. Measured on gitleaks 8.30.1, its
//   default is every ref.
// - The binary it runs is checked against the digest published beside it.
//
// What a file cannot show is one run's output. gitleaks exits 0 when git itself
// fails, so the step fails on a shallow clone, a logged error or a run that
// reports no commits scanned.
//
// ── Why .gitleaksignore is held to one shape ────────────────────────────────
//
// gitleaks also accepts an entry without its commit, `file:rule:line`, and
// ignores that line in every commit, commits not yet written included.
// Measured on 8.30.1: one such entry silenced a finding in every commit that
// holds it. An entry of that shape would let a real secret through the day
// somebody pastes one onto a line a test value once held.
// ─────────────────────────────────────────────────────────────────────────────

declare const __dirname: string;

const { readFileSync }: { readFileSync(p: string, e: string): string } = require('fs');
const { join }: { join(...parts: string[]): string } = require('path');

const ROOT = join(__dirname, '..', '..', '..');

function lines(relative: string): string[] {
  return readFileSync(join(ROOT, relative), 'utf8').split(/\r?\n/);
}

/** One job's lines from the workflow, comment lines dropped. */
function job(key: string): string {
  const all = lines('.github/workflows/ci.yml');
  const start = all.indexOf(`  ${key}:`);
  if (start < 0) {
    throw new Error(`.github/workflows/ci.yml defines no job ${key}`);
  }
  const body: string[] = [];
  for (const line of all.slice(start + 1)) {
    if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(line)) {
      break;
    }
    if (!line.trimStart().startsWith('#')) {
      body.push(line);
    }
  }
  return body.join('\n');
}

const FINGERPRINT = /^[0-9a-f]{40}:[^:\s]+:[a-z0-9-]+:[0-9]+$/;

describe('the secret scan (BSEC-008)', () => {
  const required = job('static-and-unit');

  it('runs in the job the branch ruleset requires', () => {
    expect(required).toMatch(/gitleaks"? git /);
  });

  it('reads every commit reachable from HEAD', () => {
    // The setting as a YAML key, not as a substring: the step's own error
    // message names `fetch-depth: 0`, so a substring check passed with the
    // setting deleted.
    expect(required).toMatch(/^\s*fetch-depth: 0\s*$/m);
    expect(required).toContain('--log-opts=HEAD');
  });

  it('checks the binary against its published digest', () => {
    expect(required).toContain('sha256sum --check');
  });

  it('ignores only named lines of named commits', () => {
    const entries = lines('.gitleaksignore')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#'));

    expect(entries.length).toBeGreaterThan(0);
    expect(entries.filter((entry) => !FINGERPRINT.test(entry))).toEqual([]);
  });
});
