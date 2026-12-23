import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Notice, NoticeText } from '@/components/Notice';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useAuthStore } from '@/store/auth';
import {
  DELETION_CONFIRMATION,
  deleteMyAccount,
  isAccountDeletionError,
  previewAccountDeletion,
  type AccountDeletionBlocker,
  type AccountDeletionPreview,
  type AccountDeletionSchedule,
} from '@/lib/api/privacy-api';
import { Card } from '@/components/Card';
import { DataGroups } from '@/components/privacy/DataGroups';
import { summariseErasure } from '@/lib/privacy/data-summary';
import { moduleLabel } from '@/lib/privacy/module-labels';
import { useScreenGutter } from '@/components/layout/gutter';
import { dateWords } from '@/lib/domain/date-words';
import { countNoun } from '@/lib/domain/value-words';

/** What the second field still needs, as "Still needed:" names it. */
const CONFIRMATION_NEEDED = `the word ${DELETION_CONFIRMATION}`;
const PREVIEW_NOT_READ = 'We could not work out what deleting your account would do. Nothing was changed.';

/**
 * Delete account.
 *
 * ── The shape of this screen is the point ────────────────────────────────────
 *
 * Three states, and the member passes through them in order: what *would*
 * happen, then the two credentials that prove they mean it, then the date it
 * will happen on.
 *
 * The preview is not a courtesy. "Delete my account" means something specific here
 * and not what most people assume: the account row survives — anonymised, because
 * two hundred and sixteen foreign keys point at it — while sessions, devices and
 * codes are removed outright and the security trail is deliberately kept. A member
 * is entitled to know that before choosing it, not after.
 *
 * So what is kept comes first, each with the server's reason, and what is deleted
 * comes last: that part is what they expect. Sets they have nothing in are not
 * listed. Until 22 Dec 2026 each was a card of its own, and a reason was shown only
 * for what is kept whole.
 *
 * ── Asking is not erasing (backend #136, 21 Dec 2026) ────────────────────────
 *
 * The account is hidden and signed out everywhere the moment the request is
 * accepted, and erased when the wait ends — thirty days, the server says how
 * many. Signing in before then keeps it. So nothing here says the account is
 * gone: before the request it says when it would be erased, and afterwards when
 * it will be. This screen said "This cannot be undone" and then "Your account is
 * gone" until the wait existed, and with the wait both became untrue.
 *
 * Reward points and promotional credit are given up, which the server does not
 * list (the owner's decision), so the screen says it.
 *
 * ── Some accounts cannot ask yet ─────────────────────────────────────────────
 *
 * Money the member could still take out, or a group other members belong to,
 * has to be settled first. The preview lists each one in the server's words, and
 * the button stays off with the reason said beside it, not merely greyed. A
 * request made anyway is refused with the same list, drawn the same way.
 *
 * ── Why it asks for the password as well as a word ───────────────────────────
 *
 * The server requires both and would refuse without them. The password is the real
 * control: a bearer token left on an unlocked phone can reach this endpoint, and
 * only a password says the person pressing the button owns the account. Typing
 * DELETE is the cheaper guard against a mis-tap.
 *
 * ── Why the date is shown before signing out ─────────────────────────────────
 *
 * Every session ended when the request was accepted, this one included, so the
 * date on this screen is the last thing this device can show the member before
 * signing in would cancel it. Done clears the device; it is never part of the
 * request.
 */
