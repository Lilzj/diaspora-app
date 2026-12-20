// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Automation Center (Frontend Phase 18, §6 · §67)
//
// The central automation management experience §6 asks for, at `/automation`.
//
// ── §6's instruction, and what it rules out ──────────────────────────────────
//
// *"Do not create multiple automation management screens across modules."*
//
// So this is the only list of automations in the application. A member with a
// job alert, a community welcome rule and a calendar automation sees all three
// here, in one list, with one set of controls — not three module-specific
// screens that each know about a third of their automations.
//
// The contextual entry points on an event, a job or a listing create an
// automation and then bring the member *here* to manage it. That is the
// difference between an entry point and a second management screen.
//
// ── Why the empty state is three different screens ───────────────────────────
//
// "You have no automations" is only one of the reasons this list can be empty,
// and the other two need different sentences:
//
//   * The member genuinely has none  → offer templates. An invitation.
//   * The platform has no registry   → say so, and name the gap. Not their
//                                      problem, and offering "create one"
//                                      would lead to a screen that cannot save.
//   * A filter excluded everything   → say which filter, and offer to clear it.
//
// A single "Nothing here" would be wrong in two of the three cases, and in the
// second it would be a lie about whose fault it is.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/Button';
import { Chip, FilterChips } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListEmpty, ListState } from '@/components/ListState';
import {
  FloatingFooter,
  useBottomInset,
  useFloatingFooter,
} from '@/components/layout/bottom-inset';
import { shadow, useTheme } from '@/design-system';
import { useMyOrganizations } from '@/hooks/community-life';
import { useAutomationScopeStore } from '@/store/automation-scope';
import {
  useAutomationAccess,
  useAutomations,
  useAutomationSupport,
  useAvailableScopes,
  useScopeFor,
} from '@/hooks/automation';
import { AutomationErrorNotice, AutomationRow, ScopePicker } from '@/components/automation';
import { can, evaluateQuota } from '@/lib/automation/access';
import { trackAutomationEvent } from '@/lib/automation/events';
import { automationKeys } from '@/lib/automation/query-keys';
import { useAuthStore } from '@/store/auth';
import { useRefreshControl } from '@/hooks/usePullToRefresh';
import {
  DEFAULT_AUTOMATION_FILTERS,
  type AutomationDefinition,
  type AutomationFilterTab,
  type AutomationOwnerKind,
} from '@/types/automation';
import { Card } from '@/components/Card';
import { BleedScrollView, Gutter, useScreenGutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';

const TABS: { value: AutomationFilterTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'draft', label: 'Drafts' },
];

