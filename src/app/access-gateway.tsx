import React, { useState, useCallback } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from '@/components/layout/KeyboardAwareScrollView';
import { router, useFocusEffect } from 'expo-router';
import { useAuthStore } from '@/store/auth';
import { grantsCommunityAccess } from '@/lib/domain/access-state';
import { useMyAppeals, useMyVerifications, useSubmitAppeal } from '@/hooks/trust';
import { APPEAL_REASON_MIN_LENGTH, isAppealAlreadyOpenError, trustErrorMessage } from '@/lib/api/trust-api';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { ListLoading } from '@/components/ListState';
import { Notice } from '@/components/Notice';
import { AppealCard, isOpenAppeal } from '@/components/verification/AppealCard';
import { AppealPhotos, useAppealPhotos } from '@/components/verification/AppealPhotos';
import { ReviewerRequests, reviewerRequests } from '@/components/verification/ReviewerRequests';
import { REVIEWER_ASKS } from '@/components/verification/WhatIsMissingNotice';
import Svg, { Path, Circle } from 'react-native-svg';
import { useNotification } from '@/providers/notification-provider';
import { fixedColours, palettes, statusColours, useThemeTokens } from '@/design-system';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { dateWords } from '@/lib/domain/date-words';
import type { WireAppeal } from '@/types/trust';

