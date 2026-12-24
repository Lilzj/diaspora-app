// ── Where this screen's data comes from, after Wave D-4 ──────────────────────
//
// `GET /trust/appeals` and `POST /trust/appeals`.
//
// The POST was already being made — and its response thrown away. The screen
// called `apiClient.post('/trust/appeals', …)`, assigned the response to a
// `newAppeal` variable it never read, then called `trustStore.submitAppeal(…)`
// to **fabricate a second appeal locally** and rendered that. So the list showed
// an appeal with a client-invented id, a client-invented `createdAt`, and the
// placeholder explanation *"Our governance team is reviewing your appeal
// request"* attributed to a moderator who had not seen it.
//
// Three validation rules the form did not enforce and the server does:
//
//   * `reason` must be **at least 20 characters**. The old check was
//     `!reason.trim()`.
//   * `targetId` is **required**. The field was labelled "Optional" and the
//     screen substituted `tgt-${Date.now()}` when it was blank — an identifier
//     pointing at nothing, which a reviewer cannot act on.
//   * One open appeal per target. A second is a 409.

import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from '@/components/layout/KeyboardAwareScrollView';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { FilterChips } from '@/components/Chip';
import { ListState } from '@/components/ListState';
import { AppealCard } from '@/components/verification/AppealCard';
import { AppealPhotos, useAppealPhotos } from '@/components/verification/AppealPhotos';
import { CheckToAppeal } from '@/components/verification/CheckToAppeal';
import { appealableChecks } from '@/components/verification/RefusedCheck';
import { useMyAppeals, useMyVerifications, useSubmitAppeal } from '@/hooks/trust';
import {
  APPEAL_REASON_MIN_LENGTH,
  areDocumentsGone,
  isAppealWindowClosedError,
  trustErrorMessage,
} from '@/lib/api/trust-api';
import { grantsCommunityAccess } from '@/lib/domain/access-state';
import { appealPrefill } from '@/lib/domain/reward-hold';
import { useAuthStore } from '@/store/auth';
import { usePrimaryWallet } from '@/hooks/financial';
import type { AppealType } from '@/types/trust';
import { useNotification } from '@/providers/notification-provider';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';

