import React from 'react';

import { Notice } from '@/components/Notice';
import { Gutter } from '@/components/layout/gutter';

interface DraftBannerProps {
  /** What the draft is, in this wizard's own words. */
  message: string;
  onRestore: () => void;
  onDiscard: () => void;
}

/**
 * The offer to pick up a draft the phone kept: Restore or Discard.
 *
 * One component since 27 Nov 2026 (FARCH-007). Six wizards drew their own, with
 * five titles between them: the home and marketplace wizards said "Unfinished
 * Draft"; the business one "Unfinished draft detected", with narrower buttons;
 * the guide and alert wizards "Guide Draft Detected" and "Alert Draft
 * Detected"; and diaspora verification a smaller card inside its form, titled
 * "Recover Draft Progress". This is the home and marketplace one. The words
 * that differ on purpose, what the draft is, come from each wizard. The buttons
 * now say they are buttons, which none of the six did.
 *
 * An information `Notice` since Wave 2h, with the two choices as its actions.
 * It sits above each wizard's form, so its edges match the form's: the screen
 * gutter at the sides (Wave 2l) and 16 px above, with the form's own 16 px top
 * padding below.
 */
export function DraftBanner({ message, onRestore, onDiscard }: DraftBannerProps) {
  return (
    <Gutter className="mt-4">
      <Notice
        tone="info"
        title="Unfinished Draft"
        actions={[
          { label: 'Restore', onPress: onRestore },
          { label: 'Discard', onPress: onDiscard },
        ]}
      >
        {message}
      </Notice>
    </Gutter>
  );
}
