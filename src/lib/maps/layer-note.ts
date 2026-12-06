/**
 * Whether a map layer's note is open (6 Dec 2026).
 *
 * Picking a layer opens its note over the bottom of the map: the colour key, where the figures come
 * from and what they cannot tell you, shown in full because §23, §25 and §26 require it. The note had
 * no way to close, so a member who had read it lost half the map for as long as the layer stayed on.
 *
 * Closing hides that note only. A note is named by its layer and by what it says, so a different note
 * opens by itself: another layer's, or a notice that takes the legend's place when the layer cannot be
 * loaded. An earlier close never hides a refusal. Picking a layer, even the one already on, opens its
 * note again.
 */
import { useCallback, useState } from 'react';
import type { MapLayerId } from '@/types/maps';

export function useClosableLayerNote(
  layer: MapLayerId | null,
  notice: string | null
): { isOpen: boolean; close: () => void; reopen: () => void } {
  const [closed, setClosed] = useState<string | null>(null);
  const note = layer ? `${layer}|${notice ?? 'legend'}` : null;

  const close = useCallback(() => setClosed(note), [note]);
  const reopen = useCallback(() => setClosed(null), []);

  return { isOpen: note !== null && note !== closed, close, reopen };
}