export default function AutomationCenterScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();

  // The CTA floats over the list, so the list has to end above it. Measuring it
  // rather than estimating: the control grows by ~42pt when the quota warning
  // appears, and the 120pt that used to be hard-coded here covered the short
  // form and not the tall one.
  const footer = useFloatingFooter();
  const bottomInset = useBottomInset({ footerHeight: footer.height });

  // §45: the Center shows one scope at a time rather than merging them. A
  // member's personal automations and the community ones they help run have
  // different audiences and different permissions, and a single merged list
  // would make "who does this reach?" a per-row question.
  const [ownerKind, setOwnerKind] = useState<AutomationOwnerKind>('user');

  const scope = useScopeFor(ownerKind);
  const { access } = useAutomationAccess(scope);
  const { support } = useAutomationSupport();
  const { kinds } = useAvailableScopes();

  const [tab, setTab] = useState<AutomationFilterTab>('all');

  const filters = useMemo(() => ({ ...DEFAULT_AUTOMATION_FILTERS, tab }), [tab]);

  const { automations, isLoading, isFetchingMore, hasMore, loadMore, error, refetch } =
    useAutomations(scope, filters);

  // A list a member opens to see whether anything has run since. Pulling is the
  // gesture they already try.
  const refreshControl = useRefreshControl(refetch);

  useEffect(() => {
    trackAutomationEvent('automation.center.viewed', { automationCount: automations.length });
    // Once per mount rather than on every change to `automations`: the list
    // re-resolves whenever connectivity flips, and an event per flip would make
    // "how many people opened this screen" uncountable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCount = useMemo(
    () => automations.filter((automation) => automation.status === 'ACTIVE').length,
    [automations]
  );

  const quota = evaluateQuota(activeCount, access);
  const canCreate = can('create-personal', access);

  // Whether automations run is the deployment's to say, and only its answer says
  // it (held-reads audit, 20 Dec 2026). `support` is null until it is read, and
  // the read settles its four parts together and never fails, so a capability set
  // that did not answer arrives as "no engine". The line under the counts said
  // the deployment was not running automations on every visit, and whenever the
  // connection dropped. `hasExecutionHistory` is true exactly when the capability
  // set answered (`fetchCertifiedAutomationSupport`).
  const queryClient = useQueryClient();
  const memberId = useAuthStore((state) => state.user?.userId ?? null);
  const running = !support ? null : support.hasExecutionHistory ? support.hasExecutionEngine : 'unchecked';
  const checkRunningAgain = () =>
    void queryClient.refetchQueries({ queryKey: automationKeys.platformSupport(memberId) });

  // Counted once the list has answered: "0 active · 0 in total" is a count.
  const isCounted = !isLoading && !(error && automations.length === 0);

  const openAutomation = useCallback((automation: AutomationDefinition) => {
    router.push(`/automation/${automation.id}` as never);
  }, []);

  const renderRow = useCallback(
    ({ item }: { item: AutomationDefinition }) => (
      <AutomationRow automation={item} onPress={() => openAutomation(item)} />
    ),
    [openAutomation]
  );

  return (
    // `bottom` is deliberately absent: the footer and the list each offset
    // themselves from `insets.bottom`, and a root that also padded by it would
    // count the gesture bar twice.
    <SafeAreaView
      className="flex-1"
      edges={['left', 'right']}
      style={{ backgroundColor: tokens.color.surface.background }}
    >
      <ScreenHeader
        title="Automations"
        showBack
        actions={[
          {
            icon: 'settings-outline',
            label: 'Automation settings',
            onPress: () => router.push('/automation/settings' as never),
          },
        ]}
      />

      <Gutter>
        <View className="mt-2">
          <ScopePicker scopes={kinds} selected={ownerKind} onSelect={setOwnerKind} compact />
        </View>

        {/* Which organisation, when the member helps run more than one. Without
            it the scope would silently be the first, and an automation would be
            written for a body its author did not choose. */}
        {ownerKind === 'organization' ? <OrganizationScopeRow selectedId={scope.ownerId} /> : null}

        {isCounted ? (
          <Summary activeCount={activeCount} totalCount={automations.length} canExecute={running !== false} />
        ) : null}

        {running === 'unchecked' ? (
          <Notice
            tone="warning"
            compact
            className="mb-3"
            actions={[{ label: 'Try again', onPress: checkRunningAgain }]}
          >
            We could not check whether automations are running at the moment.
          </Notice>
        ) : null}

        <TabBar tab={tab} onChange={setTab} />
      </Gutter>

      <ListState
        loading={isLoading}
        loadingLabel="Loading automations"
        error={
          error && automations.length === 0 ? (
            <ScrollView className="flex-1 pt-2" contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
              {/* A gap and a network failure read very differently here, and
                  `blame` is what makes the difference visible: a platform gap gets
                  no retry button, because pressing it would fail identically for
                  ever. §77. */}
              <AutomationErrorNotice
                /* Was: "Diaspora cannot store automations yet" / "this part of
                   Diaspora is still being built". Automations are stored — the
                   registry answers, `POST /automations` persists a definition and
                   it comes back with a `nextRunAt`. A `platform` blame here means
                   something the platform owns went wrong on *this* request, not
                   that the capability is absent, so the wording says that. */
                message={
                  error.blame === 'platform'
                    ? 'Your automations could not be loaded'
                    : error.message
                }
                hint={
                  error.blame === 'platform'
                    ? (error.recoveryHint
                      ?? 'This is on the platform rather than on your setup. Anything you have already saved is untouched.')
                    : error.recoveryHint
                }
                blame={error.blame}
                tone={error.blame === 'platform' ? 'error' : undefined}
                onRetry={error.blame !== 'platform' ? refetch : undefined}
              />
            </ScrollView>
          ) : null
        }
      >
        {/* Mounted when empty too, so pulling still refreshes an empty list. */}
        <FlashList
          data={automations}
          keyExtractor={(item) => item.id}
          renderItem={renderRow}
          // §67: virtualized and paged. A member with two hundred automations
          // scrolls rather than waits, and pages arrive twenty at a time.
          onEndReached={hasMore ? loadMore : undefined}
          onEndReachedThreshold={0.5}
          contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}
          refreshControl={refreshControl}
          ListEmptyComponent={<EmptyForTab tab={tab} onClearFilter={() => setTab('all')} />}
          ListFooterComponent={
            isFetchingMore ? (
              <View className="py-6 items-center">
                <ActivityIndicator color={tokens.color.primary[500]} />
              </View>
            ) : null
          }
        />
      </ListState>

      {canCreate ? (
        <FloatingFooter
          {...footer.props}
          // The elevated shadow token, turned to point up from the foot of the screen (VI-029).
          style={{ ...shadow.elevated, shadowOffset: { width: 0, height: -4 } }}
        >
          {quota.isNearLimit || quota.isAtLimit ? (
            // §55: warn before the limit rather than refusing at it.
            <Notice
              tone="warning"
              compact
              className="mb-2"
              accessibilityLabel={
                quota.isAtLimit
                  ? `You have used all ${quota.limit} of your automations.`
                  : `${quota.remaining} of your ${quota.limit} automations left.`
              }
            >
              {quota.isAtLimit
                ? `You have used all ${quota.limit} automations. Turn one off to add another.`
                : `${quota.remaining} of ${quota.limit} left`}
            </Notice>
          ) : null}

          <Button
            label="Create an automation"
            icon="add"
            size="lg"
            disabled={quota.isAtLimit}
            onPress={() => router.push('/automation/templates' as never)}
          />
        </FloatingFooter>
      ) : null}
    </SafeAreaView>
  );
}

