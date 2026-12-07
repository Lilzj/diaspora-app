/**
 * A map layer's note can be closed (6 Dec 2026).
 *
 * Picking a layer drew its note over the bottom half of the map, and nothing but choosing "None"
 * took it away. The note is still shown in full when a layer is picked, because §23, §25 and §26
 * require what the figures cannot tell you to be read with them; a member can now close it.
 */
import { act, renderHook } from '@testing-library/react-native';
import { useClosableLayerNote } from '@/lib/maps/layer-note';
import { withoutComments } from '@/lib/__tests__/support/source-text';
import { APP_ROOT, screenSource } from '@/lib/__tests__/support/screen-files';
import type { MapLayerId } from '@/types/maps';

type Props = { layer: MapLayerId | null; notice: string | null };

function noteFor(initialProps: Props) {
  return renderHook(({ layer, notice }: Props) => useClosableLayerNote(layer, notice), { initialProps });
}

describe("a map layer's note", () => {
  it('is open when a layer is picked', () => {
    const { result } = noteFor({ layer: 'housing-price', notice: null });

    expect(result.current.isOpen).toBe(true);
  });

  it('is not open while no layer is on', () => {
    const { result } = noteFor({ layer: null, notice: null });

    expect(result.current.isOpen).toBe(false);
  });

  it('closes, and stays closed while its layer stays on', () => {
    const { result, rerender } = noteFor({ layer: 'housing-price', notice: null });

    act(() => result.current.close());
    expect(result.current.isOpen).toBe(false);

    rerender({ layer: 'housing-price', notice: null });
    expect(result.current.isOpen).toBe(false);
  });

  it("opens for another layer, whose note has not been read", () => {
    const { result, rerender } = noteFor({ layer: 'housing-price', notice: null });
    act(() => result.current.close());

    rerender({ layer: 'community-activity', notice: null });

    expect(result.current.isOpen).toBe(true);
  });

  it('opens again when a layer is picked, even the one already on', () => {
    const { result } = noteFor({ layer: 'housing-price', notice: null });
    act(() => result.current.close());

    act(() => result.current.reopen());

    expect(result.current.isOpen).toBe(true);
  });

  it('shows a notice that replaces a closed legend, so a refusal is never hidden', () => {
    const { result, rerender } = noteFor({ layer: 'housing-price', notice: null });
    act(() => result.current.close());

    rerender({ layer: 'housing-price', notice: 'This layer could not be loaded just now.' });

    expect(result.current.isOpen).toBe(true);
  });
});

describe('the map screen', () => {
  const source = withoutComments(screenSource(`${APP_ROOT}/map/index.tsx`));

  // Each pattern stays inside its own element: it may not run past that element's `/>`.
  it('lets the legend be closed', () => {
    expect(source).toMatch(/<HeatMapLegend\b(?:(?!\/>)[\s\S])*onClose=\{layerNote\.close\}/);
  });

  it('lets the notice in its place be closed', () => {
    expect(source).toMatch(/<HeatLayerNotice\b(?:(?!\/>)[\s\S])*onClose=\{layerNote\.close\}/);
  });

  it('draws neither once closed, and draws them nowhere else', () => {
    expect(source).toMatch(/const layerNoteCard = !layerNote\.isOpen \? null :/);
    expect(source.match(/<HeatMapLegend\b/g)?.length).toBe(1);
    expect(source.match(/<HeatLayerNotice\b/g)?.length).toBe(1);
  });

  it('opens the note again whenever a layer is picked', () => {
    expect(source).toMatch(/<LayerPicker\b(?:(?!\/>)[\s\S])*layerNote\.reopen\(\)/);
  });
});
