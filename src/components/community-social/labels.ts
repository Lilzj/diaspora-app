// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Wording for the community social graph (Wave D-2b)
//
// Every vocabulary in `types/community-social.ts` is **open** — the named
// members are what this client has seen, and `GET /community/capabilities` is
// the authority. So none of the maps below may be exhaustive, and none of them
// may be a lookup that returns `undefined` and renders as a blank chip.
//
// `humanise` is the fallback and it is the point of this file: a category the
// platform adds tomorrow renders as "Market prices" rather than as nothing at
// all, and nobody has to ship a release for a word.
//
// The spellings are the trap. This module's enums are **camelCase** —
// `marketPrices`, `safetyAlert`, `verifiedMembers`, `hateSpeech` — where every
// other list surface in this application uses kebab-cased slugs. Nothing here
// normalises them; a `marketPrices` that became `market-prices` on the way to a
// filter is a 400, not a near miss.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  CommunityPostCategory,
  CommunityPostUrgency,
  CommunityPostVisibility,
  CommunityReactionKey,
} from '@/types/community-social';
import type { IconName } from '@/components/Icon';
import { fixedColours, palettes, statusColours } from '@/design-system/tokens';

/**
 * A camelCase wire value as a sentence-cased phrase.
 *
 * The fallback for every map below. `marketPrices` becomes "Market prices",
 * `hateSpeech` becomes "Hate speech", and a value nobody has seen yet becomes
 * something a member can read instead of an empty space.
 */
export function humanise(value: string | null | undefined): string {
  // Tolerates a missing value: a label is never worth crashing a list over.
  const spaced = (value ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim()
    .toLowerCase();
  if (spaced.length === 0) return value ?? '';
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// Icon names, not emoji (Wave 2c, VI-010): an emoji draws in the font's own
// colours and cannot follow the colour scheme. Draw them with `<Icon>`; a name
// inside `<Text>` prints the word.
const CATEGORY_ICONS: Record<string, IconName> = {
  general: 'chatbubble-outline',
  marketPrices: 'cart-outline',
  safetyAlert: 'alert-circle-outline',
  jobLead: 'briefcase-outline',
  housingTip: 'home-outline',
  question: 'help-circle-outline',
};

/** An icon for a category, or a neutral one for a category we have not met. */
export function categoryIcon(category: CommunityPostCategory | null): IconName {
  if (!category) return 'chatbubble-outline';
  return CATEGORY_ICONS[category] ?? 'chatbubble-outline';
}

export function categoryLabel(category: CommunityPostCategory | null): string {
  if (!category) return 'Community';
  return humanise(category);
}

/**
 * The colours an urgency draws in.
 *
 * Literal hex rather than tokens because these four are semantic constants that
 * must not follow a theme: an emergency is red in both schemes, and the same
 * four values are already spelled out in `UpdateCard` for the same reason.
 */
const URGENCY_STYLES: Record<string, { text: string; background: string; border: string }> = {
  // Solid, with white text, so they read the same in both schemes. The pale
  // fills with dark text glared in dark mode (Android UAT, 3 Nov 2026).
  emergency: { text: fixedColours.white, background: statusColours.error.solid, border: statusColours.error.solid },
  urgent: { text: fixedColours.white, background: statusColours.warning.solid, border: statusColours.warning.solid },
  normal: { text: fixedColours.white, background: palettes.neutral[600], border: palettes.neutral[600] },
  // `low` is a real level and had no entry, so it fell through to `normal`'s
  // styling and was indistinguishable from it. `elevated` had an entry and is
  // not a level the platform has ever had.
  low: { text: fixedColours.white, background: palettes.neutral[500], border: palettes.neutral[500] },
};

export function urgencyStyle(urgency: CommunityPostUrgency | null): {
  text: string;
  background: string;
  border: string;
} {
  if (!urgency) return URGENCY_STYLES.normal;
  return URGENCY_STYLES[urgency] ?? URGENCY_STYLES.normal;
}

/**
 * Whether an urgency is worth a badge.
 *
 * `normal` is the overwhelming majority and a badge on it is noise that makes
 * the two that matter harder to see.
 */
export function isUrgencyWorthBadging(urgency: CommunityPostUrgency | null): boolean {
  return urgency !== null && urgency !== 'normal';
}

/**
 * Who the member is telling, in their words rather than the enum's.
 *
 * `custom` is in the union because the wire declares it and is **never
 * offered** — there is no route that creates a visibility rule, so a post with
 * `custom` names a rule that cannot exist. It is spelled here anyway because a
 * post created before that was understood still has to render as something.
 */
const VISIBILITY_LABELS: Record<string, string> = {
  public: 'Everyone',
  followers: 'Followers',
  verifiedMembers: 'Verified members',
  communityVerified: 'Community-verified members',
  custom: 'A custom audience',
};

export function visibilityLabel(visibility: CommunityPostVisibility): string {
  return VISIBILITY_LABELS[visibility] ?? humanise(visibility);
}

/**
 * The icon a reaction draws, by its key: outlined, and filled once it is the
 * member's own.
 *
 * The reactions are a fixed set of platform kinds, so each key has its icon
 * here. `capabilities.reactions[].glyph` is the server's emoji for the same key
 * and is no longer drawn (Wave 2c, VI-010): an emoji cannot follow the colour
 * scheme. The capabilities still decide **which** reactions a bar offers and
 * what each is called; a bar built from this map instead would offer a reaction
 * the server refuses or hide one it accepts. A key the deployment added that we
 * have never seen draws a star until it gets an icon of its own.
 */
// Distinct per key (14 Oct 2026): helpful and like were both 👍 on the server
// and on screen.
const REACTION_ICONS: Record<string, { icon: IconName; mine: IconName }> = {
  like: { icon: 'thumbs-up-outline', mine: 'thumbs-up' },
  helpful: { icon: 'hand-left-outline', mine: 'hand-left' },
  useful: { icon: 'bulb-outline', mine: 'bulb' },
  confirmed: { icon: 'checkmark-circle-outline', mine: 'checkmark-circle' },
  disputed: { icon: 'warning-outline', mine: 'warning' },
  celebrate: { icon: 'sparkles-outline', mine: 'sparkles' },
  support: { icon: 'people-outline', mine: 'people' },
  insightful: { icon: 'bulb-outline', mine: 'bulb' },
};

const UNKNOWN_REACTION: { icon: IconName; mine: IconName } = { icon: 'star-outline', mine: 'star' };

export function reactionIcon(key: CommunityReactionKey, mine = false): IconName {
  const icons = REACTION_ICONS[key] ?? UNKNOWN_REACTION;
  return mine ? icons.mine : icons.icon;
}

/** "just now", "4h ago". The same shape the rest of the application uses. */
export function relativeTime(iso: string | null): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';

  const minutes = Math.floor((Date.now() - then) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;

  return new Date(then).toLocaleDateString();
}
