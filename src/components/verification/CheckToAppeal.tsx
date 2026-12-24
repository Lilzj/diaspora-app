import React from 'react';
import { Text } from 'react-native';
import { FilterChips } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { dateWords } from '@/lib/domain/date-words';
import type { WireVerification } from '@/types/trust';
import { checkName, RefusedCheck } from './RefusedCheck';

/**
 * Which check an appeal is about, 23 Dec 2026: the decision as the Trust Centre shows it, and a choice where there are
 * several. The form asked for the check's reference, which no screen has ever shown.
 */
export function CheckToAppeal({
  checks,
  chosenId,
  onChoose,
  isLoading,
  error,
  onRetry,
}: {
  /** Those that the member can appeal about. */
  checks: readonly WireVerification[];
  /** One that a link named may be missing from `checks`: they are still being read, or could not be. */
  chosenId: string;
  onChoose: (verificationId: string) => void;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const chosen = checks.find((check) => check.verificationId === chosenId);

  return (
    <>
      <Text className="text-xs text-content-muted font-bold uppercase tracking-widest mb-2">Which verification</Text>

      {checks.length > 1 ? (
        <FilterChips
          options={checks.map((check) => ({
            value: check.verificationId,
            label: `${checkName(check.type)} · ${dateWords(check.submittedAt)}`,
          }))}
          value={chosenId}
          onChange={onChoose}
          size="sm"
          scroll={false}
          accessibilityLabel="Which verification"
          className="mb-4"
        />
      ) : null}

      {chosen ? (
        <RefusedCheck check={chosen} className="mb-4" />
      ) : chosenId ? (
        <Sentence>We will review the decision that brought you here.</Sentence>
      ) : checks.length > 0 ? null : error !== null ? (
        <Notice
          tone="error"
          title="We could not load your verifications"
          actions={[{ label: 'Try again', onPress: onRetry }]}
          className="mb-4"
        >
          {error}
        </Notice>
      ) : (
        <Sentence>
          {isLoading ? 'Loading your verifications…' : 'You have no verification decision to appeal.'}
        </Sentence>
      )}
    </>
  );
}

function Sentence({ children }: { children: string }) {
  return <Text className="text-xs text-content-muted font-semibold mb-4">{children}</Text>;
}
