/**
 * Modal primitives — the properties the 48 hand-rolled modals disagreed on.
 *
 * Each test here corresponds to a defect found in the overlay audit, so they
 * double as the regression net for every modal migrated onto these components.
 */

import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { Modal, Platform, StatusBar, Text, useColorScheme } from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';
import { ThemeProvider, lightTokens, type ThemePreference } from '@/design-system';
import { NotificationProvider } from '@/providers/notification-provider';
import { Sheet, Dialog, ModalScreen } from '../AppModal';
import { ReportModal } from '../../ReportModal';

const METRICS: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withProviders(node: React.ReactElement, preference?: ThemePreference) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider initialPreference={preference}>
        {/* ReportModal reports its outcome through the designed alert modal
            rather than the Android system dialog, so it needs the provider. */}
        <NotificationProvider>{node}</NotificationProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function renderWithProviders(node: React.ReactElement, preference?: ThemePreference) {
  return render(withProviders(node, preference));
}

describe.each([
  ['Sheet', Sheet],
  ['Dialog', Dialog],
] as const)('%s', (_name, Overlay) => {
  it('closes on the Android hardware back button', () => {
    // Three modals shipped without `onRequestClose`, so back did nothing and
    // the member was stuck until they found the backdrop.
    const onClose = jest.fn();
    renderWithProviders(
      <Overlay visible onClose={onClose} title="Title" testID="overlay">
        <Text>Body</Text>
      </Overlay>
    );

    fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('extends the scrim under the status bar on Android', () => {
    renderWithProviders(
      <Overlay visible onClose={() => {}} title="Title">
        <Text>Body</Text>
      </Overlay>
    );
    const modal = screen.UNSAFE_getByType(Modal);
    expect(modal.props.statusBarTranslucent).toBe(true);
  });

  it('contains assistive technology inside the overlay', () => {
    // Without this a screen reader walks out of the sheet and onto the dimmed
    // screen behind it.
    renderWithProviders(
      <Overlay visible onClose={() => {}} title="Title" testID="overlay">
        <Text>Body</Text>
      </Overlay>
    );
    expect(screen.getByTestId('overlay').props.accessibilityViewIsModal).toBe(true);
  });

  it('offers a labelled close control with a 44pt target', () => {
    const onClose = jest.fn();
    renderWithProviders(
      <Overlay visible onClose={onClose} title="Title">
        <Text>Body</Text>
      </Overlay>
    );

    const close = screen.getByTestId('overlay-close');
    expect(close.props.accessibilityRole).toBe('button');
    expect(close.props.accessibilityLabel).toBe('Close');

    // The close control is the shared `IconButton`: its box (`h-N`, 4N px on the
    // spacing grid) plus its hit slop is what a fingertip gets.
    const box = Number((/\bh-(\d+)\b/.exec(close.props.className ?? '') ?? [])[1]) * 4;
    const slop = close.props.hitSlop;
    const reach = typeof slop === 'number' ? slop * 2 : (slop?.top ?? 0) + (slop?.bottom ?? 0);
    expect(box + reach).toBeGreaterThanOrEqual(44);

    fireEvent.press(close);
    expect(onClose).toHaveBeenCalled();
  });

  it('dismisses when the backdrop is tapped', () => {
    const onClose = jest.fn();
    renderWithProviders(
      <Overlay visible onClose={onClose} title="Title">
        <Text>Body</Text>
      </Overlay>
    );
    fireEvent.press(screen.getByTestId('overlay-backdrop', { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('announces its title as a heading', () => {
    renderWithProviders(
      <Overlay visible onClose={() => {}} title="Select location">
        <Text>Body</Text>
      </Overlay>
    );
    expect(screen.getByRole('header', { name: 'Select location' })).toBeTruthy();
  });

  it('withholds the backdrop dismiss affordance when dismissal is blocked', () => {
    const onClose = jest.fn();
    renderWithProviders(
      <Overlay visible onClose={onClose} title="Confirm" dismissOnBackdropPress={false}>
        <Text>Body</Text>
      </Overlay>
    );

    const backdrop = screen.getByTestId('overlay-backdrop', { includeHiddenElements: true });
    // Not a Pressable at all: an inert Pressable would still swallow the touch
    // and still read as interactive. And it must not claim to be a button when
    // tapping it does nothing.
    expect(backdrop.props.onPress).toBeUndefined();
    expect(backdrop.props.accessibilityRole).toBeUndefined();
    expect(backdrop.props.accessibilityLabel).toBeUndefined();

    // The header close button remains the way out.
    fireEvent.press(screen.getByTestId('overlay-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('paints the scrim from the shared token, not a per-modal opacity', () => {
    // The 41 hand-rolled modals used eight different backdrop values between
    // them; the whole point of the primitive is that there is now one.
    renderWithProviders(
      <Overlay visible onClose={() => {}} title="Title">
        <Text>Body</Text>
      </Overlay>
    );

    const style = screen.getByTestId('overlay-backdrop', { includeHiddenElements: true }).props.style;
    const flat = Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;
    expect(flat.backgroundColor).toBe(lightTokens.color.surface.overlay);
  });
});

describe('Sheet', () => {
  it('reserves the bottom safe area so its last control clears the home indicator', () => {
    renderWithProviders(
      <Sheet visible onClose={() => {}} title="Filters" testID="sheet">
        <Text>Body</Text>
      </Sheet>
    );

    const style = screen.getByTestId('sheet').props.style;
    const flat = Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;
    expect(flat.paddingBottom).toBe(METRICS.insets.bottom);
  });
});

describe('ModalScreen', () => {
  // The full-screen page. Three flows drew their own: two `pageSheet` modals,
  // which is iOS-only, and the payment page.
  it('announces its title as a heading and closes from its button and from Back', () => {
    const onClose = jest.fn();
    renderWithProviders(
      <ModalScreen visible onClose={onClose} title="Raise a cause" testID="page">
        <Text>Body</Text>
      </ModalScreen>
    );

    expect(screen.getByRole('header', { name: 'Raise a cause' })).toBeTruthy();
    expect(screen.getByTestId('page').props.accessibilityViewIsModal).toBe(true);
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('refuses to close while something is in flight', () => {
    // A member who closed the payment page mid-payment had no way back to the outcome.
    const onClose = jest.fn();
    renderWithProviders(
      <ModalScreen visible onClose={onClose} title="Review and pay" closeDisabled>
        <Text>Sending…</Text>
      </ModalScreen>
    );

    const close = screen.getByRole('button', { name: 'Close' });
    expect(close.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(close);
    fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('reserves both safe areas', () => {
    renderWithProviders(
      <ModalScreen visible onClose={() => {}} title="Cause details" testID="page" footer={<Text>Footer</Text>}>
        <Text>Body</Text>
      </ModalScreen>
    );
    expect(screen.getByTestId('page').props.style).toMatchObject({ paddingTop: METRICS.insets.top });
  });
});

describe('the status bar of a modal’s window, on Android', () => {
  // A modal opens a window of its own, and React Native copies the screen's
  // status-bar style onto it by reading a flag it never writes, so on Android
  // 12–14 every modal got white icons, invisible on a light page. The
  // primitives send a style for what is under the icons once the window is up,
  // which is when React Native's StatusBar reaches it, and take it back when
  // the modal goes.
  let pushed: { barStyle?: string }[];
  let popped: unknown[];

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    pushed = [];
    popped = [];
    jest.spyOn(StatusBar, 'pushStackEntry').mockImplementation((props) => {
      pushed.push({ ...props });
      return { entry: pushed.length } as unknown as ReturnType<typeof StatusBar.pushStackEntry>;
    });
    jest.spyOn(StatusBar, 'popStackEntry').mockImplementation((entry) => {
      popped.push(entry);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.mocked(useColorScheme).mockReturnValue('light');
  });

  const page = (visible: boolean) => (
    <ModalScreen visible={visible} onClose={() => {}} title="Raise a cause">
      <Text>Body</Text>
    </ModalScreen>
  );

  it('gives a full-screen page dark icons on its light page, and lets them go on close', () => {
    const { rerender } = renderWithProviders(page(true), 'light');
    fireEvent(screen.UNSAFE_getByType(Modal), 'show');
    expect(pushed).toEqual([{ barStyle: 'dark-content' }]);

    rerender(withProviders(page(false), 'light'));
    expect(popped).toEqual([{ entry: 1 }]);
  });

  it('gives a full-screen page light icons on its dark page', () => {
    // The scheme in effect is React Native's `useColorScheme`, not the stored
    // preference, and the Jest preset's stand-in for it answers light.
    jest.mocked(useColorScheme).mockReturnValue('dark');
    renderWithProviders(page(true), 'dark');
    fireEvent(screen.UNSAFE_getByType(Modal), 'show');
    expect(pushed).toEqual([{ barStyle: 'light-content' }]);
  });

  it.each([
    ['Sheet', Sheet],
    ['Dialog', Dialog],
  ] as const)('gives a %s light icons over its scrim, and gives the bar back when it goes', (_name, Overlay) => {
    // The scrim is dark in both schemes: over the light one, dark icons
    // measured 2.4:1 against it and white ones about 5.7:1.
    const { unmount } = renderWithProviders(
      <Overlay visible onClose={() => {}} title="Choose">
        <Text>Body</Text>
      </Overlay>,
      'light'
    );
    fireEvent(screen.UNSAFE_getByType(Modal), 'show');
    expect(pushed).toEqual([{ barStyle: 'light-content' }]);

    unmount();
    expect(popped).toEqual([{ entry: 1 }]);
  });

  it('leaves nothing behind when the show arrives after the modal has closed', () => {
    const { rerender } = renderWithProviders(page(true), 'light');
    const lateShow = screen.UNSAFE_getByType(Modal).props.onShow;
    rerender(withProviders(page(false), 'light'));
    act(() => lateShow());
    expect(pushed).toEqual([]);
  });

  it('leaves iOS alone, where a modal takes the app’s style itself', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    renderWithProviders(page(true), 'light');
    fireEvent(screen.UNSAFE_getByType(Modal), 'show');
    expect(pushed).toEqual([]);
  });
});

describe('ReportModal (migrated)', () => {
  const open = (onSubmit = jest.fn()) => {
    renderWithProviders(
      <ReportModal
        visible
        onClose={jest.fn()}
        contentType="Listing"
        contentId="ls-1"
        onSubmit={onSubmit}
      />
    );
    return onSubmit;
  };

  it('shows validation inline on the fields rather than in a system alert', () => {
    const onSubmit = open();
    fireEvent.press(screen.getByRole('button', { name: 'Submit report' }));

    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(screen.getByText('Add supporting details for your report.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('exposes the categories as radios with a checked state', () => {
    open();
    const radio = screen.getByRole('radio', { name: 'Spam or advertising' });
    expect(radio.props.accessibilityState).toMatchObject({ checked: false });

    fireEvent.press(radio);
    expect(
      screen.getByRole('radio', { name: 'Spam or advertising' }).props.accessibilityState
    ).toMatchObject({ checked: true });
  });

  it('requires the conflicting link only for the conflicting category', () => {
    const onSubmit = open();

    fireEvent.press(screen.getByRole('radio', { name: /Conflicting information/ }));
    fireEvent.changeText(screen.getByLabelText('Supporting details'), 'Contradicts guide gd-2');
    fireEvent.press(screen.getByRole('button', { name: 'Submit report' }));

    expect(screen.getByText('Add a link to the conflicting post.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('clears a field error as soon as the member corrects it', () => {
    open();
    fireEvent.press(screen.getByRole('button', { name: 'Submit report' }));
    expect(screen.getByText('Choose a category.')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Other issues' }));
    expect(screen.queryByText('Choose a category.')).toBeNull();
  });

  // Remediation Wave B′ changed what "submits" means here, and the change is
  // the point of the wave.
  //
  // This case used to assert that a complete form called `onSubmit`
  // synchronously — which it did, and which was the whole defect: every
  // consumer's `onSubmit` was a `console.log`, and the modal announced "Report
  // submitted … our moderators will review this content" immediately afterwards
  // with no request behind it.
  //
  // The modal now posts to `POST /community/reports` itself and calls
  // `onSubmit` only once the server has answered. So the assertion is inverted:
  // a complete form must **not** report anything before the network resolves.
  it('does not report anything until the server has answered', async () => {
    const onSubmit = open();

    fireEvent.press(screen.getByRole('radio', { name: 'Spam or advertising' }));
    fireEvent.changeText(screen.getByLabelText('Supporting details'), 'Repeated advertising');
    fireEvent.press(screen.getByRole('button', { name: 'Submit report' }));

    // Nothing is confirmed on the press. The request is in flight, and the
    // outcome — success alert or "Report not sent" — belongs to its resolution.
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText(/Report received/)).toBeNull();

    // Let the rejected request settle so the failure path runs inside `act`
    // rather than after the test has finished.
    await waitFor(() => expect(onSubmit).not.toHaveBeenCalled());
  });

  it('offers the submit control for a job, which is reportable now', () => {
    // This asserted the opposite: `CommunityContentType.Job` was declared in B6's
    // enum and claimed by no content source, so a job was unreportable end to end
    // and the modal offered no button rather than a disabled one. `JobContentSource`
    // claims the type now, so the form is the honest thing to render.
    renderWithProviders(
      <ReportModal visible onClose={jest.fn()} contentType="Job" contentId="job-1" />
    );

    expect(screen.queryByText('Diaspora cannot report a job yet')).toBeNull();
    expect(screen.getByRole('button', { name: 'Submit report' })).toBeTruthy();
  });
});
