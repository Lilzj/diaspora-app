// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — "Test", and its answer (Frontend Phase 18, §35)
//
// The answer opens over the page, whatever it is. It was drawn at the end of the
// page, while the button stays at the foot of the screen: in the builder the two
// were some 6,500 pixels apart. Somebody who pressed "Test" from the top saw
// nothing change, whether the answer was good or a refusal (23 Dec 2026).
//
// It is not beside the button, as a problem with saving is: a good answer can be
// longer than a small phone is tall. Nor does the page move to it. They would
// lose their place, and an answer left on the page is soon about a rule that has
// been changed since.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';
import { useTheme } from '@/design-system';
import { useAutomationSimulation } from '@/hooks/automation';
import { isAutomationError, toAutomationError, type AutomationError } from '@/lib/automation/errors';
import type { AutomationDraft, AutomationScope, AutomationSimulation } from '@/types/automation';
import { AutomationErrorNotice } from './AutomationNotices';
import { SimulationResult } from './AutomationPreview';

export interface AutomationTestButtonProps {
  draft: AutomationDraft;
  scope: AutomationScope;
  /** What to check the rule against, where the member chose something real. */
  sampleSubjectId?: string | null;
}

export function AutomationTestButton({ draft, scope, sampleSubjectId = null }: AutomationTestButtonProps) {
  const { tokens } = useTheme();
  const simulator = useAutomationSimulation(scope);
  const [answer, setAnswer] = useState<AutomationSimulation | AutomationError | null>(null);
  // Apart from the answer, which is still there to see while the sheet slides away.
  const [isOpen, setIsOpen] = useState(false);

  const test = async () => {
    // It throws only when the phone cannot stand in: for a chosen event, or a
    // rule the platform refused. That is an answer too.
    setAnswer(await simulator.mutateAsync({ draft, sampleSubjectId }).catch(toAutomationError));
    setIsOpen(true);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Test this automation"
        accessibilityHint="Shows what would happen. Nothing is actually sent."
        onPress={test}
        disabled={simulator.isPending}
        style={{ borderColor: tokens.color.surface.border }}
        className="rounded-2xl border px-4 py-3.5 mr-2 flex-row items-center"
      >
        {simulator.isPending ? (
          <ActivityIndicator size="small" color={tokens.color.text.primary} />
        ) : (
          <Icon name="flask-outline" size="xs" tone="primary" />
        )}
        <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold ml-1.5">
          Test
        </Text>
      </Pressable>

      <Sheet visible={isOpen} onClose={() => setIsOpen(false)} title="Test result" testID="automation-test-result">
        {isAutomationError(answer) ? (
          <AutomationErrorNotice message={answer.message} hint={answer.recoveryHint} blame={answer.blame} />
        ) : answer ? (
          <SimulationResult simulation={answer} />
        ) : null}
      </Sheet>
    </>
  );
}
