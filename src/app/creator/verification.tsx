// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Creator verification (Frontend Phase 7, §8)
//
// The whole application lifecycle on one screen, because it is one thing that
// changes state rather than eleven screens: not eligible → eligible → draft →
// submitted → under review → more information → approved / rejected → appeal.
//
// **The frontend decides nothing here.** §8: "Do not implement identity
// verification logic inside the frontend. Trust/Identity remain authoritative."
// Three consequences, all visible in the code:
//
//   * Every requirement's `isMet` is served. There is no comparison anywhere in
//     this file between what the member has done and what the programme asks
//     for.
//   * The identity requirement routes to `/verification/identity` — the real
//     Trust flow — and this screen collects nothing about it.
//   * Submitting is refused server-side when requirements are unmet, and that
//     refusal renders. The disabled button is a courtesy, not the control.
//
// The acknowledgement step exists because a programme application is a
// declaration, and a member should have to say "yes, I have done these" rather
// than have the app assert it for them.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNotification } from '@/providers/notification-provider';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/design-system';
import { useAuthStore } from '@/store/auth';
import { Button } from '@/components/Button';
import { ChoiceCard } from '@/components/ChoiceCard';
import {
  CreatorCard,
  CreatorScreen,
  CreatorSection,
  CreatorStatusChip,
  RequirementList,
} from '@/components/creator-economy';
import { FinancialErrorInline } from '@/components/financial';
import {
  useCreatorAccess,
  useCreatorVerification,
  useCreatorVerificationActions,
} from '@/hooks/creator-economy';
import { canApply as canApplyFor, describeUnsent, mustOpen } from '@/lib/creator/verification-application';
import { checkCreatorAccess, CreatorCapabilities } from '@/lib/domain/creator-access';
import { presentVerificationState, verificationRound } from '@/lib/domain/creator-economy';
import { trackCreatorEvent } from '@/lib/platform/creator-analytics';
import { formatRelativeTime } from '@/utils/format';
import type { FinancialError } from '@/lib/transport/financial-errors';
import type { CreatorRequirement } from '@/types/creator-economy';
import { appRouteFor } from '@/lib/platform/server-route';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Notice, NoticeText } from '@/components/Notice';
import { Gutter } from '@/components/layout/gutter';

const APPEAL_MINIMUM = 20;

