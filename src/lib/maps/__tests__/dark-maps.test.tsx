/**
 * Maps follow the colour scheme (visual audit, Wave 4d: VI-044).
 *
 * In a dark app the Google map drew its default light style, and the maps the
 * app draws itself painted white roads, a pale river and a pale park on a dark
 * ground. The Google map now takes a dark JSON style the device applies (never a
 * map ID, which would bill every load), and the drawn maps take their palette
 * from the scheme. The canvas renderer has followed the scheme since an earlier
 * device pass.
 */
import React from 'react';
import { useColorScheme } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Circle, Path, Rect } from 'react-native-svg';
import { ThemeProvider } from '@/design-system';
import { contrast, luminance } from '@/lib/__tests__/support/contrast';
import { withoutComments } from '@/lib/__tests__/support/source-text';
import { DARK_MAP_LAND, DARK_MAP_STYLE, DRAWN_MAP } from '@/lib/maps/map-palette';
import { NativeMapSurface } from '@/lib/maps/providers/native-map';
import { MapPreviewCard } from '@/components/MapPreviewCard';
import { EventMap } from '@/components/screens/community-life-events/EventMap';

// The native module, as a View that keeps its props, so the style the surface passes can be read.
jest.mock('react-native-maps', () => {
  const ReactActual = jest.requireActual<typeof React>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = (props: Record<string, unknown>) => ReactActual.createElement(View, props);
  const Stub = () => null;
  return { __esModule: true, default: MapView, Marker: Stub, Polyline: Stub, Polygon: Stub, Circle: Stub, PROVIDER_GOOGLE: 'google' };
});

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as { join: (...parts: string[]) => string };

const SCHEMES = ['light', 'dark'] as const;
type Scheme = (typeof SCHEMES)[number];

const inScheme = (scheme: Scheme, element: React.ReactElement) => {
  jest.mocked(useColorScheme).mockReturnValue(scheme);
  return render(<ThemeProvider initialPreference={scheme}>{element}</ThemeProvider>);
};

/** Every colour an SVG shape of the given types draws, fill and stroke. */
const drawn = (...types: unknown[]) =>
  screen.UNSAFE_root.findAll((node) => types.includes(node.type)).flatMap((node) =>
    [node.props.fill, node.props.stroke].filter((value): value is string => typeof value === 'string' && value !== 'none')
  );

describe('the dark map style', () => {
  const colourOf = (featureType: string | undefined, elementType: string) =>
    DARK_MAP_STYLE.find((rule) => rule.featureType === featureType && rule.elementType === elementType)?.stylers[0]?.color;

  it('reads: labels on the land at 4.5:1 or more, the land as their halo', () => {
    expect(contrast(colourOf(undefined, 'labels.text.fill')!, DARK_MAP_LAND)).toBeGreaterThanOrEqual(4.5);
    expect(colourOf(undefined, 'labels.text.stroke')).toBe(DARK_MAP_LAND);
  });

  it('draws land, water, roads and parks, every one of them dark', () => {
    for (const [feature, element] of [
      [undefined, 'geometry'],
      ['water', 'geometry'],
      ['road', 'geometry'],
      ['poi.park', 'geometry'],
    ] as const) {
      const colour = colourOf(feature, element);
      expect(colour).toBeDefined();
      // Under a tenth of white's luminance; the lightest colour of a light map is 0.55.
      expect(luminance(colour!)).toBeLessThan(0.1);
    }
  });

  it('is never a map ID, which bills every load (the owner’s decision, 27 Sep 2026)', () => {
    const source = withoutComments(
      fs.readFileSync(path.join(process.cwd(), 'src/lib/maps/providers/native-map.tsx'), 'utf8')
    );
    expect(source).not.toMatch(/googleMapId|mapId\s*[=:]/);
  });
});

describe('the Google map', () => {
  const surface = () => (
    <NativeMapSurface
      viewport={{ region: { center: { latitude: -20.16, longitude: 57.5 }, latitudeDelta: 0.1, longitudeDelta: 0.1 } }}
      overlays={{ markers: [], clusters: [] }}
    />
  );

  it('takes the dark style in a dark app', () => {
    inScheme('dark', surface());
    expect(screen.getByTestId('native-map-surface').props.customMapStyle).toBe(DARK_MAP_STYLE);
  });

  it('keeps Google’s own style in a light app', () => {
    inScheme('light', surface());
    expect(screen.getByTestId('native-map-surface').props.customMapStyle).toBeUndefined();
  });
});

describe('the maps the app draws', () => {
  it('keep the light palette they always had', () => {
    expect(DRAWN_MAP.light).toEqual({ road: '#FFFFFF', water: '#A5C9EB', park: '#C5E8C5', ring: '#DBEAFE' });
  });

  it('are dark in the dark scheme', () => {
    // Under a tenth of white's luminance; the lightest colour of the light palette is 0.55.
    for (const colour of Object.values(DRAWN_MAP.dark)) expect(luminance(colour)).toBeLessThan(0.1);
  });

  it.each(SCHEMES)('a listing’s preview draws its roads and rings from the %s palette', (scheme) => {
    inScheme(scheme, <MapPreviewCard center={{ latitude: -20.16, longitude: 57.5 } as never} pins={[]} radiusKm={5} />);
    const colours = drawn(Path, Circle);
    expect(colours).toEqual(expect.arrayContaining([DRAWN_MAP[scheme].road, DRAWN_MAP[scheme].ring]));
    const other = DRAWN_MAP[scheme === 'light' ? 'dark' : 'light'];
    expect(colours).not.toContain(other.road);
    expect(colours).not.toContain(other.ring);
  });

  it.each(SCHEMES)('the events map draws its river, roads and park from the %s palette', (scheme) => {
    const eventSearch = { selectedMapEvent: null, setSelectedMapEvent: () => undefined };
    inScheme(scheme, <EventMap eventSearch={eventSearch as never} lists={{ eventsList: [] } as never} />);
    const { water, road, park } = DRAWN_MAP[scheme];
    expect(drawn(Path, Rect).sort()).toEqual([water, road, road, road, road, road, park].sort());
  });
});
