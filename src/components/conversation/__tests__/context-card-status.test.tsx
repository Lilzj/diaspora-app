/**
 * The chat's context card says a listing's status in the scheme's words (RC-7, Wave 4e).
 *
 * The status label was drawn in the solid status colours, one hex in both schemes:
 * the red meant for a fill, read as words on the dark card. The dot and the mark
 * keep the solids; the words take the scheme's status colour, or its muted grey.
 */
import React from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider, schemeColours, statusColours } from '@/design-system';
import type { ConversationContextSnapshot } from '@/types/conversation';
import { ContextCard } from '../ContextCard';

const context = (status: ConversationContextSnapshot['currentEntityStatus']) =>
  ({
    type: 'MarketplaceListing',
    entityId: 'listing-1',
    entityTitle: 'A sofa',
    currentEntityStatus: status,
    snapshotAt: '2026-12-15T09:00:00Z',
  }) as ConversationContextSnapshot;

const wordsOf = (label: string) => StyleSheet.flatten(screen.getByText(label).props.style)?.color;

describe.each(['light', 'dark'] as const)('the context card’s status, in the %s scheme', (scheme) => {
  const draw = (status: ConversationContextSnapshot['currentEntityStatus']) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    render(
      <ThemeProvider initialPreference={scheme}>
        <ContextCard context={context(status)} />
      </ThemeProvider>
    );
  };

  it('says sold in the scheme’s error words, not the solid red', () => {
    draw('Sold');
    expect(wordsOf('Sold')).toBe(statusColours.error[scheme]);
    expect(wordsOf('Sold')).not.toBe(statusColours.error.solid);
  });

  it('says available in the scheme’s success words', () => {
    draw('Available');
    expect(wordsOf('Available')).toBe(statusColours.success[scheme]);
  });

  it('says a status it has no colour for in the muted grey', () => {
    draw('Cancelled');
    expect(wordsOf('Cancelled')).toBe(schemeColours[scheme]['content-muted']);
  });
});
