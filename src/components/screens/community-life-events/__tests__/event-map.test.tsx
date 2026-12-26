/**
 * The events map puts each pin where its event is.
 *
 * It drew a made-up town and put the events on five fixed spots in turn,
 * whatever their places, so the map showed places it did not know. Each placed
 * event is now a pin at its own coordinates on the app's map, an event with no
 * place is left off and counted, and a list with none placed says so instead of
 * drawing a map.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/design-system';
import { TIME_ZONES, setPhoneTimeZone } from '@/lib/__tests__/support/time-zones';
import { boundsContain, viewportToBounds } from '@/lib/maps/geo';
import type { Event } from '@/types/community-life';
import type { MapMarker } from '@/types/maps';
import { EventMap, eventMarkers, eventsViewport } from '../EventMap';

// The renderer is Google's or a canvas; this reads what the screen hands the map.
jest.mock('@/components/maps/DiasporaMap', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DiasporaMap: (props: Record<string, unknown>) => ReactActual.createElement(View, { ...props, testID: 'events-map' }),
  };
});

/** A partial event: the map reads its id, title, date, time and place. */
function event(id: string, location: Partial<Event['location']>): Event {
  return {
    id,
    title: `Event ${id}`,
    category: 'Culture',
    date: '2026-12-20',
    time: '18:00',
    location: { cityName: 'Port Louis', areaName: 'Caudan', addressLine: '', ...location },
  } as unknown as Event;
}

const PLACED = [
  event('a', { latitude: -20.1609, longitude: 57.4989 }),
  event('b', { latitude: -20.2433, longitude: 57.4915 }),
  event('c', { latitude: -20.0101, longitude: 57.5802 }),
];
// No place at all, and a place that defaulted to 0, 0.
const UNPLACED = [event('d', {}), event('e', { latitude: 0, longitude: 0 })];

/** A pin's place, without the precision the marker builder stamps on it (an event's is exact). */
const placeOf = ({ latitude, longitude }: { latitude: number; longitude: number }) => ({ latitude, longitude });

const mapProps = () =>
  screen.getByTestId('events-map').props as {
    overlays: { markers: MapMarker[] };
    interaction: { selectedMarkerId: string | null; onSelectMarker: (marker: MapMarker | null) => void };
  };

const draw = (events: Event[], selected: Event | null = null, setSelected = jest.fn()) => {
  render(
    <ThemeProvider initialPreference="light">
      <EventMap
        eventSearch={{ selectedMapEvent: selected, setSelectedMapEvent: setSelected } as never}
        lists={{ eventsList: events } as never}
      />
    </ThemeProvider>
  );
  return setSelected;
};

describe('the events map’s pins', () => {
  it('sit at their events’ coordinates', () => {
    const markers = eventMarkers(PLACED);
    expect(markers.map((marker) => marker.coordinate.precision)).toEqual(['exact', 'exact', 'exact']);
    expect(markers.map((marker) => [marker.entityId, placeOf(marker.coordinate)])).toEqual(
      PLACED.map((placed) => [placed.id, { latitude: placed.location.latitude, longitude: placed.location.longitude }])
    );
  });

  it('leave out an event with no place, or a place that defaulted to 0, 0', () => {
    expect(eventMarkers([...UNPLACED, ...PLACED]).map((marker) => marker.entityId)).toEqual(['a', 'b', 'c']);
  });

  it('are all in view', () => {
    const markers = eventMarkers(PLACED);
    const bounds = viewportToBounds(eventsViewport(markers)!);
    for (const marker of markers) expect(boundsContain(bounds, marker.coordinate)).toBe(true);
  });

  it('frame a single event around it, and nothing around none', () => {
    const [one] = eventMarkers(PLACED);
    expect(placeOf(eventsViewport([one])!.center)).toEqual(placeOf(one.coordinate));
    expect(eventsViewport([])).toBeNull();
  });

  // Read as midnight UTC, the day was the one before on every phone west of Greenwich (24 Dec 2026).
  it.each(TIME_ZONES)('name the day of their event on a phone in %s', (zone) => {
    setPhoneTimeZone(zone);
    const [pin] = eventMarkers([{ ...PLACED[0], date: '2025-01-01' }]);
    expect(pin.badge).toBe('1 Jan 2025');
    expect(pin.subtitle).toBe('1 Jan 2025 · Caudan');
    expect(pin.accessibilityLabel).toContain('on 1 Jan 2025');
  });
});

describe('the events map', () => {
  it('hands the map the placed events, and counts the rest under it', () => {
    draw([...PLACED, ...UNPLACED]);
    expect(mapProps().overlays.markers.map((marker) => placeOf(marker.coordinate))).toEqual(
      PLACED.map((placed) => ({ latitude: placed.location.latitude, longitude: placed.location.longitude }))
    );
    expect(screen.getByText(/2 more have no place on the map; the list shows them\./)).toBeTruthy();
  });

  it('says so, and draws no map, when no event has a place', () => {
    draw(UNPLACED);
    expect(screen.queryByTestId('events-map')).toBeNull();
    expect(screen.getByText('No event here has a place on the map')).toBeTruthy();
  });

  it('marks the chosen event, and a tap on a pin or the map chooses or clears', () => {
    const setSelected = draw(PLACED, PLACED[1]);
    const { interaction, overlays } = mapProps();
    const marker = (id: string) => overlays.markers.find((candidate) => candidate.entityId === id)!;
    expect(interaction.selectedMarkerId).toBe(marker('b').id);
    interaction.onSelectMarker(marker('c'));
    expect(setSelected).toHaveBeenLastCalledWith(PLACED[2]);
    interaction.onSelectMarker(null);
    expect(setSelected).toHaveBeenLastCalledWith(null);
  });
});
