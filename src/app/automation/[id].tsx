// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Automation detail (Frontend Phase 18, §34 · §40 · §44 · §51)
//
// One automation: what it does, whether it can run, what it has done, and the
// controls to pause, resume, test and delete it.
//
// ── §44 and §40, and the number that has to be honest ────────────────────────
//
// Pausing an automation may cancel executions that were already pending, and
// §40 asks that to be handled rather than glossed. The count comes from the
// **server's** response, never from a client-side guess — and in this build it
// is always zero, because nothing is scheduled, which the confirmation says
// plainly rather than pretending there was something to cancel.
//
// ── §51, and why the audit trail is here rather than on its own screen ───────
//
// An audit trail nobody opens is an audit trail nobody checks. It sits at the
// bottom of the automation it belongs to, and every entry carries its
// provenance: a change this device just made reads "on this device" until the
// server confirms it, visually distinct from a server-confirmed entry. §51
// forbids the frontend fabricating audit records, and mixing local optimism
// with server truth would be worse than having no trail at all.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { useNotification } from '@/providers/notification-provider';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router, useLocalSearchParams } from 'expo-router';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { ListState } from '@/components/ListState';
import { useTheme } from '@/design-system';
import {
  useAutomation,
  useAutomationAccess,
  useAutomationAudit,
  useAutomationMutations,
  useAutomationPreview,
  useAutomationRuns,
  useAutomationSimulation,
  usePersonalScope,
} from '@/hooks/automation';
import { useSwitchPresenceOn } from '@/hooks/presence';
import {
  AutomationErrorNotice,
  AutomationPreviewCard,
  AutomationStatusBadge,
  RunRow,
  SimulationResult,
} from '@/components/automation';
import { belongsToAGroup, describeStop, nextStep, pauseWarning } from '@/lib/automation/authority';
import { triggerDefinition } from '@/lib/automation/triggers';
import { trackAutomationEvent } from '@/lib/automation/events';
import { AutomationError } from '@/lib/automation/errors';
import { useBottomInset } from '@/components/layout/bottom-inset';
import type {
  AutomationDefinition,
  AutomationDraft,
  AutomationSimulation,
} from '@/types/automation';
import { backOr } from '@/lib/platform/navigation';
import { Icon } from '@/components/Icon';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

