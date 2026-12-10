/**
 * What the one screen header draws — visual audit, Wave 2f.
 *
 * Six header patterns became three variants of `ScreenHeader` (VI-009), and the
 * header now pads the status bar itself, so a screen cannot draw it under the
 * clock (VI-055) or without its inset on the first frame (VI-062). These pin the
 * variants, the actions and the inset.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { backOr } from '@/lib/platform/navigation';
import { ScreenHeader, type HeaderAction } from '../ScreenHeader';

jest.mock('@/lib/platform/navigation', () => ({ backOr: jest.fn() }));

const METRICS = {
  frame: { x: 0, y: 0, width: 411, height: 891 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

const withInsets = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>);

/** Every node whose flattened style matches. */
function styled(match: (style: Record<string, unknown>) => boolean): ReactTestInstance[] {
  return screen.UNSAFE_root.findAll((node) => {
    if (typeof node.type !== 'string') return false;
    const style = StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined;
    return Boolean(style && match(style));
  });
}

const share = (onPress = jest.fn()): HeaderAction => ({ icon: 'share-social-outline', label: 'Share this event', onPress });
const save = (onPress = jest.fn()): HeaderAction => ({ icon: 'heart-outline', label: 'Save this event', onPress });

describe('ScreenHeader', () => {
  beforeEach(() => jest.clearAllMocks());

  it('pads the status bar itself, from the safe-area insets', () => {
    withInsets(<ScreenHeader title="Wallet" />);
    expect(styled((s) => s.paddingTop === 24)).toHaveLength(1);
  });

  it('draws without a provider, with no inset, rather than throwing', () => {
    // A screen rendered on its own, as many tests do, has no provider.
    render(<ScreenHeader title="Wallet" />);
    expect(screen.getByRole('header')).toBeTruthy();
    expect(styled((s) => s.paddingTop === 0)).toHaveLength(1);
  });

  it('heads the screen with one title, and a subtitle under it', () => {
    render(<ScreenHeader title="Community Life" subtitle="Your community" />);

    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(screen.getByRole('header')).toHaveTextContent('Community Life');
    expect(screen.getByText('Your community')).toBeTruthy();
  });

  it('goes back by default, and says so', () => {
    render(<ScreenHeader title="Wallet" />);
    fireEvent.press(screen.getByLabelText('Go back'));
    expect(backOr).toHaveBeenCalledTimes(1);
  });

  it("uses the screen's own way back when it has one", () => {
    const onBack = jest.fn();
    render(<ScreenHeader title="Edit event" onBack={onBack} />);
    fireEvent.press(screen.getByLabelText('Go back'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(backOr).not.toHaveBeenCalled();
  });

  it('closes rather than goes back where the screen is dismissed', () => {
    render(<ScreenHeader title="Filters" backIcon="close" />);
    expect(screen.getByLabelText('Close')).toBeTruthy();
    expect(screen.queryByLabelText('Go back')).toBeNull();
  });

  it('draws no back button when told not to', () => {
    render(<ScreenHeader title="Home" showBack={false} />);
    expect(screen.queryByLabelText('Go back')).toBeNull();
  });

  it('draws its actions as labelled icon buttons', () => {
    const onShare = jest.fn();
    render(<ScreenHeader title="Event details" actions={[share(onShare), save()]} />);

    fireEvent.press(screen.getByLabelText('Share this event'));
    expect(onShare).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Save this event')).toBeTruthy();
  });

  it('gives both sides the wider one, so the title stays centred', () => {
    // Back is one button wide and the actions two: both sides take two.
    render(<ScreenHeader title="Event details" actions={[share(), save()]} />);
    expect(styled((s) => s.minWidth === 96)).toHaveLength(2);
  });

  it('draws two actions at most, and says why in development', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <ScreenHeader
        title="Event details"
        actions={[share(), save(), { icon: 'flag-outline', label: 'Report this event', onPress: jest.fn() }]}
      />,
    );

    expect(screen.queryByLabelText('Report this event')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('3 actions given, 2 drawn'));
    warn.mockRestore();
  });

  it('marks a toggle that is on', () => {
    render(<ScreenHeader title="Course" actions={[{ ...save(), selected: true }]} />);
    expect(screen.getByLabelText('Save this event').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('draws a word action as a neutral button at its own width, never amber', () => {
    const onSave = jest.fn();
    render(<ScreenHeader title="Basic info" textAction={{ label: 'Save draft', onPress: onSave }} />);
    const label = screen.getByText('Save draft');
    fireEvent.press(label);
    expect(onSave).toHaveBeenCalledTimes(1);

    // A ghost button's label is the link colour, which is amber.
    expect(label.props.className).toContain('text-content-primary');
    expect(label.props.className).not.toContain('text-content-link');
    // Button fills its row by default. On the device that took the header's
    // whole row and squeezed the title out of the Profile tab.
    let button: ReactTestInstance | null = label;
    while (button && button.props.accessibilityRole !== 'button') button = button.parent;
    expect(button?.props.className).not.toContain('w-full');
  });

  it('lets a long subtitle take a second line rather than cut it', () => {
    render(<ScreenHeader title="Verification" subtitle="Diaspora reviews this — the app only shows you where it is" />);
    expect(screen.getByText(/Diaspora reviews this/).props.numberOfLines).toBe(2);
    expect(screen.getByRole('header').props.numberOfLines).toBe(1);
  });

  describe('large', () => {
    it('heads a top-level screen with a large title and its actions beside it', () => {
      render(
        <ScreenHeader
          variant="large"
          title="Messages"
          showBack={false}
          actions={[{ icon: 'archive-outline', label: 'Archived conversations', onPress: jest.fn() }]}
        />,
      );

      expect(screen.getByRole('header')).toHaveTextContent('Messages');
      expect(screen.getByLabelText('Archived conversations')).toBeTruthy();
      expect(screen.queryByLabelText('Go back')).toBeNull();
    });

    it('puts the back button in a bar above the title on a step of a flow', () => {
      render(<ScreenHeader variant="large" title="Join your community" subtitle="It takes a minute." />);

      expect(screen.getByLabelText('Go back')).toBeTruthy();
      expect(screen.getByRole('header')).toHaveTextContent('Join your community');
      expect(screen.getByText('It takes a minute.')).toBeTruthy();
    });

    it('pads the status bar too', () => {
      withInsets(<ScreenHeader variant="large" title="My Profile" showBack={false} />);
      expect(styled((s) => s.paddingTop === 24)).toHaveLength(1);
    });
  });

  describe('transparent', () => {
    it('floats over the content with its buttons, and no title', () => {
      withInsets(<ScreenHeader transparent title="Kenya" actions={[share()]} />);

      expect(screen.queryByRole('header')).toBeNull();
      expect(screen.getByLabelText('Go back')).toBeTruthy();
      expect(screen.getByLabelText('Share this event')).toBeTruthy();
      expect(styled((s) => s.position === 'absolute' && s.paddingTop === 24)).toHaveLength(1);
    });
  });
});
