// ─────────────────────────────────────────────────────────────────────────────
// The member's own chat bubble: its words and marks on its amber (VI-079).
//
// The own bubble is brand amber, and its words were white: 2.32:1, under the
// 4.5:1 a message needs. Every label on an amber fill is near-black (OD-1), 8.14:1.
// The bubble's quieter words (the time, "edited", a voice note's length, a file's
// size, "This message was deleted") were white at 60–80 %, 2.0:1 at best; they are
// near-black at 75 %. A voice note's track is a mark, not words, and needs 3:1:
// near-black at 55 %. The discs behind the play button and a file's icon are a
// near-black tint. `own-bubble-ink.test.ts` computes each figure.
// ─────────────────────────────────────────────────────────────────────────────

/** Opacities of near-black on the own bubble's amber. */
export const OWN_BUBBLE_ALPHA = { quiet: 0.75, mark: 0.55, disc: 0.12 } as const;

/** `#RRGGBB` at `alpha`, as `#RRGGBBAA`. */
export function withAlpha(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`withAlpha needs #RRGGBB, got ${hex}`);
  return `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase()}`;
}

/** The own bubble's colours, from the scheme's near-black for amber (`onPrimary`). */
export function ownBubbleInk(onPrimary: string) {
  return {
    /** The message itself. */
    text: onPrimary,
    /** The time, "edited", a length or a size, and a deleted message's line. */
    quiet: withAlpha(onPrimary, OWN_BUBBLE_ALPHA.quiet),
    /** Marks that are not words: a voice note's track. */
    mark: withAlpha(onPrimary, OWN_BUBBLE_ALPHA.mark),
    /** The disc behind the play button or a file's icon. */
    disc: withAlpha(onPrimary, OWN_BUBBLE_ALPHA.disc),
  };
}