export default function AutomationDetailScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();
  const gutter = useScreenGutter();

  const { showAlert } = useNotification();
  const { tokens } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const automationId = params.id ?? null;

  // The automation's **own** scope, not the viewer's. A community automation
  // previewed under a personal scope would fetch the wrong audience — "only
  // you" for something that reaches a thousand people — which is the most
  // dangerous possible misreading of this screen. Falls back to personal only
  // while the record is loading.
  const personal = usePersonalScope();
  const { automation, isLoading, error } = useAutomation(automationId);
  const scope = automation?.scope ?? personal;
  const { runs, isLoading: runsLoading, error: runsError, refetch: refetchRuns } = useAutomationRuns(automationId);
  const { audit } = useAutomationAudit(automationId);
  const mutations = useAutomationMutations(scope);
  const simulator = useAutomationSimulation(scope);

  const [simulation, setSimulation] = useState<AutomationSimulation | null>(null);
  const [actionError, setActionError] = useState<AutomationError | null>(null);

  const draft = useMemo<AutomationDraft | null>(
    () => (automation ? toDraft(automation) : null),
    [automation]
  );

  const handlePause = useCallback(async () => {
    if (!automation) return;
    setActionError(null);

    try {
      const result = await mutations.setStatus.mutateAsync({
        automationId: automation.id,
        status: 'PAUSED',
      });

      // §40: the count is the server's, and zero is said honestly rather than
      // being hidden. "Nothing was waiting to run" is a true and useful thing
      // to know when the platform has no scheduler.
      if (result.cancelledRuns > 0) {
        showAlert({ type: 'info', title: 'Paused', message: `${result.cancelledRuns} ${result.cancelledRuns === 1 ? 'run that was' : 'runs that were'} waiting to happen ${result.cancelledRuns === 1 ? 'has' : 'have'} been cancelled.` });
      }
    } catch (cause) {
      setActionError(cause instanceof AutomationError ? cause : null);
    }
  }, [automation, mutations, showAlert]);

  const handleResume = useCallback(async () => {
    if (!automation) return;
    setActionError(null);

    try {
      await mutations.setStatus.mutateAsync({
        automationId: automation.id,
        status: 'ACTIVE',
      });
    } catch (cause) {
      setActionError(cause instanceof AutomationError ? cause : null);
    }
  }, [automation, mutations]);

  // The run opens straight away: it is the answer to "what did that do?", and
  // the run page says it in full where the three-row list below cannot.
  const handleRunNow = useCallback(async () => {
    if (!automation) return;
    setActionError(null);

    try {
      const run = await mutations.runNow.mutateAsync(automation.id);
      router.push(`/automation/run/${run.id}?automationId=${automation.id}` as never);
    } catch (cause) {
      setActionError(cause instanceof AutomationError ? cause : null);
    }
  }, [automation, mutations]);

  const handleDelete = useCallback(() => {
    if (!automation) return;

    showAlert({ type: 'error', title: 'Delete this automation?', message: 'It will stop running and cannot be brought back. Anything it has already done stays as it is.', buttons: [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await mutations.remove.mutateAsync(automation.id);
              backOr();
            } catch (cause) {
              setActionError(cause instanceof AutomationError ? cause : null);
            }
          },
        },
      ] });
  }, [automation, mutations, showAlert]);

  const handleTest = useCallback(async () => {
    if (!draft) return;
    setActionError(null);

    try {
      setSimulation(await simulator.mutateAsync(draft));
    } catch (cause) {
      // Refused, as the builder shows it. It was thrown away here, and the
      // button did nothing.
      setSimulation(null);
      setActionError(cause instanceof AutomationError ? cause : null);
    }
  }, [draft, simulator]);

  if (isLoading) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1" style={{ backgroundColor: tokens.color.surface.background }}>
        <ScreenHeader title="Automation" showBack />
        <View className="py-16 items-center">
          <ActivityIndicator color={tokens.color.primary[500]} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !automation || !draft) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1" style={{ backgroundColor: tokens.color.surface.background }}>
        <ScreenHeader title="Automation" showBack />
        <Gutter className="pt-4">
          <AutomationErrorNotice
            /* Was: "Diaspora cannot store automations yet". It can; the
               registry serves this automation by id. A platform blame is a
               fault on this request, and saying otherwise told a member their
               saved automation did not exist. */
            message={
              error?.blame === 'platform'
                ? 'This automation could not be loaded'
                : (error?.message ?? 'That automation could not be found.')
            }
            hint={
              error?.blame === 'platform'
                ? (error?.recoveryHint
                  ?? 'This is on the platform rather than on your setup. The automation itself is untouched.')
                : error?.recoveryHint
            }
            blame={error?.blame ?? 'member'}
            tone={error?.blame === 'platform' ? 'error' : undefined}
          />
        </Gutter>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1" style={{ backgroundColor: tokens.color.surface.background }}>
      <ScreenHeader title={automation.name} showBack />

      <ScrollEndScrollView
        endNavigation={false} className="flex-1" contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        <View className="flex-row items-center mt-2 mb-4">
          <AutomationStatusBadge
            status={automation.status}
            isSimulated={automation.isSimulated}
          />
        </View>

        <StopSection automation={automation} />

        {actionError ? (
          <View className="mb-4">
            <AutomationErrorNotice
              message={actionError.message}
              hint={actionError.recoveryHint}
              blame={actionError.blame}
            />
          </View>
        ) : null}

        <PreviewSection draft={draft} automation={automation} />

        {simulation ? (
          <View className="mb-6">
            <SectionHeading title="Test result" />
            <SimulationResult simulation={simulation} />
          </View>
        ) : null}

        <View className="mb-6">
          <SectionHeading
            title="Recent runs"
            action={
              runs.length > 0
                ? {
                    label: 'See all',
                    onPress: () =>
                      router.push(`/automation/history?automationId=${automation.id}` as never),
                  }
                : undefined
            }
          />

          {/* "I run it myself" (16 Dec 2026): the only way such an automation
              ever runs, so it sits where its runs are listed. Only while it is
              on: a paused automation offers "Turn on" as its one primary
              action, and this one would be refused. */}
          {automation.status === 'ACTIVE' && triggerDefinition(automation.trigger.key)?.delivery === 'manual' ? (
            <View className="mb-3">
              <Button
                label="Run it now"
                accessibilityHint="Runs it once, now. It does what it says under Then."
                variant="primary"
                isLoading={mutations.runNow.isPending}
                onPress={handleRunNow}
              />
            </View>
          ) : null}

          {/* Not "never run". In this build nothing runs, and a bare "never
              run" would read as a fault rather than as the platform's
              state — which the preview above already explains. A failed read
              is not "nothing yet" either: it used to be drawn as one. */}
          <ListState
            loading={runsLoading}
            loadingLabel="Loading runs"
            error={
              runsError && runs.length === 0 ? (
                <AutomationErrorNotice
                  message={runsError.message}
                  hint={runsError.recoveryHint}
                  blame={runsError.blame}
                  onRetry={refetchRuns}
                />
              ) : null
            }
            isEmpty={runs.length === 0}
            empty={{ icon: 'time-outline', title: 'Nothing yet.' }}
          >
            {runs.slice(0, 3).map((run) => (
              <RunRow
                key={run.id}
                run={run}
                showAutomationName={false}
                onPress={() =>
                  router.push(`/automation/run/${run.id}?automationId=${automation.id}` as never)
                }
              />
            ))}
          </ListState>
        </View>

        {audit.length > 0 ? (
          <View className="mb-6">
            <SectionHeading title="History of changes" />
            {audit.map((entry, index) => (
              <View
                key={`${entry.action}-${entry.at}-${index}`}
                accessible
                accessibilityRole="text"
                accessibilityLabel={`${entry.action} by ${entry.actorLabel}${entry.provenance === 'local' ? ', on this device, not yet confirmed' : ''}`}
                className="flex-row items-center py-2"
              >
                {/* A dot, not an icon: the scale starts at 16 px. §51: a locally-known change is visually distinct
                    until the server confirms it. Mixing the two would make the trail worse than useless. */}
                <View className={`w-1.5 h-1.5 rounded-full ${entry.provenance === 'local' ? 'bg-content-muted' : 'bg-content-primary'}`} />
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-[11px] font-bold ml-2.5 capitalize"
                >
                  {entry.action}
                </Text>
                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-medium ml-1.5"
                >
                  by {entry.actorLabel}
                </Text>
                {entry.provenance === 'local' ? (
                  <Text
                    style={{ color: tokens.color.text.placeholder }}
                    className="text-[11px] font-bold ml-1.5"
                  >
                    · on this device
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        <View className="mt-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete this automation"
            onPress={handleDelete}
            className="py-3"
          >
            <Text
              style={{ color: tokens.color.error.default }}
              className="text-xs font-bold text-center"
            >
              Delete this automation
            </Text>
          </Pressable>
        </View>
      </ScrollEndScrollView>

      <ActionBar
        automation={automation}
        isTesting={simulator.isPending}
        isChanging={mutations.setStatus.isPending}
        onTest={handleTest}
        onPause={handlePause}
        onTurnOn={handleResume}
      />
    </SafeAreaView>
  );
}

/** The builder, for the same owner, and with the same template where it came from one. */
function openBuilder({ scope, templateId }: AutomationDefinition) {
  const group = belongsToAGroup(scope.ownerKind) ? `&group=${encodeURIComponent(scope.ownerId)}` : '';
  const template = templateId ? `&template=${encodeURIComponent(templateId)}` : '';
  router.push(`/automation/create?scope=${scope.ownerKind}${group}${template}` as never);
}

const MAIN_BUTTONS = {
  pause: { label: 'Pause', accessibilityLabel: 'Pause this automation', variant: 'outline' },
  turnOn: { label: 'Turn on', accessibilityLabel: 'Turn this automation on', variant: 'primary' },
  setUpNew: { label: 'Set up a new one', variant: 'primary' },
} as const;

/**
 * The bar at the bottom: "Test", and the one thing there is to do next.
 *
 * Its own component for the same reason as the notice below: what the reader
 * may do is asked for the automation's own scope, which has to load first.
 */
function ActionBar({
  automation,
  isTesting,
  isChanging,
  onTest,
  onPause,
  onTurnOn,
}: {
  automation: AutomationDefinition;
  isTesting: boolean;
  isChanging: boolean;
  onTest: () => void;
  onPause: () => void;
  onTurnOn: () => void;
}) {
  const { showAlert } = useNotification();
  const { tokens } = useTheme();
  const { access } = useAutomationAccess(automation.scope);
  const { button, canTest, note } = nextStep(automation, access);
  if (!button && !note) return null;

  // One tap, except for somebody who could not undo it.
  const pause = () => {
    const warning = pauseWarning(automation, access);
    if (!warning) {
      onPause();
      return;
    }

    showAlert({
      type: 'warning',
      title: 'Pause this automation?',
      message: warning,
      buttons: [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Pause', style: 'destructive', onPress: onPause },
      ],
    });
  };

  const press = { pause, turnOn: onTurnOn, setUpNew: () => openBuilder(automation) };

  return (
    <Gutter
      style={{
        backgroundColor: tokens.color.surface.card,
        borderTopColor: tokens.color.surface.border,
      }}
      className="border-t pt-3 pb-6"
    >
      {note ? <Text className="text-xs text-content-secondary leading-relaxed">{note}</Text> : null}

      {button ? (
        <View className={`flex-row ${note ? 'mt-3' : ''}`}>
          {canTest ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Test this automation"
              accessibilityHint="Shows what would happen. Nothing is actually sent."
              onPress={onTest}
              disabled={isTesting}
              style={{ borderColor: tokens.color.surface.border }}
              className="rounded-2xl border px-4 py-3.5 mr-2 flex-row items-center"
            >
              {isTesting ? (
                <ActivityIndicator size="small" color={tokens.color.text.primary} />
              ) : (
                <Icon name="flask-outline" size="xs" tone="primary" />
              )}
              <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold ml-1.5">
                Test
              </Text>
            </Pressable>
          ) : null}

          <Button
            {...MAIN_BUTTONS[button]}
            accessibilityHint={note ?? undefined}
            isLoading={isChanging}
            onPress={press[button]}
            fullWidth={false}
            className="flex-1"
          />
        </View>
      ) : null}
    </Gutter>
  );
}

/**
 * Why the platform stopped it, and what the reader can do about it.
 *
 * Its own component for the same reason as the preview below: what the reader
 * may do is asked for the automation's own scope, which has to load first.
 */
function StopSection({ automation }: { automation: AutomationDefinition }) {
  const { access } = useAutomationAccess(automation.scope);
  const stop = describeStop(automation, access);
  if (!stop) return null;

  return (
    <View className="mb-4">
      <AutomationErrorNotice message={stop.title} hint={stop.detail} tone={stop.tone} />
    </View>
  );
}

/**
 * The preview, for a saved automation.
 *
 * Split into its own component so the hook that builds it — which fetches an
 * audience — is not called until there is a draft. Calling it above the
 * loading guard would fire an audience request for an automation that has not
 * loaded.
 *
 * It says what is true of the automation, not whether whoever is reading may set it
 * up: that is the builder's question, and the bar below answers it here.
 */
function PreviewSection({ draft, automation }: { draft: AutomationDraft; automation: AutomationDefinition }) {
  const preview = useAutomationPreview(draft, automation.scope, automation);
  const switchPresenceOn = useSwitchPresenceOn();

  return (
    <View className="mb-6">
      <AutomationPreviewCard
        preview={preview}
        onNavigate={(route) => router.push(route as never)}
        onAction={(key) => {
          if (key === 'presence.switchOn') void switchPresenceOn();
        }}
        // "Only you" is what a preview falls back on until the server has said who an
        // automation reaches, and it never says so to somebody without the role. With this
        // left out, "Tell the community" above still says that it reaches other people.
        showAudience={preview.audience.kind !== 'self'}
        saved
      />
    </View>
  );
}

function SectionHeading({
  title,
  action,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
}) {
  const { tokens } = useTheme();

  return (
    <View className="flex-row items-center justify-between mb-2">
      <Text
        accessibilityRole="header"
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-bold uppercase tracking-widest"
      >
        {title}
      </Text>

      {/* "See all" opens the history: neutral with the faint chevron, as a ListRow's
          is. It was amber (Wave 3f). */}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          className="flex-row items-center"
        >
          <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-bold">
            {action.label}
          </Text>
          <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A saved automation, as the shape the builder and the preview take. */
function toDraft(automation: AutomationDefinition): AutomationDraft {
  return {
    id: automation.id,
    name: automation.name,
    description: automation.description,
    scope: automation.scope,
    source: automation.source,
    templateId: automation.templateId,
    trigger: automation.trigger,
    conditions: automation.conditions,
    actions: automation.actions,
    schedule: automation.schedule,
  };
}