export default function AppealsScreen() {
  const gutter = useScreenGutter();
  const { showAlert } = useNotification();
  const { appeals, isLoading: isListLoading, isEmpty, error: listError, refresh } = useMyAppeals();
  const { submit, isPending } = useSubmitAppeal();
  // The points screens open this one to review a hold, with the type and the
  // target filled in (RWD-14, CS-4a); the form starts open on it.
  const params = useLocalSearchParams<{ type?: string; targetId?: string }>();
  const [prefill] = useState(() => appealPrefill(params));
  const memberId = useAuthStore((state) => state.user?.userId);
  const [showSubmitForm, setShowSubmitForm] = useState(prefill !== null);

  // An appeal that is upheld can open the app up. The server tells an open app so, and somebody whom that did not
  // reach, because they come from a push or from their inbox, is told here: so this page asks for their access too.
  const isUpheld = appeals.some((appeal) => appeal.status === 'Approved');
  const isShut = useAuthStore(
    ({ isAuthenticated, user }) => isAuthenticated && !(user && grantsCommunityAccess(user.accountState))
  );
  useEffect(() => {
    if (isUpheld && isShut) void useAuthStore.getState().syncAccess();
  }, [isUpheld, isShut]);

  // Form State
  const [appealType, setAppealType] = useState<AppealType>(prefill?.type ?? 'Verification');
  const [targetId, setTargetId] = useState(prefill && prefill.type !== 'Verification' ? prefill.targetId : '');
  const [reason, setReason] = useState('');
  const photos = useAppealPhotos();
  const [failure, setFailure] = useState<string | null>(null);

  // A check has no reference to type either (23 Dec 2026). The Trust Centre opens this form about one; opened another
  // way, as the notice about a refusal suggests, it offers the ones that can be appealed, or takes the only one.
  const isCheckReview = appealType === 'Verification';
  const checks = useMyVerifications({}, { enabled: showSubmitForm && isCheckReview });
  const choices = appealableChecks(checks.verifications);
  const [pickedCheck, setPickedCheck] = useState(prefill?.type === 'Verification' ? prefill.targetId : '');
  const checkId = pickedCheck || (choices.length === 1 ? choices[0].verificationId : '');
  const check = isCheckReview ? choices.find((choice) => choice.verificationId === checkId) : undefined;

  // A points hold is the member's own: it is appealed under their id, so there
  // is no reference to type.
  const isHoldReview = appealType === 'RewardHold';
  // A frozen wallet is the member's own too (7 Nov 2026). The freeze notice
  // says "appeal from Profile, Appeals", and a member never sees their wallet's
  // id, so the form names the wallet itself unless the wallet screen already did.
  const { wallet } = usePrimaryWallet();
  const isWalletReview = appealType === 'Money';
  const namedWallet = prefill?.type === 'Money' && prefill.targetId ? prefill.targetId : null;
  const effectiveTarget = isHoldReview
    ? (memberId ?? '')
    : isWalletReview
      ? (namedWallet ?? wallet?.walletId ?? '')
      : isCheckReview
        ? checkId
        : targetId;

  /**
   * What the form will not be sent without, by the name above the field.
   *
   * <p>
   * Both rules were already here and both fired as an alert after the tap:
   * "Reference needed", then "Tell us a little more". A restricted member's
   * appeal is the only route back into the product, and the form let them
   * write nothing, press Submit and be refused — twice, one rule at a time,
   * since the handler returns at the first.
   * </p>
   * <p>
   * The reason's minimum length is not here. It is a length rather than a
   * presence, and the counter under the field already counts it down in the
   * member's own words — "12 more characters needed" — which is a better
   * message than a name on a list.
   * </p>
   */
  const required = [
    { label: isCheckReview ? 'Which verification' : 'Reference ID', ok: effectiveTarget.trim().length > 0 },
    { label: 'Justification / reason', ok: reason.trim().length > 0 },
  ];

  const stillNeeded = required.filter((field) => !field.ok).map((field) => field.label);

  const canSubmit =
    stillNeeded.length === 0 && reason.trim().length >= APPEAL_REASON_MIN_LENGTH;

  const handleSubmitAppeal = async () => {
    const trimmedTarget = effectiveTarget.trim();
    const trimmedReason = reason.trim();

    if (!canSubmit) return;

    setFailure(null);
    try {
      await submit({
        type: appealType,
        targetId: trimmedTarget,
        reason: trimmedReason,
        additionalDocuments: photos.references,
      });

      setShowSubmitForm(false);
      setReason('');
      setTargetId('');
      setPickedCheck('');
      photos.clear();
      showAlert({
        type: 'success',
        title: 'Appeal received',
        message: 'We will tell you when it is answered. Until then, this page says where it stands.',
      });
    } catch (cause) {
      // From the refusal itself. The hook's own `error` is still the one from before this attempt, so the first
      // refusal read "please try again" whatever the server had said. Nothing is written locally, so a failed
      // appeal leaves no trace of one.
      const isTooLate = isCheckReview && isAppealWindowClosedError(cause);
      const message = `${trustErrorMessage(cause)}${isTooLate ? ' You can still send your documents again, from the Trust Centre.' : ''}`;
      setFailure(message);
      showAlert({ type: 'error', title: 'Appeal not filed', message });
    }
  };

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader title="Policy appeals" />

      {/* The appeal body is a multiline field near the bottom of the form; with
          a plain ScrollView the keyboard covered both it and the submit. */}
      <KeyboardAwareScrollView
        className="flex-1"
        contentContainerStyle={{ paddingVertical: 24, paddingHorizontal: gutter }}
        showsVerticalScrollIndicator={false}
      >
        
        <View className="mb-6 flex-row justify-between items-center">
          <Text className="text-sm font-bold text-content-muted">Governance appeals</Text>
          <Button
            label={showSubmitForm ? 'Hide form' : 'File new appeal'}
            size="sm"
            fullWidth={false}
            onPress={() => setShowSubmitForm(!showSubmitForm)}
          />
        </View>

        {/* Appeal Form */}
        {showSubmitForm && (
          <Card padding="lg" className="mb-6">
            <Text className="text-base font-bold text-content-primary mb-4">File governance appeal</Text>

            <Text className="text-xs text-content-muted font-bold uppercase tracking-widest mb-2">Appeal Type</Text>
            <FilterChips
              options={[
                { value: 'Verification' as const, label: 'Verification' },
                { value: 'Content' as const, label: 'Content removal' },
                { value: 'Suspension' as const, label: 'Suspension' },
                { value: 'Publishing' as const, label: 'Publishing restriction' },
                { value: 'RewardHold' as const, label: 'Points hold' },
                { value: 'Money' as const, label: 'Wallet frozen' },
              ]}
              value={appealType}
              onChange={setAppealType}
              size="sm"
              scroll={false}
              accessibilityLabel="Appeal type"
              className="mb-4"
            />

            {isHoldReview ? (
              <Text className="text-xs text-content-muted font-semibold mb-4">
                We will review the hold on your own points.
              </Text>
            ) : isWalletReview ? (
              <Text className="text-xs text-content-muted font-semibold mb-4">
                {effectiveTarget
                  ? 'We will review the freeze on your wallet.'
                  : 'You have no wallet to appeal about yet.'}
              </Text>
            ) : isCheckReview ? (
              <CheckToAppeal
                checks={choices}
                chosenId={checkId}
                onChoose={setPickedCheck}
                isLoading={checks.isLoading}
                error={checks.error}
                onRetry={checks.refresh}
              />
            ) : (
              <>
                <Text className="text-xs text-content-muted font-bold uppercase tracking-widest mb-2">Reference ID</Text>
                {/* Both fields carried only a placeholder. The visible label above
                    each is a sibling Text, which a screen reader does not associate
                    with the field — so this form announced two unnamed inputs. It
                    matters more here than most: a restricted member's appeal is the
                    only route back into the product. */}
                <Input
                  testID="appeal-reference"
                  value={targetId}
                  onChangeText={setTargetId}
                  placeholder="The id of the decision you are appealing"
                  accessibilityLabel="Reference ID, required"
                  className="mb-4"
                />
              </>
            )}

            <Text className="text-xs text-content-muted font-bold uppercase tracking-widest mb-2">Justification / Reason</Text>
            <Input
              testID="appeal-reason"
              value={reason}
              onChangeText={setReason}
              multiline
              rows={2}
              placeholder="Explain why this decision should be looked at again"
              accessibilityLabel="Justification or reason, required"
              className="mb-2"
            />

            {/* The server's floor, stated before the member hits it. */}
            <Text className="text-[11px] text-content-muted font-semibold mb-6">
              {reason.trim().length < APPEAL_REASON_MIN_LENGTH
                ? `${APPEAL_REASON_MIN_LENGTH - reason.trim().length} more ${countNoun(APPEAL_REASON_MIN_LENGTH - reason.trim().length, 'character')} needed`
                : `${reason.trim().length} ${countNoun(reason.trim().length, 'character')}`}
            </Text>

            <AppealPhotos appeal={photos} areDocumentsGone={check !== undefined && areDocumentsGone(check)} />

            {failure !== null && (
              <Text className="text-xs text-error-default font-semibold mb-3">{failure}</Text>
            )}

            {stillNeeded.length > 0 ? (
              <Text className="text-xs font-semibold text-content-muted mb-3">
                Still needed: {stillNeeded.join(', ')}
              </Text>
            ) : null}

            <Button
              label={isPending ? 'Filing appeal...' : 'Submit appeal'}
              disabled={isPending || photos.isUploading || !canSubmit}
              onPress={() => void handleSubmitAppeal()}
              className="w-full"
            />
          </Card>
        )}

        {/* Appeals List */}
        <View className="space-y-4">
          <ListState
            loading={isListLoading}
            loadingLabel="Loading your appeals"
            error={
              listError !== null && appeals.length === 0
                ? { title: 'We could not load your appeals', message: `${listError} Tap to try again.` }
                : null
            }
            onRetry={refresh}
            isEmpty={isEmpty}
            empty={{
              icon: 'folder-open-outline',
              title: 'No active appeals',
              message: 'You currently have no restriction appeals filed.',
            }}
          >
            {appeals.map((item) => (
              <AppealCard key={item.appealId} appeal={item} />
            ))}
          </ListState>
        </View>

        <View className="h-10" />
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}
