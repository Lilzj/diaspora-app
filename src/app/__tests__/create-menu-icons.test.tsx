/**
 * The Create menu draws one icon treatment and keeps amber off its cards
 * (visual audit VI-037, Wave 3e, 13 Dec 2026).
 *
 * Each option drew its own two-colour SVG gradient, in six hues that no palette
 * role named, under an amber category label. They are Ionicons in `ListRow`'s
 * neutral tile now, each the icon the rest of the app gives that kind of post,
 * and the labels are neutral. The menu's cards are its actions, so it has no
 * amber at all (OD-2).
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { Icon } from '@/components/Icon';
import { useAuthStore } from '@/store/auth';
import CreateSelectorScreen from '../(tabs)/create';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** Each kind of post, the icon the app gives it elsewhere, and the form it opens. */
const KINDS = [
  ['Provider listing', 'storefront-outline', '/post'],
  ['Community guide', 'book-outline', '/guide/create'],
  ['Community update', 'megaphone-outline', '/update/create'],
  ['Jobs & opportunities', 'briefcase-outline', '/job/create'],
  ['Homes & housing', 'home-outline', '/housing/create'],
  ['Buy & sell', 'bag-handle-outline', '/marketplace/create'],
  ['Community event', 'calendar-outline', '/community-life/event/create'],
  ['Community organization hub', 'business-outline', '/community-life/org/create'],
] as const;

function renderMenu() {
  // The menu is for verified members; FeatureGate shows a lock to anyone else.
  useAuthStore.setState({ user: { userId: 'member', accountState: 'DiasporaVerified' } as never });
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <CreateSelectorScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Every element drawn with a class matching `pattern`. */
function drawnWith(pattern: RegExp) {
  return screen.UNSAFE_root.findAll(
    (node) => typeof node.type === 'string' && pattern.test(String(node.props.className ?? ''))
  );
}

beforeEach(() => jest.clearAllMocks());

describe('the Create menu', () => {
  it('draws each kind of post with the icon the app gives it, in ListRow’s neutral tile', () => {
    renderMenu();

    const icons = screen.UNSAFE_getAllByType(Icon);
    expect(icons.map((icon) => icon.props.name)).toEqual(KINDS.map(([, icon]) => icon));
    for (const icon of icons) {
      expect(icon.props).toMatchObject({ size: 'sm', tone: 'secondary' });
      expect(String(icon.parent?.props.className)).toContain('rounded-md bg-surface-muted');
    }
  });

  it('labels each kind neutrally and draws no amber', () => {
    renderMenu();

    expect(String(screen.getByText('MARKETPLACE').props.className)).toContain('text-content-secondary');
    expect(drawnWith(/\b(text|bg|border)-primary-\d+/)).toHaveLength(0);
  });

  it('opens each kind’s own form', () => {
    renderMenu();

    for (const [title, , route] of KINDS) {
      fireEvent.press(screen.getByText(title));
      expect(router.push).toHaveBeenLastCalledWith(route);
    }
    expect(router.push).toHaveBeenCalledTimes(KINDS.length);
  });
});