export default function CreatorVerificationScreen() {
  const { showAlert } = useNotification();
  const { tokens } = useTheme();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const query = useCreatorVerification();
  const actions = useCreatorVerificationActions();
  const access = useCreatorAccess();

  const [acknowledged, setAcknowledged] = useState<Set<string>>(new Set());
  const [appealReason, setAppealReason] = useState('');
  const [isAppealing, setAppealing] = useState(false);

  useEffect(() => {
    trackCreatorEvent('creator.verification.viewed', {
      state: String(query.verification?.state ?? 'unknown'),
    });
  }, [query.verification?.state]);

  const refusal = checkCreatorAccess(CreatorCapabilities.ApplyVerification, {
    accountState,
    isAuthenticated,
    creatorStatus: access.creatorStatus,
  });

  const verification = query.verification;
  const presentation = verification ? presentVerificationState(verification.state) : null;
  const round = verification ? verificationRound(verification) : null;
  const unsent = verification && actions.apply.data ? describeUnsent(actions.apply.data, verification) : null;

  const unmet = useMemo(
    () => (verification?.requirements ?? []).filter((requirement) => !requirement.isMet),
    [verification]
  );

  const allAcknowledged =
    verification !== null &&
    verification !== undefined &&
    verification.requirements.every((requirement) => acknowledged.has(requirement.key));

  const canSubmit = unmet.length === 0 && allAcknowledged && !actions.apply.isPending;

  const openRequirement = useCallback((requirement: CreatorRequirement) => {
    if (requirement.actionRoute) router.push(appRouteFor(requirement.actionRoute) as never);
  }, []);

  const submit = useCallback(() => {
    if (!verification) return;
    if (mustOpen(verification)) trackCreatorEvent('creator.verification.started');

    actions.apply.mutate(
      { held: verification, acknowledgedRequirements: Array.from(acknowledged) },
      {
        onSuccess: ({ kind }) => {
          if (kind !== 'sent') return;
          trackCreatorEvent(
            verification.state === 'MoreInformationRequired'
              ? 'creator.verification.resubmitted'
              : 'creator.verification.submitted'
          );
        },
      }
    );
  }, [acknowledged, actions.apply, verification]);

  const appeal = useCallback(() => {
    actions.appeal.mutate(appealReason.trim(), {
      onSuccess: () => {
        setAppealing(false);
        setAppealReason('');
        trackCreatorEvent('creator.verification.appealed');
      },
    });
  }, [actions.appeal, appealReason]);

  const checkAgain = async () => {
    const { data, isError } = await query.refetch();

    if (isError || !data) {
      showAlert({
        type: 'error',
        title: 'We could not check',
        message: 'No answer came back. Check your connection and try again.',
      });
      return;
    }

    const remaining = data.requirements.filter((requirement) => !requirement.isMet).length;
    if (remaining > 0) {
      // `info`, not `success`: the member asked whether they can apply and the answer is no.
      // Styling that green tells them in colour the opposite of what it tells them in words.
      // Found by capability-claims.test.ts, which rejects a success alert whose own copy says the
      // thing has not happened.
      showAlert({
        type: 'info',
        title: 'Not yet',
        message: `You still have ${remaining} requirement${remaining === 1 ? '' : 's'} to complete.`,
      });
    }
  };

  const isTerminalGood = verification?.state === 'Approved';
  const isInReview =
    verification?.state === 'Submitted' ||
    verification?.state === 'UnderReview' ||
    verification?.state === 'AppealPending';
  const canApply = verification !== null && canApplyFor(verification) && access.canApplyVerification;

  return (
    <CreatorScreen
      title="Creator verification"
      subtitle="Diaspora reviews this — the app only shows you where it is"
      availability={{
        gapKey: 'verification',
        gapDetail: "The creator programme's application, review and decision are simulated. Identity and country verification underneath are real, and this screen sends you to them rather than collecting anything itself.",
        isEnabled: query.isEnabled,
        refusal,
      }}
      // A read that fails later leaves the page as it was, with what became of the application on it.
      load={{ isLoading: query.isLoading, error: verification ? null : query.error, onRetry: query.refetch }}
      footer={
        canApply || unsent ? (
          <>
            {canApply ? (
              <Button
                label={verification.state === 'MoreInformationRequired' ? 'Resubmit' : 'Submit application'}
                accessibilityLabel={
                  canSubmit
                    ? 'Submit your creator verification application'
                    : unmet.length > 0
                      ? `${unmet.length} requirement${unmet.length === 1 ? '' : 's'} still to complete before you can apply`
                      : 'Acknowledge every requirement before submitting'
                }
                disabled={!canSubmit}
                isLoading={actions.apply.isPending}
                loadingLabel="Submitting…"
                onPress={submit}
                size="lg"
              />
            ) : null}

            {unsent ? (
              <Notice
                tone={unsent.tone}
                title={unsent.title}
                accessibilityRole="alert"
                className={canApply ? 'mt-2.5' : undefined}
              >
                {unsent.message}
              </Notice>
            ) : null}
          </>
        ) : undefined
      }
    >
      {verification && presentation && round ? (
        <Gutter className="pt-5">
          {/* ── Where it is ──────────────────────────────────────────────── */}
          <CreatorCard style={{ marginBottom: 20 }}>
            <View className="flex-row items-start">
              <View className="flex-1 mr-3">
                <CreatorStatusChip presentation={presentation} />
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-[13px] font-semibold mt-2.5 leading-relaxed"
                >
                  {presentation.description}
                </Text>
              </View>
            </View>

            <View
              style={{ borderTopColor: tokens.color.border.default }}
              className="border-t mt-4 pt-3.5"
            >
              {round.submittedAt ? (
                <TimelineLine label="Submitted" at={round.submittedAt} />
              ) : null}
              {round.reviewStartedAt ? (
                <TimelineLine label="Review started" at={round.reviewStartedAt} />
              ) : null}
              {round.decidedAt ? (
                <TimelineLine label="Decided" at={round.decidedAt} />
              ) : null}
              {/* Nothing renews by itself. After this date the creator has to apply again. */}
              {verification.expiresAt && isTerminalGood ? (
                <TimelineLine label="Approval ends" at={verification.expiresAt} />
              ) : null}
              {verification.respondByAt ? (
                <TimelineLine label="Respond by" at={verification.respondByAt} isUrgent />
              ) : null}
            </View>
          </CreatorCard>

          {/* ── The reviewer said something ──────────────────────────────── */}
          {round.decisionReason ? (
            <Notice
              tone={verification.state === 'Approved' ? 'success' : 'error'}
              title="What the reviewer said"
              className="mb-5"
              accessibilityLabel={`Decision: ${round.decisionReason}`}
            >
              {round.decisionReason}
            </Notice>
          ) : null}

          {round.informationRequested.length > 0 ? (
            <Notice
              tone="warning"
              title="What the reviewer needs"
              className="mb-5"
              accessibilityLabel={`The reviewer needs: ${round.informationRequested.join('. ')}`}
            >
              {round.informationRequested.map((item, index) => (
                <NoticeText key={index}>• {item}</NoticeText>
              ))}
            </Notice>
          ) : null}

          {/* ── Requirements ─────────────────────────────────────────────── */}
          <CreatorSection
            title="Requirements"
            subtitle="Diaspora decides whether each is met. The app just shows you."
          >
            <CreatorCard>
              <RequirementList
                requirements={verification.requirements}
                onAction={openRequirement}
              />
            </CreatorCard>
          </CreatorSection>

          {/* ── Acknowledgement ──────────────────────────────────────────── */}
          {canApply ? (
            <CreatorSection
              title="Before you apply"
              subtitle="Confirm each of these is true. Diaspora checks them again."
            >
              {verification.requirements.map((requirement) => (
                <ChoiceCard
                  key={requirement.key}
                  multiple
                  title={requirement.label}
                  selected={acknowledged.has(requirement.key)}
                  accessibilityLabel={`Confirm: ${requirement.label}`}
                  onPress={() =>
                    setAcknowledged((current) => {
                      const next = new Set(current);
                      if (next.has(requirement.key)) next.delete(requirement.key);
                      else next.add(requirement.key);
                      return next;
                    })
                  }
                  className="mb-3"
                />
              ))}
            </CreatorSection>
          ) : null}

          {/* ── Evidence ─────────────────────────────────────────────────── */}
          {verification.evidence.length > 0 ? (
            <CreatorSection
              title="Supporting material"
              subtitle="Held by Diaspora. The app never stores a copy."
            >
              <CreatorCard padded={false}>
                {verification.evidence.map((item, index) => (
                  <View
                    key={item.evidenceId}
                    accessible
                    accessibilityLabel={`${item.label}. ${item.status}.${
                      item.rejectionReason ? ` ${item.rejectionReason}` : ''
                    }`}
                    style={{
                      borderBottomColor: tokens.color.border.default,
                      borderBottomWidth: index === verification.evidence.length - 1 ? 0 : 1,
                    }}
                    className="flex-row items-center px-4 py-3.5"
                  >
                    <Icon
                      name={
                        item.status === 'Accepted'
                          ? 'checkmark-circle'
                          : item.status === 'Rejected'
                            ? 'close-circle'
                            : 'hourglass-outline'
                      }
                      size="xs"
                      tone={item.status === 'Accepted' ? 'success' : item.status === 'Rejected' ? 'error' : 'warning'}
                    />
                    <View className="flex-1 ml-3">
                      <Text
                        style={{ color: tokens.color.text.primary }}
                        className="text-[13px] font-bold"
                      >
                        {item.label}
                      </Text>
                      <Text
                        style={{ color: tokens.color.text.placeholder }}
                        className="text-[11px] font-semibold mt-0.5"
                      >
                        {item.rejectionReason ?? `${item.status} · ${formatRelativeTime(item.uploadedAt)}`}
                      </Text>
                    </View>
                  </View>
                ))}
              </CreatorCard>
            </CreatorSection>
          ) : null}

          {/* ── Under review ─────────────────────────────────────────────── */}
          {isInReview ? (
            <Notice tone="info" icon="time-outline" className="mb-5">
              There is nothing else to do. Diaspora will tell you when a reviewer has decided,
              and it will appear in your notifications.
            </Notice>
          ) : null}

          {/* ── Appeal ───────────────────────────────────────────────────── */}
          {verification.canAppeal ? (
            <CreatorSection title="Appeal">
              <CreatorCard>
                {isAppealing ? (
                  <>
                    <Input
                      accessibilityLabel="Why are you appealing?"
                      accessibilityHint={`At least ${APPEAL_MINIMUM} characters`}
                      value={appealReason}
                      onChangeText={setAppealReason}
                      multiline
                      rows={3}
                      placeholder="Tell the review team what they should reconsider, and why."
                    />

                    <Button
                      label="Send appeal"
                      accessibilityLabel="Send your appeal"
                      disabled={appealReason.trim().length < APPEAL_MINIMUM}
                      isLoading={actions.appeal.isPending}
                      loadingLabel="Sending…"
                      onPress={appeal}
                      className="mt-3"
                    />

                    {actions.appeal.isError ? (
                      <View className="mt-2.5">
                        <FinancialErrorInline error={actions.appeal.error as FinancialError} />
                      </View>
                    ) : null}
                  </>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Appeal this decision"
                    onPress={() => setAppealing(true)}
                  >
                    <Text
                      style={{ color: tokens.color.text.link }}
                      className="text-[13px] font-bold"
                    >
                      Appeal this decision
                    </Text>
                    <Text
                      style={{ color: tokens.color.text.placeholder }}
                      className="text-[11px] font-medium mt-1 leading-relaxed"
                    >
                      A different reviewer will look at it.
                    </Text>
                  </Pressable>
                )}
              </CreatorCard>
            </CreatorSection>
          ) : null}

          {/* ── Not eligible ─────────────────────────────────────────────── */}
          {verification.state === 'NotEligible' ? (
            <ListGroup className="mb-6">
              {/* Checks in place, opening nothing: no chevron. */}
              <ListRow
                icon="refresh-outline"
                title="Check again"
                chevron={false}
                accessibilityLabel="Check whether you can apply now"
                onPress={() => void checkAgain()}
              />
            </ListGroup>
          ) : null}
        </Gutter>
      ) : null}
    </CreatorScreen>
  );
}

function TimelineLine({
  label,
  at,
  isUrgent = false,
}: {
  label: string;
  at: string;
  isUrgent?: boolean;
}) {
  const { tokens } = useTheme();

  return (
    <View className="flex-row items-center justify-between py-1">
      <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-bold">
        {label}
      </Text>
      <Text
        style={{ color: isUrgent ? tokens.color.warning.default : tokens.color.text.secondary }}
        className="text-[11px] font-bold"
      >
        {formatRelativeTime(at)}
      </Text>
    </View>
  );
}
