/**
 * A zoomed-out map counts the totals it draws (6 Dec 2026).
 *
 * Zoomed out, the map draws town totals in place of individual pins. The list heading and both
 * empty states counted individual results only, so over Mauritius a member saw an orange services
 * total and, on top of it, "Nothing here yet", with the list reading "0 results in this area".
 */
import { isMapEmpty, resultsInAreaLabel, toMapCluster, totalOfClusters } from '@/lib/maps/server-clusters';
import { withoutComments } from '@/lib/__tests__/support/source-text';

const fs = require('fs') as { readFileSync(p: string, e: string): string };
const path = require('path') as { join(...s: string[]): string };

/** A town total as the server sends it, read the way the map reads it. */
function total(areaId: string, providers: number) {
  const cluster = toMapCluster({
    areaId,
    name: 'Area around 20.24°S, 57.47°E',
    slug: areaId,
    level: 'Grid',
    latitude: -20.24,
    longitude: 57.47,
    counts: { providers },
    total: providers,
  });
  if (!cluster) throw new Error('a total with something in it is drawable');
  return cluster;
}

describe('what the drawn totals add up to', () => {
  it('adds every total on screen', () => {
    expect(totalOfClusters([total('a', 3), total('b', 2)])).toBe(5);
  });

  it('is nothing when the map draws no totals', () => {
    expect(totalOfClusters(null)).toBe(0);
    expect(totalOfClusters(undefined)).toBe(0);
    expect(totalOfClusters([])).toBe(0);
  });
});

describe('"Nothing here yet"', () => {
  it('is never said over a drawn total', () => {
    expect(isMapEmpty(0, 3)).toBe(false);
  });

  it('is said when there are neither results nor totals', () => {
    expect(isMapEmpty(0, 0)).toBe(true);
  });

  it('is not said when there are results', () => {
    expect(isMapEmpty(2, 0)).toBe(false);
  });
});

describe('the list heading', () => {
  it('counts the totals when the map draws totals and has no results to list', () => {
    expect(resultsInAreaLabel(0, 3)).toBe('3 results in this area');
  });

  it('counts the results whenever there are some', () => {
    expect(resultsInAreaLabel(2, 5)).toBe('2 results in this area');
    expect(resultsInAreaLabel(1, 0)).toBe('1 result in this area');
  });

  it('still says zero when there is nothing at all', () => {
    expect(resultsInAreaLabel(0, 0)).toBe('0 results in this area');
  });
});

describe('the map screen decides emptiness with the totals', () => {
  const screen = withoutComments(
    fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'map', 'index.tsx'), 'utf8')
  );

  it('asks isMapEmpty for both empty states, the map overlay and the list', () => {
    expect(screen.match(/isMapEmpty\(/g)?.length).toBe(2);
  });

  it('heads the list through resultsInAreaLabel', () => {
    expect(screen).toMatch(/resultsInAreaLabel\(results\.length, totalsCount\)/);
  });

  it('no longer decides the empty overlay from individual results alone', () => {
    expect(screen).not.toMatch(/results\.length === 0 && !searchError/);
  });
});
