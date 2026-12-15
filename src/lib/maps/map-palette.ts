/**
 * The colours of the maps the app shows, in each scheme (visual audit, Wave 4d: VI-044).
 *
 * A map stayed light in dark mode. The Google map drew its default style, and
 * the maps the app draws itself (a listing's preview, the events map) painted
 * white roads, a pale river and a pale park on the scheme's dark ground: a
 * negative of the light map. These are a map's own colours, so they live here
 * with the other data colours of `lib/maps`. The dark ones are steps of the dark
 * neutral ramp, and quiet tints of blue and green for water and parks, which no
 * neutral step can be; a label is the dark scheme's muted grey.
 */
import { palettes, schemeColours, type ColorScheme } from '@/design-system';

// The dark ramp itself, not the dark token set: a map's dark style is meant for the dark scheme alone.
const ramp = palettes.neutralDark;

/** A map the app draws in SVG: roads, water, parks and the range rings around a searched point. */
export interface DrawnMapPalette {
  road: string;
  water: string;
  park: string;
  ring: string;
}

/**
 * Light is what the drawn maps always used. Dark sits on the scheme's muted
 * ground (`ramp[300]`): a road is one step lighter, as white is on the light
 * muted ground, and water, parks and rings are dark tints that keep their hue.
 */
export const DRAWN_MAP: Record<ColorScheme, DrawnMapPalette> = {
  light: { road: '#FFFFFF', water: '#A5C9EB', park: '#C5E8C5', ring: '#DBEAFE' },
  dark: { road: ramp[400], water: '#1B324D', park: '#1C3628', ring: '#2D4A70' },
};

/** The dark Google map's land, and the tints with no neutral step. */
export const DARK_MAP_LAND = ramp[100];
const DARK_WATER = '#12233A';
const DARK_PARK = '#16291F';

/**
 * The Google map's style in dark mode, a JSON style the device applies.
 *
 * Never a map ID: cloud styling bills every load against a 10,000-a-month SKU,
 * and the platform's budget is the free tier (the owner's decision, 27 Sep
 * 2026). Labels are the dark scheme's muted grey on the land, with the land as
 * their halo; a town's name is a step brighter.
 */
export const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: DARK_MAP_LAND }] },
  { elementType: 'labels.text.fill', stylers: [{ color: schemeColours.dark['content-muted'] }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: DARK_MAP_LAND }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: ramp[500] }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: ramp[700] }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: ramp[200] }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: DARK_PARK }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: ramp[400] }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: DARK_MAP_LAND }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: ramp[500] }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: ramp[300] }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: DARK_WATER }] },
];
