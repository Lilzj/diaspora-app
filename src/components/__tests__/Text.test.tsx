/**
 * `Text` is the token type scale as a component (visual audit T1).
 *
 * These pin the two promises it makes: every variant is a token style the
 * Tailwind config actually defines, and every text has a colour of its own.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';
import { Text, textClasses, type TextTone, type TextVariant } from '@/components/Text';

/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('path') as { join: (...parts: string[]) => string };
const TAILWIND = require(path.join(process.cwd(), 'tailwind.config.js')) as {
  theme: { extend: { fontSize: Record<string, unknown>; colors: Record<string, unknown> } };
};

const VARIANTS: TextVariant[] = [
  'display-xl', 'display-lg', 'numeral-xl', 'numeral-lg', 'heading-xl', 'heading-lg', 'heading-md',
  'heading-sm', 'body-lg', 'body-md', 'body-sm', 'label-lg', 'label-md', 'label-sm', 'eyebrow',
];
const TONES: TextTone[] = [
  'primary', 'strong', 'secondary', 'tertiary', 'muted', 'faint', 'inverse', 'brand', 'link',
  'on-primary', 'money', 'success', 'warning', 'error', 'info',
];

describe('Text', () => {
  it('renders a React Native Text with the variant, the tone and the caller’s layout', () => {
    render(
      <Text variant="heading-lg" tone="muted" className="mt-2">
        Settings
      </Text>
    );
    // Jest passes NativeWind classes through unresolved, so they can be read.
    expect(screen.UNSAFE_getByType(RNText).props.className).toBe(
      'text-heading-lg font-semibold text-content-muted mt-2'
    );
  });

  it('gives every variant a size the Tailwind config defines', () => {
    const sizes = TAILWIND.theme.extend.fontSize;
    for (const variant of VARIANTS) {
      const size = /text-([a-z]+(?:-[a-z0-9]+)?)/.exec(textClasses(variant))![1];
      expect(sizes).toHaveProperty([size]);
    }
  });

  it('gives every tone a colour, defaulting to primary', () => {
    expect(textClasses()).toContain('text-content-primary');
    for (const tone of TONES) {
      expect(textClasses('body-md', tone)).toMatch(/text-(content-|on-primary|money|success|warning|error|info)/);
    }
  });

  it('keeps weight at bold or below except for the numerals', () => {
    for (const variant of VARIANTS) {
      const heavy = /font-(extrabold|black)/.test(textClasses(variant));
      expect(heavy).toBe(variant.startsWith('numeral-'));
    }
  });
});
