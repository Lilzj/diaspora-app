// ─────────────────────────────────────────────────────────────────────────────
// Served icon names never reach the screen as words
//
// The creator catalogue and the guide categories send icon *names*. Printed in
// a <Text> they read as words: "compass Start here", "pen Craft", a course tile
// reading "com / pass" (visual audit VI-057, 8 Dec 2026). These are the names
// the backend seeds today (Diaspora.Modules.Creator's catalogue seeder and the
// Guides category contributors); each must come back as something drawn.
// ─────────────────────────────────────────────────────────────────────────────

import { servedIcon } from '@/lib/platform/served-icon';

const CREATOR_NAMES = ['book', 'calendar', 'compass', 'graduation-cap', 'library', 'pen', 'shield', 'star', 'user-plus', 'users'];
const GUIDE_CATEGORY_NAMES = [
  'backpack', 'bank', 'briefcase', 'building-columns', 'bus', 'coins', 'compass', 'device-mobile', 'dots', 'globe',
  'graduation-cap', 'heart-pulse', 'home', 'hourglass', 'passport', 'plug', 'receipt', 'scale', 'shield',
  'shopping-bag', 'siren', 'storefront', 'stroller', 'sun', 'users',
];

describe('servedIcon', () => {
  it.each([...new Set([...CREATOR_NAMES, ...GUIDE_CATEGORY_NAMES])])('draws "%s" as an emoji, not the word', (name) => {
    const drawn = servedIcon(name, 'FALLBACK');
    expect(drawn).not.toBe('FALLBACK');
    expect(drawn).not.toMatch(/^[a-z][a-z0-9_-]*$/i);
  });

  it('gives the fallback for a name it does not know, rather than the name', () => {
    expect(servedIcon('wizard-hat', '📘')).toBe('📘');
  });

  it('keeps an emoji the server sent as it is', () => {
    expect(servedIcon('🎓', '📘')).toBe('🎓');
  });
});
