/**
 * A custom map marker draws its content before it freezes (6 Dec 2026).
 *
 * On Android a custom marker is drawn into a bitmap. With tracking off from the first render, the
 * bitmap was frozen before the count had laid out, and every total drew as a bare disc.
 */
import { act, renderHook } from '@testing-library/react-native';
import { MARKER_SETTLE_MS, useTracksUntilDrawn } from '@/lib/maps/marker-snapshot';
import { withoutComments } from '@/lib/__tests__/support/source-text';

const fs = require('fs') as { readFileSync(p: string, e: string): string };
const path = require('path') as { join(...s: string[]): string };

describe('when a marker may stop re-drawing', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('tracks when it first renders, so its text can draw into the bitmap', () => {
    const { result } = renderHook(() => useTracksUntilDrawn('3:provider'));

    expect(result.current).toBe(true);
  });

  it('freezes once its content has had time to draw', () => {
    const { result } = renderHook(() => useTracksUntilDrawn('3:provider'));

    act(() => {
      jest.advanceTimersByTime(MARKER_SETTLE_MS);
    });

    expect(result.current).toBe(false);
  });

  it('tracks again when what it draws changes, then freezes again', () => {
    const { result, rerender } = renderHook(({ content }: { content: string }) => useTracksUntilDrawn(content), {
      initialProps: { content: '3:provider' },
    });
    act(() => {
      jest.advanceTimersByTime(MARKER_SETTLE_MS);
    });
    expect(result.current).toBe(false);

    rerender({ content: '4:provider' });
    expect(result.current).toBe(true);

    act(() => {
      jest.advanceTimersByTime(MARKER_SETTLE_MS);
    });
    expect(result.current).toBe(false);
  });

  it('stays frozen while nothing it draws changes', () => {
    const { result, rerender } = renderHook(({ content }: { content: string }) => useTracksUntilDrawn(content), {
      initialProps: { content: '3:provider' },
    });
    act(() => {
      jest.advanceTimersByTime(MARKER_SETTLE_MS);
    });

    rerender({ content: '3:provider' });

    expect(result.current).toBe(false);
  });
});

describe('the native map', () => {
  const source = withoutComments(
    fs.readFileSync(path.join(process.cwd(), 'src', 'lib', 'maps', 'providers', 'native-map.tsx'), 'utf8')
  );

  it('freezes no marker from its first render', () => {
    expect(source).not.toMatch(/tracksViewChanges=\{false\}/);
  });

  it('lets both the totals and the pins draw before they freeze', () => {
    expect(source.match(/useTracksUntilDrawn\(/g)?.length).toBe(2);
  });
});
