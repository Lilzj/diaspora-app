/**
 * Whether something is in sight wherever the page has been scrolled to.
 *
 * Jest lays nothing out, so this asks what holds it: an overlay, which is drawn over the page, or a
 * part of the screen that does not scroll. On the page itself it may be a screen away.
 */
import { Modal, ScrollView } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';

export function staysInSight(element: ReactTestInstance): boolean {
  const around: unknown[] = [];
  for (let at = element.parent; at; at = at.parent) around.push(at.type);

  // The overlay first: what is in one often scrolls too, and it opens at its top.
  return around.includes(Modal) || !around.includes(ScrollView);
}
