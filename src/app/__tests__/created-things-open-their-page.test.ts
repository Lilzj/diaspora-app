/**
 * A create flow opens what it made, and only the provider wizard ends on
 * listing success (13 Dec 2026).
 *
 * `/listing-success` is the provider wizard's result page: it reads the new
 * business's id and whether it went live. A one-off event's "Done" opened it with
 * neither, so an organiser read "we could not make it public just now" and
 * "Verify your business identity", and its "Open my draft" went Home. The series
 * and organisation flows fell back to it whenever the server sent no id.
 *
 * Read from the source, as `event-create-contract.test.ts` reads these wizards:
 * driving six steps of a form to press its last button would test the form. What
 * the button does is `openCreatedButton`'s, tested in `navigation.test.ts`.
 */
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync(path: string, encoding: string): string };
const path = require('path') as {
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
};

const SRC = path.join(process.cwd(), 'src');
const code = (file: string) => withoutComments(fs.readFileSync(file, 'utf8'));
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

it('is opened by the provider wizard alone', () => {
  const openers = filesUnder(SRC).filter((file) => code(file).includes("'/listing-success'")).map(name);

  expect(openers).toEqual(['app/(tabs)/post.tsx']);
});

describe('each create flow opens what it made, on the page where a draft is published', () => {
  const EVENT = code(path.join(SRC, 'app', 'community-life', 'event', 'create.tsx'));
  const ORGANISATION = code(path.join(SRC, 'app', 'community-life', 'org', 'create.tsx'));

  it('a one-off event', () => {
    expect(EVENT).toMatch(/openCreatedButton\(createdEvent\.id \? `\/community-life\/event\/\$\{createdEvent\.id\}`/);
  });

  it('a series', () => {
    expect(EVENT).toMatch(/openCreatedButton\(created\.id \? `\/community-life\/series\/\$\{created\.id\}`/);
  });

  it('an organisation', () => {
    expect(ORGANISATION).toMatch(/openCreatedButton\(organizationId \? `\/community-life\/org\/\$\{organizationId\}`/);
  });
});
