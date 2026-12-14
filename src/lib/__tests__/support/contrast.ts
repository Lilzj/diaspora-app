/**
 * WCAG 2 contrast for the colour guards (visual audit, Wave 4).
 *
 * A colour is `#RRGGBB`; a translucent one, `#RRGGBBAA`, is laid over an opaque
 * background with `over` first, as the screen composites it.
 */

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function opaque(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`expected an opaque #RRGGBB, got ${hex}`);
  return hex;
}

/** WCAG 2 relative luminance. */
export function luminance(hex: string): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(opaque(hex)).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast between two opaque colours, at least 1. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `top` (`#RRGGBB` or `#RRGGBBAA`) laid over an opaque `bottom`, as `#RRGGBB`. */
export function over(top: string, bottom: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(top.slice(0, 7)) || ![7, 9].includes(top.length) || !/^[0-9a-f]*$/i.test(top.slice(7))) {
    throw new Error(`expected #RRGGBB or #RRGGBBAA, got ${top}`);
  }
  const alpha = top.length === 9 ? parseInt(top.slice(7, 9), 16) / 255 : 1;
  const [t, b] = [rgb(top), rgb(opaque(bottom))];
  const mixed = t.map((channel, i) => Math.round(channel * alpha + b[i] * (1 - alpha)));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
