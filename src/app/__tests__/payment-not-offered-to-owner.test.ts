/**
 * A payment is never offered to the person it would pay (13 Dec 2026).
 *
 * Seen on the device: a seller's own listing offered "Pay Rs 5000 with Diaspora".
 * The listing screen already hid Call and Message seller from its seller (16 Oct
 * 2026), but its payment asked `isPurchasable`, which reads the listing and never
 * who is looking. The housing deposit and an event's ticket had the same gap: a
 * landlord was offered their own deposit, and an organiser who marked themselves
 * Going was offered their own ticket.
 *
 * Each screen already knows who owns what it shows; the payment now asks too.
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

/** Each screen that offers a payment, and the name it gives "the viewer owns this". */
const OWNER: Record<string, string> = {
  'app/community-life/event/[id].tsx': 'isOrganiser',
  'app/community-life/occurrence/[id].tsx': 'organiser',
  'app/housing/[id].tsx': 'isOwner',
  'app/marketplace/[id].tsx': 'canManage',
};

const OFFERS = /<(SubjectPaymentButton|EventEntryPayment)\b/;
/** Draws the button for two screens, which know who is looking. */
const SHARED = 'components/community/EventEntryPayment.tsx';

it('knows every screen that offers a payment', () => {
  // A new payment button needs its owner check named here.
  const payers = filesUnder(SRC).filter((file) => OFFERS.test(code(file))).map(name).filter((file) => file !== SHARED);

  expect(payers.sort()).toEqual(Object.keys(OWNER).sort());
});

describe.each(Object.entries(OWNER))('%s', (file, owner) => {
  // `\r?`: the checkout is CRLF, and a kept `\r` would hide every line's end.
  const lines = code(path.join(SRC, file)).split(/\r?\n/);

  it(`works out ${owner} from who is looking`, () => {
    expect(lines.some((line) => line.includes(`const ${owner} =`))).toBe(true);
  });

  it(`draws no payment button when ${owner}`, () => {
    const buttons = lines.flatMap((line, index) => (OFFERS.test(line) ? [index] : []));
    expect(buttons.length).toBeGreaterThan(0);

    for (const index of buttons) {
      // The JSX condition that draws it: the nearest `{… ? (` above the button.
      const condition = lines.slice(0, index).reverse().find((line) => /^\s*\{.*\?\s*\($/.test(line));
      expect(condition).toMatch(new RegExp(`!${owner}\\b`));
    }
  });
});
