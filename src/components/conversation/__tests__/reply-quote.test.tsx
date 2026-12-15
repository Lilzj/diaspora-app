/**
 * A reply quote reads at 4.5:1 in both schemes.
 *
 * A quote sits on an 8 % amber tint laid over the page (VI-079), so in dark mode the
 * tint is nearly as dark as the page. Its quoted words drew a fixed grey there, 3.37:1,
 * and the text-colour guard read the tint as a solid fill, so it never asked. The
 * words, and the icon of a quoted attachment, draw the scheme's muted colour now.
 */
import React from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider, schemeColours } from '@/design-system';
import { contrast, over } from '@/lib/__tests__/support/contrast';
import { Icon } from '@/components/Icon';
import { ReplyBubble } from '../ReplyBubble';

const SCHEMES = ['light', 'dark'] as const;
type Scheme = (typeof SCHEMES)[number];

const inScheme = (scheme: Scheme, element: React.ReactElement) => {
  jest.mocked(useColorScheme).mockReturnValue(scheme);
  return render(<ThemeProvider initialPreference={scheme}>{element}</ThemeProvider>);
};

const WORDS = { messageId: 'm0', senderName: 'Amaka', previewText: 'See you at six' };
const PHOTO = { messageId: 'm1', senderName: 'Amaka', previewText: '', attachmentType: 'image' };

/** The tint under the quote as `#RRGGBBAA`: Android keeps a colour's alpha in eight bits. */
const tint = () => {
  const [fill] = screen.UNSAFE_root.findAll(
    (node) => typeof node.type === 'string' && /^rgba\(/.test(String(StyleSheet.flatten(node.props.style)?.backgroundColor ?? ''))
  );
  const [r, g, b, alpha] = (String(StyleSheet.flatten(fill.props.style).backgroundColor).match(/[\d.]+/g) ?? []).map(Number);
  return `#${[r, g, b, Math.round(alpha * 255)].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
};

describe.each(SCHEMES)('a reply quote, in the %s scheme', (scheme) => {
  const colours = schemeColours[scheme];
  const page = colours['surface-background'];

  it('draws the quoted words in the scheme’s muted colour, at 4.5:1 or more on its tint', () => {
    inScheme(scheme, <ReplyBubble replyTo={WORDS as never} isCurrentUser />);
    expect(StyleSheet.flatten(screen.getByText('See you at six').props.style)?.color).toBe(colours['content-muted']);
    expect(contrast(colours['content-muted'], over(tint(), page))).toBeGreaterThanOrEqual(4.5);
  });

  it('draws a quoted photo’s icon and word in the same colour', () => {
    inScheme(scheme, <ReplyBubble replyTo={PHOTO as never} isCurrentUser={false} />);
    expect(screen.UNSAFE_getByType(Icon).props.color).toBe(colours['content-muted']);
    expect(StyleSheet.flatten(screen.getByText('Photo').props.style)?.color).toBe(colours['content-muted']);
  });

  it('names its author in a brand text colour that reads at 4.5:1 or more on the same tint', () => {
    inScheme(scheme, <ReplyBubble replyTo={WORDS as never} isCurrentUser />);
    // The author is the `text-content-brand` class: the text-colour guard holds it to the scheme.
    expect(contrast(colours['content-brand'], over(tint(), page))).toBeGreaterThanOrEqual(4.5);
  });
});
