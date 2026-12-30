// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Automation list row (Frontend Phase 18, §6 · §62 · §67)
//
// One automation, as it appears in the Automation Center.
//
// ── Why the row carries two badges ───────────────────────────────────────────
//
// Status and support answer different questions, and an automation can be
// ACTIVE + BACKEND_GAP — switched on, and unable to run. A single badge would
// have to pick one of those to say, and either choice is a lie: "Active" implies
// it works; "Does nothing" implies that nobody switched it on.
//
// ── §62, and the accessibility decision worth explaining ─────────────────────
//
// The whole row is one accessibility element with a composed label, rather than
// six focusable children. A screen reader user swiping through a list of
// twenty automations wants twenty stops, not a hundred and twenty — and the
// composed label carries everything the visual row carries, in the order it
// reads.
// ─────────────────────────────────────────────────────────────────────────────

import React, { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { spoken } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { useTheme } from '@/design-system';
import { triggerDefinition } from '@/lib/automation/triggers';
import { whyItStopped } from '@/lib/automation/authority';
import { supportOf } from '@/lib/automation/left-out';
import { describeSchedule } from '@/lib/automation/schedule';
import {
  AUTOMATION_RUN_PRESENTATION,
  AUTOMATION_STATUS_PRESENTATION,
  type AutomationDefinition,
} from '@/types/automation';
import { AutomationStatusBadge, isLimitedSupport, SupportBadge, supportInWords } from './AutomationNotices';

export interface AutomationRowProps {
  automation: AutomationDefinition;
  onPress: () => void;
}

/**
 * Memoised because §67 asks the centre to stay responsive with large lists and
 * because the list re-renders whenever connectivity flips — without this, two
 * hundred rows re-render every time the network blinks.
 */
export const AutomationRow = memo(function AutomationRow({
  automation,
  onPress,
}: AutomationRowProps) {
  const { tokens } = useTheme();

  const trigger = triggerDefinition(automation.trigger.key);

  const subtitle = useMemo(() => {
    const parts: string[] = [];
    if (trigger) parts.push(trigger.label);
    if (automation.schedule) parts.push(describeSchedule(automation.schedule));
    if (automation.conditions.length > 0) {
      parts.push(
        `${automation.conditions.length} ${automation.conditions.length === 1 ? 'condition' : 'conditions'}`
      );
    }
    return parts.join(' · ');
  }, [trigger, automation.schedule, automation.conditions.length]);

  /**
   * The last-run line.
   *
   * Absent rather than "Never run" when there is no history, because in this
   * build *nothing* has run and a column of "Never run" would read as a fault.
   * The support badge already says why.
   */
  const lastRun = useMemo(() => {
    if (!automation.lastRunStatus) return null;
    return AUTOMATION_RUN_PRESENTATION[automation.lastRunStatus].label;
  }, [automation.lastRunStatus]);

  const whyStopped = whyItStopped(automation);
  const support = supportOf(automation);

  const accessibilityLabel = useMemo(() => {
    const parts = [
      automation.name,
      AUTOMATION_STATUS_PRESENTATION[automation.status].accessibilityLabel,
      isLimitedSupport(support) ? supportInWords(support, true).label : '',
      subtitle,
    ];
    if (whyStopped) parts.push(whyStopped);
    if (lastRun) parts.push(`Last run: ${lastRun}`);
    if (automation.isSimulated) parts.push('Simulated');
    // Not `join('. ')`: the reason is a sentence and brings its own full stop.
    return parts.filter(Boolean).reduce((said, part) => spoken(said, part));
  }, [automation, support, subtitle, whyStopped, lastRun]);

  return (
    <Card
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens this automation"
      onPress={onPress}
      className="mb-3"
      testID={`automation-row-${automation.id}`}
    >
      <View className="flex-row items-start">
        <View className="flex-1 pr-2">
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-sm font-bold leading-snug"
            numberOfLines={2}
          >
            {automation.name}
          </Text>

          {subtitle ? (
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-[11px] font-semibold mt-1 leading-relaxed"
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <Icon name="chevron-forward" size="xs" tone="muted" />
      </View>

      {/* Badges are `importantForAccessibility="no-hide-descendants"` because the
          row's own label already carries every word they render. Without it a
          screen reader announces "Active" twice. */}
      <View
        className="flex-row items-center flex-wrap mt-3"
        importantForAccessibility="no-hide-descendants"
      >
        <View className="mr-1.5 mb-1">
          <AutomationStatusBadge
            status={automation.status}
            isSimulated={automation.isSimulated}
            compact
          />
        </View>
        {/* Marked only when it does not fully work: see `isLimitedSupport`. */}
        {isLimitedSupport(support) ? (
          <View className="mr-1.5 mb-1">
            <SupportBadge support={support} compact saved />
          </View>
        ) : null}

        {lastRun ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold mb-1"
          >
            Last: {lastRun}
          </Text>
        ) : null}
      </View>

      {whyStopped ? (
        <Notice
          // Finished is what its owner asked for, not a fault.
          tone={automation.status === 'EXPIRED' ? 'info' : 'error'}
          compact
          className="mt-2"
          importantForAccessibility="no-hide-descendants"
        >
          {whyStopped}
        </Notice>
      ) : null}
    </Card>
  );
});

// ═════════════════════════════════════════════════════════════════════════════
// SAVED SEARCH ROW — §30
// ═════════════════════════════════════════════════════════════════════════════

export interface SavedSearchRowProps {
  name: string;
  querySummary: string;
  subject: string;
  alertsEnabled: boolean;
  alertFrequency: string;
  isSimulated: boolean;
  onPress: () => void;
  onToggleAlerts: () => void;
}

const SUBJECT_LABELS: Record<string, string> = {
  jobs: 'Jobs',
  marketplace: 'Marketplace',
  housing: 'Housing',
  providers: 'Providers',
  events: 'Events',
};

export const SavedSearchRow = memo(function SavedSearchRow({
  name,
  querySummary,
  subject,
  alertsEnabled,
  alertFrequency,
  isSimulated,
  onPress,
  onToggleAlerts,
}: SavedSearchRowProps) {
  const { tokens } = useTheme();

  // The first match rings at once, and more within the hour wait for the daily
  // push. Each of them is in the inbox straight away.
  const alertText = alertsEnabled
    ? alertFrequency === 'instant'
      ? 'Alerts on — at most one an hour'
      : `Alerts on — ${alertFrequency}`
    : 'Alerts off';

  return (
    <Card className="mb-3" testID={`saved-search-row-${name}`}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${name}. ${SUBJECT_LABELS[subject] ?? subject}. ${querySummary}. ${alertText}${isSimulated ? '. Simulated' : ''}`}
        accessibilityHint="Opens this saved search"
        onPress={onPress}
      >
        <View className="flex-row items-start">
          <View className="flex-1 pr-2">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-sm font-bold leading-snug"
              numberOfLines={1}
            >
              {name}
            </Text>
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-[11px] font-semibold mt-0.5"
              numberOfLines={1}
            >
              {SUBJECT_LABELS[subject] ?? subject} · {querySummary}
            </Text>
          </View>
          <Icon name="chevron-forward" size="xs" tone="muted" />
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: alertsEnabled }}
        accessibilityLabel={`Alerts for ${name}`}
        accessibilityHint={alertsEnabled ? 'Turns alerts off' : 'Turns alerts on'}
        onPress={onToggleAlerts}
        className="flex-row items-center mt-3"
      >
        <Icon
          name={alertsEnabled ? 'notifications' : 'notifications-off-outline'}
          size="xs"
          tone={alertsEnabled ? 'success' : 'muted'}
        />
        <Text
          style={{
            color: alertsEnabled ? tokens.color.success.default : tokens.color.text.placeholder,
          }}
          className="text-[11px] font-bold ml-1.5"
        >
          {alertText}
        </Text>
      </Pressable>
    </Card>
  );
});
