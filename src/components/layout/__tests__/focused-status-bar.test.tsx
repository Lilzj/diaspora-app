/**
 * A screen's status bar, and who may set it — visual audit, 8 Dec 2026.
 *
 * Welcome renders a light status bar over its dark hero. React Native applies
 * the most recently mounted `StatusBar`, and the stack keeps Welcome mounted
 * under Register and Forgot password, so on those white pages the clock and
 * battery were white too: the audit's screenshots have not one dark pixel in
 * the bar. The guide reader did the same to whatever was opened from it.
 *
 * `FocusedStatusBar` renders the bar only while its screen is in front. The
 * first block holds it to that. The second holds every screen to it, because a
 * plain `<StatusBar>` anywhere but the root layout is the same bug again.
 */

import React from 'react';
import { render } from '@testing-library/react-native';
import { withoutComments } from '@/lib/__tests__/support/source-text';
import { FocusedStatusBar } from '../FocusedStatusBar';

// The bar is recorded rather than drawn: NativeWind's Babel plugin rewrites a
// `createElement` inside a `jest.mock` factory into a name the factory may not use.
let mockFocused = true;
const mockStatusBar = jest.fn((_props: { style: string }) => null);
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('expo-status-bar', () => ({ StatusBar: (props: { style: string }) => mockStatusBar(props) }));

describe('FocusedStatusBar', () => {
  beforeEach(() => {
    mockFocused = true;
    mockStatusBar.mockClear();
  });

  it('sets the style while its screen is in front', () => {
    render(<FocusedStatusBar style="light" />);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'light' });
  });

  it('lets the bar go when a screen is pushed on top, and takes it back on Back', () => {
    const { rerender } = render(<FocusedStatusBar style="light" />);

    mockFocused = false;
    mockStatusBar.mockClear();
    rerender(<FocusedStatusBar style="light" />);
    expect(mockStatusBar).not.toHaveBeenCalled();

    mockFocused = true;
    rerender(<FocusedStatusBar style="light" />);
    expect(mockStatusBar).toHaveBeenLastCalledWith({ style: 'light' });
  });
});

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as {
  readdirSync: (p: string, o: { withFileTypes: true }) => Array<{ name: string; isDirectory: () => boolean }>;
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = path.join(process.cwd(), 'src');

/** The root layout's bar is the app's own; this component is every screen's. */
const OWNERS = [path.join('app', '_layout.tsx'), path.join('components', 'layout', 'FocusedStatusBar.tsx')];

/** A `StatusBar` element, from `expo-status-bar` or `react-native`. */
const ELEMENT = /<StatusBar\b/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('who sets the status bar', () => {
  const files = sourceFiles(SRC);
  const rendering = files
    .filter((file) => ELEMENT.test(withoutComments(fs.readFileSync(file, 'utf8'))))
    .map((file) => path.relative(SRC, file));

  it('is the root layout, or a screen while it is in front', () => {
    expect(rendering.filter((file) => !OWNERS.includes(file))).toEqual([]);
  });

  // A guard that finds nothing passes. This shows it read the app and can find
  // a bar where there is one.
  it('read the whole app and found both owners', () => {
    expect(files.length).toBeGreaterThan(300);
    expect([...rendering].sort()).toEqual([...OWNERS].sort());
  });
});
