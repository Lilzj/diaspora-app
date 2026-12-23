/**
 * Asks a member to agree to a new version of the Terms or the Privacy Policy.
 *
 * The question covers the app; it is not a page of its own. A page would be left behind by the next
 * link, notification or redirect, and would lose what the member came for. The cover is there while
 * something waits, whatever is opened underneath, and what is underneath stays open.
 *
 * Nobody is trapped behind it. What a member may do without agreeing is on it: take their data,
 * delete the account, log out. Back leaves the app, as on any first page. And when the answer cannot
 * be saved, they may go on and are asked again next time: that is our fault, not theirs.
 */
import React, { useEffect, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, Text, View } from 'react-native';
import { router, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Notice } from '@/components/Notice';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { LegalTextModal, versionWords, type LegalReading } from '@/components/legal/LegalDocument';
import { useAgreeToTexts, useTextsToAgreeTo } from '@/hooks/legal';
import type { LegalDocument } from '@/lib/api/legal-api';
import { useAuthStore } from '@/store/auth';

/** Where the question is not asked: on the way in or out, and on what it offers instead of agreeing. */
const OPEN_ANYWAY = [
  '(auth)',
  '+not-found',
  'access-gateway',
  'legal',
  'settings/data-export',
  'settings/delete-account',
];

function isOpenAnyway(segments: readonly string[]): boolean {
  // The first address, before anything has been opened, is on the way in.
  if (segments.length === 0) return true;
  return OPEN_ANYWAY.some((page) => page.split('/').every((part, index) => segments[index] === part));
}

export function AgreementGate({ children }: { children: React.ReactNode }) {
  const texts = useTextsToAgreeTo();
  const isOpen = isOpenAnyway(useSegments());
  const isAsking = texts.length > 0 && !isOpen;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} aria-hidden={isAsking}>
        {children}
      </View>
      {isAsking ? <AgreementQuestion texts={texts} /> : null}
    </View>
  );
}

function whatIsNew(texts: LegalDocument[]): string {
  const names = texts.map((text) => `our ${text.title}`).join(' and ');
  return texts.length === 1
    ? `There is a new version of ${names}. To go on using Diaspora, please read it and agree to it.`
    : `There are new versions of ${names}. To go on using Diaspora, please read them and agree to them.`;
}

function AgreementQuestion({ texts }: { texts: LegalDocument[] }) {
  const gutter = useScreenGutter();
  const insets = useSafeAreaInsets();
  const signOut = useAuthStore((state) => state.signOut);
  const { agree, isSending, hasFailed, changed, askLater } = useAgreeToTexts();
  const newer = texts.find((text) => text.document === changed);
  const [reading, setReading] = useState<LegalReading | null>(null);

  useEffect(() => {
    // Whatever is underneath may have a field in use, or a page to go back from.
    Keyboard.dismiss();
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => back.remove();
  }, []);

  return (
    <View
      testID="agreement-question"
      accessibilityViewIsModal
      className="absolute inset-0 bg-surface-background"
      style={{ paddingTop: insets.top }}
    >
      <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 24 }}>
        <Text accessibilityRole="header" className="text-2xl font-bold text-content-primary">
          Please read and agree
        </Text>
        <Text className="text-base text-content-secondary leading-relaxed mt-2 mb-6">{whatIsNew(texts)}</Text>

        <ListGroup className="mb-8">
          {texts.map((text) => (
            <ListRow
              key={text.document}
              icon="document-text-outline"
              title={text.title}
              subtitle={versionWords(text)}
              onPress={() => setReading(text)}
            />
          ))}
        </ListGroup>

        <ListGroup title="If you do not agree">
          <ListRow
            icon="download-outline"
            title="Download my data"
            onPress={() => router.push('/settings/data-export')}
          />
          <ListRow
            icon="trash-outline"
            title="Delete my account"
            variant="danger"
            onPress={() => router.push('/settings/delete-account')}
          />
          {/* The root layout takes them to the sign-in page from there. */}
          <ListRow icon="log-out-outline" title="Log out" chevron={false} onPress={() => void signOut()} />
        </ListGroup>
      </ScrollView>

      <Gutter className="border-t border-line pt-4" style={{ paddingBottom: insets.bottom + 16 }}>
        {newer ? (
          <Notice title={`There is a newer version of our ${newer.title}`} accessibilityRole="alert" className="mb-4">
            It came out while you were reading. Please open it before you agree.
          </Notice>
        ) : null}
        {hasFailed ? (
          <Notice
            tone="error"
            title="Your answer could not be saved"
            accessibilityRole="alert"
            className="mb-4"
            actions={[{ label: 'Carry on for now', onPress: askLater }]}
          >
            Check your connection and try again. Or carry on, and we will ask you next time.
          </Notice>
        ) : null}
        <Button label="I agree" onPress={() => agree(texts)} isLoading={isSending} disabled={isSending} />
      </Gutter>

      <LegalTextModal reading={reading} onClose={() => setReading(null)} />
    </View>
  );
}
