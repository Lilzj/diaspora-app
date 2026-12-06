/**
 * When a custom map marker may stop re-drawing itself.
 *
 * **Why this exists (6 Dec 2026).** On Android, react-native-maps draws a custom marker into a
 * bitmap. With `tracksViewChanges` off from the first render, that bitmap can be taken before the
 * text inside the marker has laid out. On an Android 14 emulator every cluster bubble drew as a
 * bare disc with no number: 3,209 orange pixels and not one white one where the count belonged,
 * so a services total over Mauritius said nothing about how many services were there.
 *
 * Leaving tracking on is no answer either. It re-rasterises every marker on every frame, which is
 * what made the map janky on Android in the first place. So a marker tracks for a moment after its
 * content changes, long enough for the text to draw into the bitmap, and then freezes.
 */
import { useEffect, useState } from 'react';

/** How long a marker keeps re-drawing after its content changes. */
export const MARKER_SETTLE_MS = 500;

/**
 * Whether a marker should track view changes right now: true when it first renders and whenever
 * `contentKey` changes, false once {@link MARKER_SETTLE_MS} has passed without a change.
 *
 * `contentKey` must change whenever what the marker draws changes, such as its count, its colour or
 * its badge, or the frozen bitmap would keep showing the old content.
 */
export function useTracksUntilDrawn(contentKey: string): boolean {
  // The content that has had time to draw. Tracking is "the content on screen is not that one",
  // so a change starts tracking on the same render, with no state to reset, and only the timer
  // ever writes state.
  const [settledKey, setSettledKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSettledKey(contentKey), MARKER_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [contentKey]);

  return settledKey !== contentKey;
}
