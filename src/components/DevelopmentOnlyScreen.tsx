// ─────────────────────────────────────────────────────────────────────────────
// What a developer tool shows in a build that is not for developers (VI-047).
//
// The map's diagnostics and the creator gap register are for the people
// building Diaspora: which provider answers, which backend contract is missing,
// and what each would take. Both rendered in every build. The diagnostics were
// a button in Maps settings for every member, and the register, reached by a
// link, drew only its header: "18 creator capabilities with no contract behind
// them". They now open only where the simulated features do, under the one
// switch in `config/gap-preview.ts`: a development build, or an internal build
// that asked for them. Anywhere else, this.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/design-system';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';

export function DevelopmentOnlyScreen() {
  const { tokens } = useTheme();

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: tokens.color.surface.background }}>
      <ScreenHeader title="Developer tool" />
      <EmptyState
        layout="screen"
        icon="flask-outline"
        title="Only in development builds"
        message="This is a tool for the people building Diaspora. It is not part of this version of the app."
      />
    </SafeAreaView>
  );
}
