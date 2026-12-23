import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ListGroup, ListRow } from '@/components/ListRow';
import { ListError, ListLoading } from '@/components/ListState';
import { LegalTextModal, type LegalReading } from '@/components/legal/LegalDocument';
import { useMyAgreements } from '@/hooks/legal';
import type { LegalAgreement } from '@/lib/api/legal-api';
import { spokenDate } from '@/lib/domain/date-words';

/** The latest of each text. Earlier ones are in the download. */
function latestOfEach(agreed: LegalAgreement[]): LegalAgreement[] {
  return agreed.filter((entry, index) => agreed.findIndex((other) => other.document === entry.document) === index);
}

/** Which version of the Terms and the Privacy Policy the member agreed to, and when. */
export function AgreedTexts({ className }: { className?: string }) {
  const { data, isPending, isError, refetch } = useMyAgreements();
  const [reading, setReading] = useState<LegalReading | null>(null);

  // A server that keeps no record of this has nothing to show, and nothing is missing.
  if (data === null) return null;

  const rows = () => {
    if (isPending) return <ListLoading label="Loading what you agreed to" />;
    if (isError) {
      return (
        <ListError
          title="What you agreed to could not be loaded"
          message="Check your connection and try again."
          onRetry={() => void refetch()}
        />
      );
    }
    if (data.agreed.length === 0) {
      return (
        <Text className="px-4 py-3.5 text-sm text-content-muted">
          Nothing is recorded yet. When you agree to our Terms of Service or our Privacy Policy, the version and
          the day are shown here.
        </Text>
      );
    }
    return latestOfEach(data.agreed).map((entry) => (
      <ListRow
        key={entry.document}
        icon="document-text-outline"
        title={entry.title}
        subtitle={`${entry.isDraft ? 'Draft' : 'Version'} of ${spokenDate(entry.version)}. You agreed on ${spokenDate(entry.agreedAt)}.`}
        onPress={() => setReading(entry)}
      />
    ));
  };

  return (
    <View className={className}>
      <ListGroup title="What you agreed to">{rows()}</ListGroup>
      <LegalTextModal reading={reading} onClose={() => setReading(null)} />
    </View>
  );
}