/**
 * The two counts at the top.
 *
 * "Active" and "total" rather than a progress figure — Phase 16 established the
 * reasoning and it holds here: a progress bar implies a target, and there is no
 * number of automations somebody is supposed to reach. Having none is a
 * perfectly good way to use this application.
 */
function Summary({
  activeCount,
  totalCount,
  canExecute,
}: {
  activeCount: number;
  totalCount: number;
  canExecute: boolean;
}) {
  const { tokens } = useTheme();

  return (
    <Card
      accessible
      accessibilityRole="text"
      accessibilityLabel={
        canExecute
          ? `${activeCount} active of ${totalCount} ${countNoun(totalCount, 'automation')}.`
          : `${activeCount} active of ${totalCount} ${countNoun(totalCount, 'automation')}. This deployment is not running them at the moment.`
      }
      padding="none"
      className="px-4 py-3 mb-3 mt-2"
    >
      <View className="flex-row items-center">
        <Text style={{ color: tokens.color.text.primary }} className="text-lg font-bold">
          {activeCount}
        </Text>
        <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-bold ml-1.5">
          active
        </Text>
        <Text style={{ color: tokens.color.text.placeholder }} className="text-xs font-bold ml-2">
          · {totalCount} in total
        </Text>
      </View>

      {/* Said once, at the top, rather than on every row. A member should learn
          this in one place and then read their list normally.

          `canExecute` is now read from the deployment's own capability and
          catalogue documents rather than from a hardcoded `false`, so this line
          appears only when the served catalogue really carries no available
          trigger or no available action. The wording changed with it: it used to
          say "Diaspora cannot run automations automatically yet", which was a
          claim about the platform, and the platform runs them. */}
      {!canExecute ? (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-medium mt-1.5 leading-relaxed"
        >
          This deployment is not running automations at the moment. Anything you set up here is
          saved and will start running when it is.
        </Text>
      ) : null}
    </Card>
  );
}

function TabBar({
  tab,
  onChange,
}: {
  tab: AutomationFilterTab;
  onChange: (tab: AutomationFilterTab) => void;
}) {
  return (
    <BleedScrollView
      className="mb-3"
      accessibilityRole="tablist"
    >
      {TABS.map((entry) => (
        <Chip
          key={entry.value}
          label={entry.label}
          size="sm"
          selected={tab === entry.value}
          accessibilityRole="tab"
          onPress={() => onChange(entry.value)}
          className="mr-2"
        />
      ))}
    </BleedScrollView>
  );
}

/**
 * See the file header: three empty states, because there are three reasons.
 * The registry failing is the error above; these are the other two.
 */
function EmptyForTab({
  tab,
  onClearFilter,
}: {
  tab: AutomationFilterTab;
  onClearFilter: () => void;
}) {
  if (tab !== 'all') {
    return (
      <ListEmpty
        icon="funnel-outline"
        title="Nothing in this list"
        message="You have automations, but none of them are in this group right now."
        action={{ label: 'Show all', onPress: onClearFilter }}
      />
    );
  }

  // The way forward is the screen's one action, "Create an automation", which
  // opens the ready-made ones. A "Browse ready-made ones" card stood here and
  // opened the same screen: one action twice, one above the other (VI-054). It
  // was a solid amber card until Wave 2j drew it as a row (VI-066). The empty
  // state explains; it does not repeat the button. The registry's error above
  // offered the card too.
  return (
    <ListEmpty
      icon="sparkles-outline"
      title="Let Diaspora do the watching"
      message="Set something up once and it keeps an eye out for you — a job in the right place, a home in your budget, a reminder before an event starts."
    />
  );
}

/**
 * Which organisation these automations belong to.
 *
 * Shown only under the organisation scope, and only says anything when there is
 * something to say: one organisation is named, several are offered as chips, and
 * none means the member helps run no organisation — in which case the scope is
 * not offered at all and this never renders.
 */
function OrganizationScopeRow({ selectedId }: { selectedId: string }) {
  const { tokens } = useTheme();
  const { data: organizations } = useMyOrganizations();
  const setOrganizationId = useAutomationScopeStore((state) => state.setOrganizationId);

  if (organizations.length === 0) return null;

  if (organizations.length === 1) {
    return (
      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-[11px] font-semibold mt-2"
      >
        For {organizations[0].name}
      </Text>
    );
  }

  return (
    <FilterChips
      options={organizations.map((organization) => ({
        value: organization.organizationId,
        label: organization.name,
      }))}
      value={selectedId}
      onChange={setOrganizationId}
      size="sm"
      bleed
      accessibilityLabel="Which organisation these automations are for"
      className="mt-2"
    />
  );
}
