/**
 * useScreenCaptureProtection (FSEC-008, 30 Nov 2026).
 *
 * These watch the native module itself, as jest-expo mocks it: what matters is
 * whether the platform is told to block capture, and when it is told to allow it
 * again. expo-screen-capture allows capture only once no key is active, so the
 * keys are tested too: two protected areas must not undo each other.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
// The module object expo-screen-capture itself calls. jest-expo builds a new mock
// for every requireNativeModule call, so asking for one here would watch a
// different object from the library's.
import ExpoScreenCapture from 'expo-screen-capture/build/ExpoScreenCapture';
import {
  SCREEN_CAPTURE_KEYS,
  useScreenCaptureProtection,
  type ScreenCaptureKey,
} from '@/hooks/screen-capture';

const native = ExpoScreenCapture as {
  preventScreenCapture: jest.Mock;
  allowScreenCapture: jest.Mock;
};

function Protected({ captureKey, active }: { captureKey: ScreenCaptureKey; active?: boolean }) {
  useScreenCaptureProtection(captureKey, active);
  return null;
}

/** Lets the module's async calls run to the native layer. */
const settle = () =>
  act(async () => {
    await Promise.resolve();
  });

/** How often the native layer has been told to block, and to allow, capture. */
const told = () => ({
  prevent: native.preventScreenCapture.mock.calls.length,
  allow: native.allowScreenCapture.mock.calls.length,
});

beforeEach(() => {
  native.preventScreenCapture.mockClear();
  native.allowScreenCapture.mockClear();
});

describe('useScreenCaptureProtection', () => {
  it('blocks capture while the screen is mounted, and allows it once it is gone', async () => {
    const view = render(<Protected captureKey={SCREEN_CAPTURE_KEYS.wallet} />);
    await settle();
    expect(told()).toEqual({ prevent: 1, allow: 0 });

    view.unmount();
    await settle();
    expect(told()).toEqual({ prevent: 1, allow: 1 });
  });

  it('does nothing while inactive, and follows the switch both ways', async () => {
    const view = render(<Protected captureKey={SCREEN_CAPTURE_KEYS.wallet} active={false} />);
    await settle();
    expect(told()).toEqual({ prevent: 0, allow: 0 });

    view.rerender(<Protected captureKey={SCREEN_CAPTURE_KEYS.wallet} active />);
    await settle();
    expect(told()).toEqual({ prevent: 1, allow: 0 });

    view.rerender(<Protected captureKey={SCREEN_CAPTURE_KEYS.wallet} active={false} />);
    await settle();
    expect(told()).toEqual({ prevent: 1, allow: 1 });
  });

  it('keeps capture blocked while another protected area is still showing', async () => {
    const wallet = render(<Protected captureKey={SCREEN_CAPTURE_KEYS.wallet} />);
    const identity = render(<Protected captureKey={SCREEN_CAPTURE_KEYS.identityVerification} />);
    await settle();

    identity.unmount();
    await settle();
    expect(told().allow).toBe(0);

    wallet.unmount();
    await settle();
    expect(told().allow).toBe(1);
  });

  it('gives every protected area a key of its own', () => {
    const keys = Object.values(SCREEN_CAPTURE_KEYS);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