export default function DeleteAccountScreen() {
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();
  const signOut = useAuthStore((state) => state.signOut);

  const [preview, setPreview] = useState<AccountDeletionPreview | null>(null);
  const [blockers, setBlockers] = useState<AccountDeletionBlocker[]>([]);
  const [schedule, setSchedule] = useState<AccountDeletionSchedule | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => summariseErasure(preview?.results ?? []), [preview]);

  /** Reads the preview, and with it what must be settled first. False when it could not be read. */
  const readPreview = useCallback(async () => {
    try {
      const next = await previewAccountDeletion();
      setPreview(next);
      setBlockers(next.blockers ?? []);
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    void (async () => {
      if (!(await readPreview())) setError(PREVIEW_NOT_READ);
    })();
  }, [readPreview]);

  // Without the preview there is no form, so this is the only way on.
  const onTryAgain = useCallback(async () => {
    setError(null);
    if (!(await readPreview())) setError(PREVIEW_NOT_READ);
  }, [readPreview]);

  // A blocker settled elsewhere, or a check that could not be made just now ("Try again in a
  // few minutes"), is read again here rather than by leaving the screen and coming back.
  const onCheckAgain = useCallback(async () => {
    setChecking(true);
    setError(null);
    if (!(await readPreview())) setError('We could not check again just now. Nothing was changed.');
    setChecking(false);
  }, [readPreview]);

  const confirmed = confirmation.trim().toUpperCase() === DELETION_CONFIRMATION;
  const blocked = blockers.length > 0 || preview?.canRequest === false;

  const stillNeeded: string[] = [];
  if (password.length === 0) stillNeeded.push('your password');
  if (!confirmed) stillNeeded.push(CONFIRMATION_NEEDED);

  const canSubmit = !blocked && stillNeeded.length === 0 && !busy;

  const onDelete = useCallback(async () => {
    // The button is off whenever this is false. Checked here too: the server reads
    // the password before what must be settled, so even a blocked request spends
    // one of the member's five password attempts.
    if (!canSubmit) return;

    setBusy(true);
    setError(null);

    try {
      setSchedule(await deleteMyAccount(password, confirmation.trim().toUpperCase()));
    } catch (caught: unknown) {
      // Refused for something to settle: listed where the preview lists it, and the
      // button goes off with the reason beside it.
      if (isAccountDeletionError(caught) && caught.refusal === 'blocked' && caught.blockers.length > 0) {
        setBlockers(caught.blockers);
        return;
      }

      setError(refusalWords(caught));
    } finally {
      setBusy(false);
    }
  }, [canSubmit, password, confirmation]);

  const onFinish = useCallback(async () => {
    // The session is already dead server-side — every session ended when the request
    // was accepted — so this is about clearing the device, not about telling the server.
    await signOut();
    router.replace('/');
  }, [signOut]);

  // ── After ──────────────────────────────────────────────────────────────────
  if (schedule) {
    const deletesOn = dateWords(schedule.scheduledFor);

    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
        <ScreenHeader title="Deletion requested" />
        <ScrollEndScrollView
          className="flex-1 pt-4"
          contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}
        >
          <Card className="mb-4">
            {deletesOn ? (
              <>
                <Text className="text-content-primary font-semibold mb-1">
                  Your account will be deleted on {deletesOn}.
                </Text>
                <Text className="text-content-muted text-sm leading-5">
                  Sign in before then if you change your mind.
                </Text>
              </>
            ) : (
              // A date this phone could not read: the server's own sentence says the same.
              <Text className="text-content-primary font-semibold">{schedule.message}</Text>
            )}
          </Card>

          <Text className="text-content-muted text-sm leading-5 px-1">
            Until then your account is hidden from other members, and your other devices are signed
            out of it. Done signs you out here too.
          </Text>

          <Button label="Done" size="lg" className="mt-6" onPress={onFinish} />
        </ScrollEndScrollView>
      </SafeAreaView>
    );
  }

  // ── Before ─────────────────────────────────────────────────────────────────
  const waitDays = preview?.waitDays ?? 0;
  const deletesOn = preview ? dateWords(preview.wouldBeDeletedOn) : '';
  // A date this phone could not read still has a wait to say.
  const deletedWhen = deletesOn ? `on ${deletesOn}` : `after ${waitDays} ${countNoun(waitDays, 'day')}`;
  const unreached = preview?.modulesWithoutErasureProvider ?? [];
  const unchecked = preview?.failures ?? [];

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
      <ScreenHeader title="Delete account" />
      <ScrollEndScrollView
        className="flex-1 pt-4"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}
      >
        {!preview && !error && (
          <View className="items-center py-8">
            <ActivityIndicator />
            <Text className="text-content-muted mt-3">Working out what this would do…</Text>
            <Text className="text-content-muted text-sm mt-1">This can take a minute or two.</Text>
          </View>
        )}

        {preview && (
          <>
            {blocked && (
              <Notice
                tone="warning"
                title="Settle these first"
                className="mb-4"
                actions={[
                  { label: 'Check again', onPress: () => void onCheckAgain(), isLoading: checking },
                ]}
              >
                <NoticeText>Your account cannot be deleted until each of these is settled.</NoticeText>
                {blockers.map((blocker, index) => (
                  <View key={`${blocker.module}-${blocker.kind}-${blocker.subjectId ?? index}`} className="mt-3">
                    <NoticeText>{blocker.description}</NoticeText>
                    {blocker.module ? (
                      <Text className="text-content-muted text-xs mt-0.5">{moduleLabel(blocker.module)}</Text>
                    ) : null}
                  </View>
                ))}
              </Notice>
            )}

            <Card className="mb-4">
              <Text className="text-content-primary font-semibold mb-1">
                You have {waitDays} {countNoun(waitDays, 'day')} to change your mind
              </Text>
              <Text className="text-content-muted text-sm leading-5">
                Your account is hidden straight away, and every device is signed out of it. It is
                deleted for good {deletedWhen}. Sign in before then and your account is kept.
              </Text>
              <Text className="text-content-muted text-sm leading-5 mt-2">
                Any reward points and promotional credit you have are given up.
              </Text>
            </Card>

            <DataGroups
              title="What is kept"
              note="This stays after your account is deleted, for the reason under each one."
              groups={summary.kept}
            />
            <DataGroups
              title="Kept without your name"
              note="This stays because other people or records depend on it. It no longer shows your name."
              groups={summary.unnamed}
            />
            <DataGroups title="What is deleted" groups={summary.deleted} />

            {unchecked.length > 0 && (
              <Card className="mb-4">
                <Text className="text-content-primary font-medium mb-1">
                  What we could not check
                </Text>
                <Text className="text-content-muted text-sm mb-3 leading-5">
                  What you have in {unchecked.map(moduleLabel).join(', ')} is not listed here, because
                  we could not read it just now.
                </Text>
                <Button
                  label="Check again"
                  variant="outline"
                  onPress={() => void onCheckAgain()}
                  isLoading={checking}
                />
              </Card>
            )}

            {unreached.length > 0 && (
              <Card className="mb-4">
                <Text className="text-content-primary font-medium mb-1">
                  What this does not reach yet
                </Text>
                <Text className="text-content-muted text-sm leading-5">
                  {unreached.length} {countNoun(unreached.length, 'part')} of Diaspora cannot erase
                  their data automatically yet. Your account will be closed and anonymised, so
                  nothing there will name you — but ask support if you need it removed outright.
                </Text>
                <Text className="text-content-muted text-xs mt-2 leading-5">
                  {unreached.map(moduleLabel).join(' · ')}
                </Text>
              </Card>
            )}

            <Text className="text-content-muted text-xs uppercase tracking-wider px-1 mt-4 mb-2">
              Confirm it is you
            </Text>

            <Input
              value={password}
              onChangeText={setPassword}
              placeholder="Your password"
              secureTextEntry
              autoCapitalize="none"
              accessibilityLabel="Your password"
              className="mb-2"
            />

            <Input
              value={confirmation}
              onChangeText={setConfirmation}
              placeholder={`Type ${DELETION_CONFIRMATION}`}
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel={`Type ${DELETION_CONFIRMATION} to confirm`}
            />

            {error && (
              <Text accessibilityRole="alert" className="text-error-default text-sm mt-3">
                {error}
              </Text>
            )}

            {/* Why the button is off, said beside it (the form names what it still
                needs). Something to settle comes first: typing does not change it. */}
            {blocked ? (
              <Text className="text-xs font-semibold text-content-muted mt-4">
                You can delete your account once the things listed above are settled.
              </Text>
            ) : stillNeeded.length > 0 ? (
              <Text className="text-xs font-semibold text-content-muted mt-4">
                Still needed: {stillNeeded.join(' and ')}.
              </Text>
            ) : null}

            <Button
              label="Delete my account"
              variant="danger"
              size="lg"
              className="mt-6"
              onPress={onDelete}
              disabled={!canSubmit}
              isLoading={busy}
            />
          </>
        )}

        {error && !preview && (
          <Card>
            <Text accessibilityRole="alert" className="text-content-primary mb-3 leading-5">
              {error}
            </Text>
            <Button label="Try again" onPress={() => void onTryAgain()} />
          </Card>
        )}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

/** What a refused or unanswered request tells the member. A blocked one is listed instead. */
function refusalWords(caught: unknown): string {
  if (isAccountDeletionError(caught)) {
    switch (caught.refusal) {
      case 'wrongPassword':
        return 'That password is not right. Your account has not been changed.';
      case 'rateLimited':
        return caught.retryAfterSeconds != null && caught.retryAfterSeconds > 0
          ? `Too many attempts. Try again in ${waitWords(caught.retryAfterSeconds)}. Your account has not been changed.`
          : 'Too many attempts. Wait a few minutes, then try again. Your account has not been changed.';
      case 'unanswered':
        // Not "has not been changed": the request may have arrived, and then it was accepted.
        return 'We could not tell whether your request reached Diaspora. Check your connection and try again.';
      case 'blocked':
        // Refused for something to settle, with no list to draw: the server's sentence says so.
        return caught.message;
      default:
        break;
    }
  }

  return 'We could not complete the deletion. Your account has not been changed.';
}

/** "1 minute", "12 minutes", "2 hours". Rounded up, so under a minute left still reads 1. */
function waitWords(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 60) return `${minutes} ${countNoun(minutes, 'minute')}`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} ${countNoun(hours, 'hour')}`;
}
