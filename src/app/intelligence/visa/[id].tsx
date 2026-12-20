// ─────────────────────────────────────────────────────────────────────────────
// Remediation Wave D-5 — one visa advisory.
//
// The whole rule: who it applies to, what it requires, what to bring, how long
// it takes, and where the authority takes applications.
//
// **`appliesToCountryCode: null` means everybody**, and the banner at the top
// says which of the two this is before anything else on the screen. Getting that
// wrong is how somebody reads "visa-free for 90 days" that was never about them.
//
// **Nothing here submits anything.** Application processing is explicitly out of
// the module's scope — there is no case, no status and no fee on the contract —
// so the only action is opening the authority's own link.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View, Text, ActivityIndicator, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { useLocalSearchParams, router } from 'expo-router';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useVisaAdvisory } from '@/hooks/country-intelligence';
import { PostedBy } from '@/components/intelligence/PostedBy';
import { backOr } from '@/lib/platform/navigation';
import { palettes } from '@/design-system/tokens';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { dateWords } from '@/lib/domain/date-words';

export default function VisaAdvisoryScreen() {
  const bottomInset = useBottomInset();
  const gutter = useScreenGutter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { advisory, isLoading, isNotFound, isHeld, error, refresh } = useVisaAdvisory(id);

  if (isLoading) {
    return (
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-surface-background items-center justify-center"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading entry rules"
      >
        <ActivityIndicator color={palettes.primary[500]} />
      </SafeAreaView>
    );
  }

  // Nothing answered, or nothing yet: no signal, a timeout, a 500, or a read held while the app
  // believes it is offline. The advisory may be fine, so this says so. "Not available" below is
  // reserved for the server's 404 or 410; it used to cover these too (20 Dec 2026).
  if (!advisory && !isNotFound && (error || isHeld)) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-surface-background">
        <EmptyState
          layout="screen"
          alert={Boolean(error)}
          icon="cloud-offline-outline"
          title={error ? 'We could not load this advisory' : 'You are offline'}
          message={error ?? 'This advisory will open by itself when you are back online.'}
          actions={[
            error ? { label: 'Try again', onPress: refresh } : null,
            { label: 'Go back', onPress: () => backOr() },
          ]}
        />
      </SafeAreaView>
    );
  }

  if (!advisory) {
    return (
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-surface-background items-center justify-center py-6"
        style={{ paddingHorizontal: gutter }}
      >
        <Icon name="id-card-outline" size="xl" tone="primary" style={{ marginBottom: 12 }} />
        <Text className="text-base font-bold text-content-primary text-center">
          This advisory is not available
        </Text>
        <Text className="text-xs text-content-muted text-center mt-2 leading-relaxed max-w-[280px]">
          {error ?? 'It may have been withdrawn or replaced.'}
        </Text>
        <Card variant="inset" padding="none" className="mt-6 px-4 py-2.5" onPress={() => backOr()}>
          <Text className="text-xs font-bold text-content-secondary uppercase">Go back</Text>
        </Card>
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title={`Entering ${advisory.countryCode}`} showBack />

      <ScrollEndScrollView className="flex-1" contentContainerStyle={{ paddingBottom: bottomInset }}>
        <Gutter className="py-6">
          {/* Who this is about — first, and unmissable. The words say which
              case it is; the card is the same for both. */}
          <Card className="mb-5">
            <Text className="text-[11px] font-bold text-content-muted uppercase tracking-widest mb-1">
              Who these rules apply to
            </Text>
            <Text className="text-sm font-bold text-content-primary">
              {advisory.appliesToCountryCode
                ? `Nationals of ${advisory.appliesToCountryCode}`
                : 'Everybody, whatever your nationality'}
            </Text>
          </Card>

          <Text className="text-2xl font-bold text-content-primary leading-snug mb-2">
            {advisory.title}
          </Text>
          <Text className="text-sm font-semibold text-content-muted leading-relaxed mb-4">
            {advisory.summary}
          </Text>

          <View className="flex-row items-center flex-wrap mb-5">
            <View className="mr-2">
              <PostedBy
                postedByPlatform={advisory.postedByPlatform}
                authorityName={advisory.authorityName}
                isOfficial={advisory.isOfficial}
                compact
              />
            </View>
            {!advisory.isActive ? (
              <Text className="text-[11px] font-bold text-error-default uppercase">
                Not in force
              </Text>
            ) : null}
          </View>

          {advisory.content ? (
            <Text className="text-sm text-content-secondary leading-relaxed mb-5">
              {advisory.content}
            </Text>
          ) : null}

          {/* Prose in the order an editor put them, not structure. Rendering
              them as a checklist would imply the platform is tracking them. */}
          {advisory.requirements.length > 0 ? (
            <Section title="What you must satisfy">
              {advisory.requirements.map((requirement, index) => (
                <View key={`${index}-${requirement}`} className="flex-row items-start mb-1.5">
                  <Text className="text-xs text-content-muted mr-2">•</Text>
                  <Text className="text-sm text-content-secondary flex-1">{requirement}</Text>
                </View>
              ))}
            </Section>
          ) : null}

          {advisory.documents.length > 0 ? (
            <Section title="What to bring">
              {advisory.documents.map((document, index) => (
                <View key={`${index}-${document}`} className="flex-row items-start mb-1.5">
                  <Text className="text-xs text-content-muted mr-2">•</Text>
                  <Text className="text-sm text-content-secondary flex-1">{document}</Text>
                </View>
              ))}
            </Section>
          ) : null}

          <Section title="Timing and provenance">
            {advisory.processingTime ? (
              <Row label="Processing time" value={advisory.processingTime} />
            ) : null}
            {advisory.effectiveFrom ? (
              <Row
                label="In force from"
                value={dateWords(advisory.effectiveFrom)}
              />
            ) : null}
            {advisory.expiresAt ? (
              <Row label="Until" value={dateWords(advisory.expiresAt)} />
            ) : null}
            {advisory.lastReviewedAt ? (
              <Row
                label="Last checked against the source"
                value={dateWords(advisory.lastReviewedAt)}
              />
            ) : (
              // The ageing signal, and its absence is worth saying: a rule
              // nobody has re-checked is not the same as a rule confirmed today.
              <Text className="text-[11px] text-content-muted font-semibold mt-1">
                Nobody has re-checked this against the authority’s own publication.
              </Text>
            )}
            {advisory.officialReference ? (
              <Row label="Official reference" value={advisory.officialReference} />
            ) : null}
          </Section>

          {advisory.applicationUrl ? (
            <Button
              label="Apply on the authority’s site"
              onPress={() => void Linking.openURL(advisory.applicationUrl as string)}
              className="mb-3"
            />
          ) : null}

          {advisory.sourceUrl ? (
            <Card
              className="items-center"
              onPress={() => void Linking.openURL(advisory.sourceUrl as string)}
              accessibilityRole="button"
            >
              <Text className="text-xs font-bold text-content-secondary uppercase tracking-widest">
                Read the original notice
              </Text>
            </Card>
          ) : null}

          {/* Guides that explain how to actually do it. Identifiers only — the
              client resolves them, and here it simply links. */}
          {advisory.relatedGuideIds.length > 0 ? (
            <View className="mt-5">
              <Text className="text-[11px] font-bold text-content-muted uppercase tracking-widest mb-2">
                Community guides on this
              </Text>
              {advisory.relatedGuideIds.map((guideId) => (
                <Card
                  className="mb-2 flex-row items-center justify-between"
                  key={guideId}
                  onPress={() => router.push(`/guide/${guideId}`)}
                  accessibilityRole="button"
                >
                  <Text className="text-xs font-bold text-content-secondary flex-1 mr-2">
                    Read a member’s guide to this process
                  </Text>
                  <Icon name="chevron-forward" size="xs" tone="faint" />
                </Card>
              ))}
            </View>
          ) : null}
        </Gutter>
      </ScrollEndScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="mb-4">
      <Text className="text-[11px] font-bold text-content-muted uppercase tracking-widest mb-3">
        {title}
      </Text>
      {children}
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between py-1.5">
      <Text className="text-[11px] font-bold text-content-muted flex-1 mr-3">{label}</Text>
      <Text className="text-xs font-semibold text-content-secondary">{value}</Text>
    </View>
  );
}