export default function AccessGatewayScreen() {
  const gutter = useScreenGutter();
  const tokens = useThemeTokens();
  const { user, signOut, setExploringLimited } = useAuthStore();
  // Why the account is suspended, and until when, from the server's access decision (7 Nov 2026).
  const access = useAuthStore((state) => state.access);
  const { showToast, showAlert } = useNotification();

  // ── Where this screen's verification comes from, after Wave D-4 ───────────
  //
  // `GET /trust/verifications`, every kind, because whoever waits here may wait
  // over any of them. A refusal holds nobody here: the account goes back to
  // limited access, and the Trust Centre says which check it was and why. Two
  // more states stood here until 23 Dec 2026, a refusal and an appeal in
  // progress, for account states that the server has never sent.
  const { latestOfType, verifications } = useMyVerifications();
  const requests = reviewerRequests(verifications);
  const isAsked = requests.length > 0;
  const { submit: submitAppeal, isPending: isSubmittingAppeal } = useSubmitAppeal();
  const diasporaVerification = latestOfType('Diaspora');

  const accountState = user?.accountState || 'LimitedAccess';

  // Appeal flow state
  const [showAppealForm, setShowAppealForm] = useState(false);
  const [appealExplanation, setAppealExplanation] = useState('');
  const photos = useAppealPhotos();

  // Whether the member has appealed is the server's to say (26 Dec 2026). This page knew only of an appeal it had just
  // sent, so once the app was closed it offered the empty form again, and whoever filled it in was refused.
  const filed = useMyAppeals({}, { enabled: accountState === 'Suspended' });
  // The one that was just sent, for as long as the list does not have it: the next read may be slow, or fail.
  const [sent, setSent] = useState<WireAppeal | null>(null);
  const isListed = filed.appeals.some(({ appealId }) => appealId === sent?.appealId);
  const latest = sent && !isListed ? sent : filed.appeals.find(({ type }) => type === 'Suspension');
  // Nothing is said of one that was withdrawn, or upheld: that one ended the suspension it was about, and this is another.
  const appeal = latest?.status === 'Approved' || latest?.status === 'Withdrawn' ? undefined : latest;
  const isWaiting = appeal !== undefined && isOpenAppeal(appeal);

  // Whoever is no longer held goes on from here. Only while this screen is the one in view: a suspended
  // member may be reading the answer to their appeal above it, and `replace` takes away whatever is on top.
  useFocusEffect(
    useCallback(() => {
      // 1. Check routing redirects for direct flow states
      if (accountState === 'RegistrationStarted' || accountState === 'PhoneVerified') {
        router.replace('/(auth)/register');
      } else if (accountState === 'LimitedAccess') {
        // Allow explore mode in tabs
        router.replace('/(tabs)/discover');
      } else if (grantsCommunityAccess(accountState)) {
        // The shared predicate, not a comparison written here: this screen
        // deciding a member is verified while `FeatureGate` disagrees is how the
        // gateway sends somebody to a tab that then refuses them.
        router.replace('/(tabs)');
      }
    }, [accountState]),
  );

  // The reviewer's decision lands on the server, not here. Asking each time this
  // screen comes into view is what moves an approved member on without signing
  // out and in again — the effect above then routes them to the tabs.
  useFocusEffect(
    useCallback(() => {
      void useAuthStore.getState().syncAccess();
    }, []),
  );

  const handleLogout = async () => {
    await signOut();
    router.replace('/(auth)');
  };

  /**
   * An appeal against the suspension itself (6 Nov 2026).
   *
   * It names the member's own account, as a points-hold appeal does. It was
   * filed as a **Verification** appeal, which needs a verification decision to
   * name, so a suspended member was told "Nothing to appeal yet".
   */
  const handleSuspensionAppealSubmit = async () => {
    if (appealExplanation.trim().length < APPEAL_REASON_MIN_LENGTH) {
      showToast({
        type: 'error',
        title: 'Tell us a little more',
        message: `Please explain your appeal in at least ${APPEAL_REASON_MIN_LENGTH} characters.`,
      });
      return;
    }
    if (!user?.userId) return;

    try {
      setSent(
        await submitAppeal({
          type: 'Suspension',
          targetId: user.userId,
          reason: appealExplanation.trim(),
          additionalDocuments: photos.references,
          correctionRequest: false,
        })
      );
      setShowAppealForm(false);
      setAppealExplanation('');
      photos.clear();
      showAlert({
        type: 'success',
        title: 'Appeal sent',
        message: 'A person on the Diaspora team will review it.',
      });
    } catch (cause) {
      if (isAppealAlreadyOpenError(cause)) {
        // From another phone, say. Once it is read, it takes the place of the form, so say that this one did not go.
        filed.refresh();
        showAlert({
          type: 'info',
          title: 'You already have an appeal open',
          message: 'A person on the Diaspora team will review that one. What you added now was not sent.',
        });
        return;
      }
      showToast({ type: 'error', title: 'Not sent', message: trustErrorMessage(cause) });
    }
  };

  // Timeline layout for verification steps
  const renderVerificationTimeline = (status: string) => {
    const steps = [
      { key: 'submit', label: 'File uploaded', completed: true },
      { key: 'queue', label: 'In queue', completed: true },
      { key: 'review', label: 'Compliance review', active: status === 'Pending' || status === 'UnderReview', completed: status === 'Approved' },
      { key: 'complete', label: 'Access granted', active: false, completed: status === 'Approved' },
    ];

    return (
      <Card variant="inset" padding="lg" className="mb-6">
        <Text className="text-xs font-bold text-content-muted uppercase tracking-wider mb-4">Review Progress Tracker</Text>
        <View className="space-y-4">
          {steps.map((step, idx) => {
            const isCompleted = step.completed;
            const isActive = step.active;

            return (
              <View 
                key={step.key} 
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  position: 'relative',
                  paddingBottom: idx === steps.length - 1 ? 0 : 40,
                }}
              >
                {idx < steps.length - 1 && (
                  <View 
                    style={{
                      position: 'absolute',
                      left: 11,
                      top: 24,
                      bottom: 0,
                      width: 2,
                      backgroundColor: isCompleted ? statusColours.success.solid : tokens.color.neutral[200],
                      zIndex: 1,
                    }}
                  />
                )}
                
                <View 
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: isCompleted ? statusColours.success.solid : isActive ? palettes.primary[500] : tokens.color.neutral[200],
                    backgroundColor: isCompleted ? statusColours.success.solid : tokens.color.surface.card,
                    zIndex: 10,
                  }}
                >
                  {isCompleted ? (
                    <Icon name="checkmark" size="xs" color={fixedColours.white} />
                  ) : isActive ? (
                    <ActivityIndicator size="small" color={palettes.primary[500]} style={{ transform: [{ scale: 0.6 }] }} />
                  ) : (
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: palettes.neutral[400] }} />
                  )}
                </View>

                <View style={{ marginLeft: 16, flex: 1, paddingTop: 2 }}>
                  <Text 
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: isCompleted ? tokens.color.text.primary : isActive ? tokens.color.text.brand : tokens.color.text.muted,
                    }}
                  >
                    {step.label}
                  </Text>
                  {isActive && (
                    <Text style={{ fontSize: 11, color: tokens.color.text.placeholder, marginTop: 4, lineHeight: 15 }}>
                      Our safety compliance agents are verifying details. This finishes in 24-48 business hours.
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface-card">
      {/* Access Header */}
      <Gutter className="py-4 flex-row items-center justify-between border-b border-faint bg-surface-card">
        <View className="flex-row items-center">
          <Avatar uri={user?.avatarUrl} name={user?.fullName || 'User'} size={38} />
          <View className="ml-3">
            <Text className="text-xs text-content-muted font-bold uppercase">Account Security</Text>
            <Text className="text-sm font-bold text-content-primary">{user?.fullName}</Text>
          </View>
        </View>
        <Card variant="inset" padding="none" className="px-3 py-1.5" onPress={handleLogout}>
          <Text className="text-xs font-bold text-error-default">Sign out</Text>
        </Card>
      </Gutter>

      {/* The suspension appeal puts a multiline field at the bottom of this
          screen, which the keyboard covered. */}
      <KeyboardAwareScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: 24 }}
        showsVerticalScrollIndicator={false}
      >
        
        {/* State A: Verification Under Review / Pending, also while the reviewer waits for the member */}
        {(accountState === 'DiasporaVerificationPending' || accountState === 'VerificationUnderReview') && (
          <View>
            <View className="items-center mb-6">
              <View className="w-16 h-16 bg-surface-muted rounded-full items-center justify-center mb-4 border border-subtle">
                <Icon name={isAsked ? 'document-attach-outline' : 'shield-checkmark-outline'} size="lg" tone="primary" />
              </View>
              <Text className="text-xl font-bold text-content-primary text-center tracking-tight">{isAsked ? REVIEWER_ASKS : 'Verification under review'}</Text>
              <Text className="text-xs text-content-muted text-center mt-2 px-4 leading-relaxed">
                {isAsked
                  ? 'A reviewer is waiting for you to send it. Community access opens once your verification is approved.'
                  : 'Your Diaspora verification files have been sent for manual compliance check. We restrict community access until verified.'}
              </Text>
            </View>

            {isAsked ? <ReviewerRequests requests={requests} /> : renderVerificationTimeline('UnderReview')}

            {/* Submitted Info Snapshot */}
            {!isAsked && diasporaVerification && (
              <Card padding="lg" className="mb-8">
                <Text className="text-xs font-bold text-content-muted uppercase tracking-wider mb-3">Submitted Application details</Text>
                <View className="space-y-2">
                  <View className="flex-row justify-between py-1.5 border-b border-faint">
                    <Text className="text-xs text-content-muted">Nationality</Text>
                    <Text className="text-xs font-semibold text-content-strong">{diasporaVerification.nationality ?? '—'}</Text>
                  </View>
                  <View className="flex-row justify-between py-1.5 border-b border-faint">
                    <Text className="text-xs text-content-muted">Current residence</Text>
                    <Text className="text-xs font-semibold text-content-strong">{diasporaVerification.residenceCountry ?? '—'}</Text>
                  </View>
                  <View className="flex-row justify-between py-1.5 border-b border-faint">
                    <Text className="text-xs text-content-muted">Status</Text>
                    <Text className="text-xs font-semibold text-content-strong">{diasporaVerification.status}</Text>
                  </View>
                  <View className="flex-row justify-between py-1.5">
                    <Text className="text-xs text-content-muted">Submitted</Text>
                    <Text className="text-xs font-semibold text-content-strong">
                      {dateWords(diasporaVerification.submittedAt)}
                      {/*
                        `documentCount`, not the document metadata. The server's
                        list projection does not carry per-document details —
                        that is the detail route — and the fields this card used
                        to show came from the local copy of the form.
                      */}
                      {` · ${diasporaVerification.documentCount} document${diasporaVerification.documentCount === 1 ? '' : 's'}`}
                    </Text>
                  </View>
                </View>
              </Card>
            )}

            <Button
              label="Explore Diaspora (limited access)"
              variant="ghost"
              onPress={() => {
                setExploringLimited(true);
                router.replace('/explore');
              }}
              className="mb-8"
            />
          </View>
        )}

        {/* State B: Suspended */}
        {accountState === 'Suspended' && (
          <View>
            <View className="items-center mb-6">
              <View className="w-16 h-16 bg-surface-muted rounded-full items-center justify-center mb-4 border border-subtle">
                <Icon name="alert-circle" size="lg" tone="error" />
              </View>
              <Text className="text-xl font-bold text-content-primary text-center tracking-tight">Account suspended</Text>
              <Text className="text-xs text-content-muted text-center mt-2 px-4 leading-relaxed">
                Your Diaspora account is suspended.
              </Text>
            </View>

            {/* Only what is true. On 6 Nov this box listed two fixed "Policy
                Violations" to every suspended member; then it said the reason was
                not shown yet. Since 7 Nov the server sends the reason, what the
                staff member wrote, and the end date (a dated suspension now ends
                on its own), and this box shows exactly those. */}
            <Card variant="inset" padding="lg" className="mb-8">
              <Text className="text-xs font-bold text-content-tertiary uppercase tracking-wider mb-2">Why</Text>
              {access?.reasonLabel ? (
                <Text className="text-xs text-content-primary leading-relaxed">
                  Diaspora staff found your account was involved in {access.reasonLabel}.
                </Text>
              ) : null}
              {access?.note ? (
                <Text className="text-xs text-content-secondary leading-relaxed mt-2">
                  Their note: {access.note}
                </Text>
              ) : null}
              {!access?.reasonLabel && !access?.note ? (
                <Text className="text-xs text-content-secondary leading-relaxed">
                  The reason could not be loaded just now.
                </Text>
              ) : null}
              <Text className="text-xs text-content-secondary leading-relaxed mt-2">
                {access?.restrictedUntil
                  ? `It ends on ${dateWords(access.restrictedUntil)}.`
                  : 'It has no end date.'}
                {isWaiting
                  ? null
                  : ' If you think it is a mistake, appeal below and a person on the Diaspora team will review it.'}
              </Text>
            </Card>

            <View className="space-y-3 mb-8">
              {/* Nothing says when this suspension began, so one that was turned down may be about an earlier one. */}
              {appeal && !isWaiting ? (
                <Text className="text-xs text-content-muted font-bold uppercase mb-2">Your earlier appeal</Text>
              ) : null}
              {appeal ? <AppealCard appeal={appeal} /> : null}

              {/* Before the list is asked about: the app reads it again on return from the phone's gallery, and what
                  is half written stays. */}
              {isWaiting ? null : showAppealForm ? (
                <Card padding="lg" className="mt-4">
                  <Text className="text-sm font-bold text-content-strong mb-3">Appeal this suspension</Text>

                  <Text className="text-xs text-content-muted font-bold uppercase mb-2">Why it is a mistake</Text>
                  <Input
                    value={appealExplanation}
                    onChangeText={setAppealExplanation}
                    placeholder="Tell us why you think this suspension is a mistake"
                    accessibilityLabel="Why it is a mistake"
                    multiline
                    rows={2}
                    className="mb-4"
                  />

                  {photos.canAddWhileSuspended ? <AppealPhotos appeal={photos} areDocumentsGone={false} /> : null}

                  {/* Half the row each, or a line each where a label needs more than its half. */}
                  <View className="flex-row flex-wrap gap-2">
                    <Button
                      label="Cancel"
                      variant="neutral"
                      onPress={() => setShowAppealForm(false)}
                      className="grow min-w-[47%]"
                      fullWidth={false}
                    />
                    <Button
                      label="Send appeal"
                      disabled={photos.isUploading}
                      isLoading={isSubmittingAppeal}
                      loadingLabel="Sending…"
                      onPress={() => void handleSuspensionAppealSubmit()}
                      className="grow min-w-[47%]"
                      fullWidth={false}
                    />
                  </View>
                </Card>
              ) : filed.isLoading ? (
                <ListLoading label="Loading your appeals" />
              ) : (
                <>
                  {/* An appeal is the only way back in, so not knowing takes nothing away. */}
                  {filed.error !== null && filed.appeals.length === 0 ? (
                    <Notice
                      tone="warning"
                      title="We could not check whether you have appealed already"
                      actions={[{ label: 'Try again', onPress: filed.refresh }]}
                      className="mb-4"
                    >
                      {`${filed.error} If you have, there is no need to send another.`}
                    </Notice>
                  ) : null}
                  <Button label="Appeal this suspension" variant="primary" onPress={() => setShowAppealForm(true)} />
                </>
              )}
            </View>
          </View>
        )}

        {/* The "Review Simulation Controls" panel that stood here showed every
            member on this screen buttons to flip their own displayed state to
            approved, rejected or suspended (removed 6 Nov 2026). */}
        <View className="mb-12" />

      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}
