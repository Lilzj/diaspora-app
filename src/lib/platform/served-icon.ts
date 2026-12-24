// ─────────────────────────────────────────────────────────────────────────────
// An icon the server sent, as the Ionicons glyph `Icon` draws
//
// The creator catalogue names its icons ("library", "star", "graduation-cap")
// where older rows carry an emoji. A name printed in a <Text> reads as a word:
// the "Ten guides" badge showed "library" (UAT, 3 Nov 2026). The Guides
// categories name theirs the same way ("passport", "coins",
// "building-columns"), and Creator Academy, the course page and Discover →
// Guides printed them as words — "compass Start here", "pen Craft", a course
// tile reading "com / pass" (visual audit VI-057, 8 Dec 2026).
//
// They were drawn as emoji until Wave 2c (9 Dec 2026), which draws every icon
// through `Icon`. So a served name, or the emoji an older row carries, becomes
// an Ionicons name here. Anything this file does not know gets the caller's
// fallback rather than a guess: Ionicons draws a "?" for a name it lacks.
// ─────────────────────────────────────────────────────────────────────────────

import type { IconName } from '@/components/Icon';

/** The icon names the creator catalogue and the guide categories serve, as Ionicons names. */
const SERVED_ICON_NAMES: Record<string, IconName> = {
  // Creator catalogue (milestones, challenges, Academy sections and courses)
  book: 'book-outline',
  library: 'library-outline',
  star: 'star-outline',
  users: 'people-outline',
  'user-plus': 'person-add-outline',
  'graduation-cap': 'school-outline',
  compass: 'compass-outline',
  calendar: 'calendar-outline',
  shield: 'shield-checkmark-outline',
  pen: 'pencil-outline',
  // Guide categories (Diaspora.Modules.Guides category contributors). Banking sits
  // in one list with Government Services, and Student Life with Education, so
  // each pair draws two different glyphs.
  backpack: 'library-outline',
  bank: 'card-outline',
  briefcase: 'briefcase-outline',
  'building-columns': 'business-outline',
  bus: 'bus-outline',
  coins: 'cash-outline',
  'device-mobile': 'phone-portrait-outline',
  dots: 'ellipsis-horizontal-circle-outline',
  globe: 'globe-outline',
  'heart-pulse': 'medkit-outline',
  home: 'home-outline',
  hourglass: 'hourglass-outline',
  passport: 'id-card-outline',
  plug: 'flash-outline',
  receipt: 'receipt-outline',
  scale: 'scale-outline',
  'shopping-bag': 'bag-handle-outline',
  siren: 'alert-circle-outline',
  storefront: 'storefront-outline',
  stroller: 'happy-outline',
  sun: 'sunny-outline',
};

/**
 * The emoji older catalogue rows carry, the ones Trust puts in front of its
 * badge labels (`BadgeLabels.For`), and those of the trust journey
 * (`TrustEventTypes.IconFor`), as Ionicons names. Keyed without the U+FE0F
 * variation selector, which a stored emoji may or may not have.
 */
const LEGACY_EMOJI_ICON_NAMES: Record<string, IconName> = {
  '📖': 'book-outline',
  '📘': 'book-outline',
  '📚': 'library-outline',
  '⭐': 'star-outline',
  '👥': 'people-outline',
  '🤝': 'people-outline',
  '🎓': 'school-outline',
  '🎒': 'library-outline',
  '🧭': 'compass-outline',
  '📅': 'calendar-outline',
  '🛡': 'shield-checkmark-outline',
  '✍': 'pencil-outline',
  '🏦': 'card-outline',
  '💼': 'briefcase-outline',
  '🏛': 'business-outline',
  '🏢': 'business-outline',
  '🚌': 'bus-outline',
  '💰': 'cash-outline',
  '📱': 'phone-portrait-outline',
  '🗂': 'folder-open-outline',
  '🌍': 'earth-outline',
  '🏥': 'medkit-outline',
  '🏠': 'home-outline',
  '⏳': 'hourglass-outline',
  '🛂': 'id-card-outline',
  '🆔': 'id-card-outline',
  '🪪': 'id-card-outline',
  '🔌': 'flash-outline',
  '🧾': 'receipt-outline',
  '⚖': 'scale-outline',
  '🛍': 'bag-handle-outline',
  '🚨': 'alert-circle-outline',
  '🏪': 'storefront-outline',
  '👶': 'happy-outline',
  '☀': 'sunny-outline',
  '🎯': 'flag-outline',
  '🏁': 'flag-outline',
  '🏅': 'ribbon-outline',
  '🎖': 'ribbon-outline',
  '🏆': 'trophy-outline',
  '📧': 'mail-outline',
  '✉': 'mail-outline',
  '📷': 'camera-outline',
  '✅': 'checkmark-circle',
  '🌱': 'leaf-outline',
  '👋': 'hand-left-outline',
  '📤': 'paper-plane-outline',
  '🧩': 'extension-puzzle-outline',
  '⚠': 'warning-outline',
  '🚫': 'ban-outline',
  '📄': 'document-text-outline',
  '❗': 'alert-circle-outline',
};

/** A word made of letters, digits and dashes: an icon name, not an emoji. */
const ICON_NAME = /^[a-z][a-z0-9_-]*$/i;

/** U+FE0F, which asks for an emoji's coloured form. Some stored emoji carry it. */
const VARIATION_SELECTOR = String.fromCharCode(0xfe0f);

/** The map's own entry, so a name such as "constructor" is not read off the prototype. */
function entry(map: Record<string, IconName>, key: string): IconName | undefined {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

/**
 * The Ionicons name for an icon the server sent: a catalogue name, or the emoji
 * an older row carries. Never an emoji and never a name Ionicons lacks: anything
 * else, a flag included, gets `fallback`.
 */
export function servedIconName(icon: string | null | undefined, fallback: IconName): IconName {
  const trimmed = icon?.trim();
  if (!trimmed) return fallback;
  if (ICON_NAME.test(trimmed)) return entry(SERVED_ICON_NAMES, trimmed.toLowerCase()) ?? fallback;
  return entry(LEGACY_EMOJI_ICON_NAMES, trimmed.split(VARIATION_SELECTOR).join('')) ?? fallback;
}

/** True for a flag: a pair of regional indicator letters. */
export function isFlagEmoji(emoji: string): boolean {
  return Array.from(emoji).some((char) => {
    const point = char.codePointAt(0) ?? 0;
    return point >= 0x1f1e6 && point <= 0x1f1ff;
  });
}

/**
 * Splits a leading emoji (or flag) off a label: "📱 Phone Verified" →
 * `{ emoji: '📱', text: 'Phone Verified' }`. Trust composes its labels with
 * the emoji in front, so a screen that draws its own icon would show two.
 * A first word with any Latin letter or digit is text, and the label is
 * returned whole.
 */
export function splitLeadingEmoji(label: string): { emoji: string | null; text: string } {
  const trimmed = label.trim();
  const space = trimmed.indexOf(' ');
  if (space <= 0) return { emoji: null, text: trimmed };

  const first = trimmed.slice(0, space);
  if (/[A-Za-z0-9À-ɏ]/.test(first)) return { emoji: null, text: trimmed };

  let rest = trimmed.slice(space + 1).trim();
  // A country-scoped award is the flag, then the badge's own emoji and name.
  const next = splitLeadingEmoji(rest);
  if (next.emoji) rest = next.text;

  return { emoji: first, text: rest };
}
