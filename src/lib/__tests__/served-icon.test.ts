// ─────────────────────────────────────────────────────────────────────────────
// Served icon names never reach the screen as words
//
// The creator catalogue and the guide categories send icon *names*. Printed in
// a <Text> they read as words: "compass Start here", "pen Craft", a course tile
// reading "com / pass" (visual audit VI-057, 8 Dec 2026). These are the names
// the backend seeds today (Diaspora.Modules.Creator's catalogue seeder and the
// Guides category contributors), and the emoji older rows and Trust's badge
// labels carry. Since Wave 2c each comes back as an Ionicons name that `Icon`
// draws, and only one Ionicons has: any other name draws a "?".
// ─────────────────────────────────────────────────────────────────────────────

import IONICONS from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json';
import { servedIconName } from '@/lib/platform/served-icon';

const CREATOR_NAMES = ['book', 'calendar', 'compass', 'graduation-cap', 'library', 'pen', 'shield', 'star', 'user-plus', 'users'];
const GUIDE_CATEGORY_NAMES = [
  'backpack', 'bank', 'briefcase', 'building-columns', 'bus', 'coins', 'compass', 'device-mobile', 'dots', 'globe',
  'graduation-cap', 'heart-pulse', 'home', 'hourglass', 'passport', 'plug', 'receipt', 'scale', 'shield',
  'shopping-bag', 'siren', 'storefront', 'stroller', 'sun', 'users',
];
/** Emoji older rows carry, and the ones Trust's badge labels lead with, some with U+FE0F. */
const LEGACY_EMOJI = [
  '📚', '🎓', '🎯', '🏁', '📘', '🏅', '🎖️', '🏆', '📱', '📧', '🆔', '📷', '💼', '🛡️', '🧭', '🏢', '🏛️', '🌱',
  '⚖️', '🌍',
];
/** What each entry of the trust journey carries (`TrustEventTypes.IconFor`), 24 Dec 2026. */
const JOURNEY = {
  Join: '👋', VerificationSubmitted: '📤', VerificationApproved: '🛡️', VerificationPartiallyApproved: '🧩',
  VerificationRejected: '⚠️', VerificationExpired: '⏳', VerificationRevoked: '🚫', Country: '🌍', Identity: '🆔',
  Phone: '📱', Badge: '🏅', Expert: '⭐', Appeal: '📄', AppealResolved: '⚖️', Violation: '❗', Reinstated: '✅',
};

/** A glyph Ionicons has, which is what `Icon` can draw. */
const isIonicon = (name: string) => Object.prototype.hasOwnProperty.call(IONICONS, name);

describe('servedIconName', () => {
  it.each([...new Set([...CREATOR_NAMES, ...GUIDE_CATEGORY_NAMES])])('draws "%s" as an Ionicons glyph, not the word', (name) => {
    const drawn = servedIconName(name, 'help-circle-outline');
    expect(drawn).not.toBe('help-circle-outline');
    expect(isIonicon(drawn)).toBe(true);
  });

  it('draws each name of one list as a different glyph', () => {
    const drawn = GUIDE_CATEGORY_NAMES.map((name) => servedIconName(name, 'help-circle-outline'));
    expect(new Set(drawn).size).toBe(GUIDE_CATEGORY_NAMES.length);
  });

  it.each([...new Set([...LEGACY_EMOJI, ...Object.values(JOURNEY)])])('draws the emoji %s as an Ionicons glyph, never as the emoji', (emoji) => {
    const drawn = servedIconName(emoji, 'help-circle-outline');
    expect(drawn).not.toBe('help-circle-outline');
    expect(isIonicon(drawn)).toBe(true);
  });

  it('puts a tick in the trust journey only beside what was approved or given back', () => {
    const ticked = Object.entries(JOURNEY).filter(([, emoji]) =>
      servedIconName(emoji, 'help-circle-outline').includes('checkmark')
    );
    expect(ticked.map(([kind]) => kind)).toEqual(['VerificationApproved', 'Reinstated']);
  });

  it('reads an emoji the same with or without its variation selector', () => {
    expect(servedIconName('🛡️', 'help-circle-outline')).toBe('shield-checkmark-outline');
    expect(servedIconName('🛡', 'help-circle-outline')).toBe('shield-checkmark-outline');
  });

  it('gives the fallback for a name or an emoji it does not know, rather than passing it on', () => {
    expect(servedIconName('wizard-hat', 'book-outline')).toBe('book-outline');
    expect(servedIconName('constructor', 'book-outline')).toBe('book-outline');
    expect(servedIconName('🦄', 'book-outline')).toBe('book-outline');
    // A flag is a country's own mark; no icon stands for it.
    expect(servedIconName('🇳🇬', 'earth-outline')).toBe('earth-outline');
  });

  it('gives the fallback when the server sent nothing', () => {
    expect(servedIconName(null, 'flag-outline')).toBe('flag-outline');
    expect(servedIconName(undefined, 'flag-outline')).toBe('flag-outline');
    expect(servedIconName('  ', 'flag-outline')).toBe('flag-outline');
  });
});
