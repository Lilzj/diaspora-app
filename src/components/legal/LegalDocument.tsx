/**
 * One of Diaspora's legal texts, as the server has it.
 *
 * It is read in four places: a page of its own, over the sign-up form, over the question that asks
 * a member to agree, and from the list of what they agreed to. All four draw `LegalTextBody`, so
 * nobody agrees to other words than they can read again later.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListError } from '@/components/ListState';
import { Notice } from '@/components/Notice';
import { ModalScreen } from '@/components/overlays/AppModal';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { Skeleton } from '@/components/Skeleton';
import { useScreenGutter } from '@/components/layout/gutter';
import { useLegalText } from '@/hooks/legal';
import type { LegalVersion } from '@/lib/api/legal-api';
import { spokenDate } from '@/lib/domain/date-words';

function LegalTextSkeleton() {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading">
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Skeleton width={160} height={14} className="mb-6" />
        {[0, 1, 2].map((section) => (
          <View key={section} className="mb-7">
            <Skeleton width={200} height={18} className="mb-3" />
            <Skeleton height={14} className="mb-2" />
            <Skeleton height={14} className="mb-2" />
            <Skeleton width={220} height={14} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** The words. Without a version, the one that applies today. */
export function LegalTextBody({ document, version }: { document: string; version?: string }) {
  const state = useLegalText(document, version);

  if (state.status === 'loading') return <LegalTextSkeleton />;
  if (state.status === 'failed') {
    return (
      <ListError
        title="This text could not be loaded"
        message="Check your connection and try again."
        onRetry={state.retry}
      />
    );
  }

  const { text } = state;
  return (
    <>
      <Text className="text-sm text-content-muted">{versionWords(text)}</Text>

      {/* A plausible policy that nobody has checked invites people to rely on it, so a draft says what it is. */}
      {text.isDraft ? (
        <Notice tone="warning" title="Draft" className="mt-3">
          This document is placeholder copy for an internal build. It has not been reviewed by a lawyer and is
          not the agreement that will govern your use of Diaspora.
        </Notice>
      ) : null}

      <Text className="text-sm text-content-secondary leading-relaxed mt-4">{text.introduction}</Text>

      {text.sections.map((section, index) => (
        <View key={section.heading} className="mt-8">
          <Text accessibilityRole="header" className="text-base font-bold text-content-primary">
            {index + 1}. {section.heading}
          </Text>
          {/* A line of a list stays close to the line above it, and what follows the list does not. */}
          {section.paragraphs.map((paragraph, line) => (
            <Text
              key={line}
              className={`text-sm text-content-secondary leading-relaxed ${
                paragraph.startsWith('• ') ? 'ml-2 mt-1' : 'mt-2.5'
              }`}
            >
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </>
  );
}

/** "Version of 7 October 2026". With the year always: two versions a year apart would read the same. */
export function versionWords({ appliesFrom }: { appliesFrom: string }): string {
  return `Version of ${spokenDate(appliesFrom)}`;
}

/** A text as a page of the app. */
export function LegalDocumentScreen({ document, title }: { document: string; title: string }) {
  const gutter = useScreenGutter();

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-surface-background">
      <ScreenHeader title={title} showBack />
      <ScrollEndScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 20 }}>
        <LegalTextBody document={document} />
        <Text className="text-xs text-content-muted leading-relaxed mt-8">
          Questions about this document can go through Help &amp; Support, under Contact us.
        </Text>
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

/** What is open to read. Without a version, the one that applies today. */
export interface LegalReading extends Pick<LegalVersion, 'document'> {
  title: string;
  version?: string;
}

/** A text over the page that asks about it. */
export function LegalTextModal({ reading, onClose }: { reading: LegalReading | null; onClose: () => void }) {
  if (!reading) return null;

  return (
    <ModalScreen visible onClose={onClose} title={reading.title} testID="legal-text">
      <LegalTextBody document={reading.document} version={reading.version} />
    </ModalScreen>
  );
}
