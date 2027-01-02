// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — the code before money moves (2 Jan 2027)
//
// The server has wanted a code from the phone since 10 Nov 2026, before money is
// taken out and before a payout account is added. Nothing in the app asked for
// it, so each of them ended in a refusal that talked about verification.
//
// The sheet texts a code as it opens, takes it, and says when it is confirmed.
// What the code was for is then done again by `useStepUp`, which opens this.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { IntegrationErrorNotice } from '@/components/integrations';
import { Sheet } from '@/components/overlays/AppModal';
import type { StepUpRequest } from '@/hooks/financial';
import { confirmStepUp, requestStepUpCode, type StepUpError } from '@/lib/api/step-up-api';

const CODE_LENGTH = 6;

/** Why we ask, by the server's word for what is being done. */
const REASON: Record<string, string> = {
  withdrawal: 'so that nobody but you can take money out',
  'payout-destination': 'so that nobody but you can change where your money goes',
};

export interface StepUpSheetProps {
  /** Null while no code is asked for. */
  request: StepUpRequest | null;
  /** Whether the code was confirmed, or the member closed the sheet. */
  onDone: (confirmed: boolean) => void;
}

export function StepUpSheet({ request, onDone }: StepUpSheetProps) {
  return (
    <Sheet
      visible={request !== null}
      onClose={() => onDone(false)}
      title="Confirm with a code"
      // Whoever goes to read the text and comes back should not close it by touching beside it.
      dismissOnBackdropPress={false}
      testID="step-up-sheet"
    >
      {request ? <StepUpForm key={request.turn} scope={request.scope} onConfirmed={() => onDone(true)} /> : null}
    </Sheet>
  );
}

function StepUpForm({ scope, onConfirmed }: { scope: string; onConfirmed: () => void }) {
  const { tokens } = useTheme();
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState<'sending' | 'checking' | null>('sending');
  const [error, setError] = useState<StepUpError | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const hasAsked = useRef(false);

  const send = useCallback(async () => {
    setBusy('sending');
    setError(null);

    try {
      const sent = await requestStepUpCode(scope);
      setSentTo(sent.phoneNumber);
      setSecondsLeft(sent.resendAvailableInSeconds);
      // Only the newest code works, so the one typed so far is no good any more.
      setCode('');
    } catch (cause) {
      setError(cause as StepUpError);
    } finally {
      setBusy(null);
    }
  }, [scope]);

  useEffect(() => {
    if (hasAsked.current) return;
    hasAsked.current = true;
    void send();
  }, [send]);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setInterval(() => setSecondsLeft((previous) => previous - 1), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const confirm = async () => {
    setBusy('checking');
    setError(null);

    try {
      await confirmStepUp(scope, code);
      onConfirmed();
    } catch (cause) {
      const failure = cause as StepUpError;
      // Handed in before, perhaps by the very request whose answer was lost. What it was for says
      // whether it still counts, and asks for another code when it does not.
      if (failure.refusal === 'codeUsed') {
        onConfirmed();
        return;
      }
      setError(failure);
      setBusy(null);
    }
  };

  const isComplete = code.length === CODE_LENGTH;
  const reason = REASON[scope] ?? 'to make sure that it is you';

  return (
    <View>
      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-sm font-semibold leading-relaxed"
        accessibilityLiveRegion="polite"
      >
        {sentTo
          ? `We texted a ${CODE_LENGTH}-digit code to ${sentTo}, ${reason}.`
          : `We text a ${CODE_LENGTH}-digit code to the phone number on your account, ${reason}.`}
      </Text>

      <Text style={{ color: tokens.color.text.secondary }} className="text-sm font-semibold mb-2 mt-5">
        Code from the text
      </Text>
      <Input
        leadingIcon="keypad-outline"
        testID="step-up-code"
        placeholder="123456"
        value={code}
        onChangeText={(next) => setCode(next.replace(/[^0-9]/g, '').slice(0, CODE_LENGTH))}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        accessibilityLabel="Code from the text"
      />

      {error ? (
        <View className="mt-4">
          <IntegrationErrorNotice
            message={error.message}
            hint={error.hint}
            retryAfterSeconds={error.retryAfterSeconds}
          />
        </View>
      ) : null}

      <Button
        label="Confirm"
        size="lg"
        className="mt-5"
        isLoading={busy === 'checking'}
        loadingLabel="Checking…"
        disabled={!isComplete || busy !== null}
        onPress={() => void confirm()}
      />
      {/* It keeps its room when it has nothing more to say: the sheet stands on the bottom of the screen, and
          "Confirm" moved down just as somebody reached for it. */}
      <Text
        style={{ color: tokens.color.text.secondary, opacity: isComplete ? 0 : 1 }}
        className="text-xs font-semibold text-center mt-2"
        accessibilityElementsHidden={isComplete}
        importantForAccessibility={isComplete ? 'no-hide-descendants' : 'auto'}
      >
        Enter all {CODE_LENGTH} digits to go on.
      </Text>
      <Button
        label={secondsLeft > 0 ? `New code in ${secondsLeft} s` : 'Send a new code'}
        variant="outline"
        className="mt-3"
        isLoading={busy === 'sending'}
        loadingLabel="Sending a code…"
        disabled={secondsLeft > 0 || busy !== null}
        onPress={() => void send()}
      />

      {/* Below the buttons: above them it pushed "Confirm" behind the keyboard of a small phone. */}
      <Text style={{ color: tokens.color.text.placeholder }} className="text-xs font-semibold mt-4 leading-relaxed">
        Never give this code to anyone. Diaspora will not ask you for it in a call or a message.
      </Text>
    </View>
  );
}
