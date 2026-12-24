// ─────────────────────────────────────────────────────────────────────────────
// Remediation Wave D-5 — one diplomatic mission.
//
// **`emergencyTelephone` is its own control, at the top, and that is the
// contract's own instruction:** "Somebody who needs it is not going to read a
// paragraph to find it, and a client renders it as its own control for exactly
// that reason. It is the single most consequential field this module serves."
//
// Everything on this screen is a `Linking` call the OS handles — a dial, a mail,
// a browser. Nothing is written back: there is no member-facing write on the
// embassy resource, and every editorial route on it sits behind
// `IntelligencePolicies.ManageDirectory`, which is staff-only.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { useLocalSearchParams, router } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ReaderPhoto } from '@/components/ReaderPhoto';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useEmbassy } from '@/hooks/country-intelligence';
import { PLATFORM_ATTRIBUTION } from '@/components/intelligence/PostedBy';
import { useMediaAsset } from '@/hooks/media';
import { backOr } from '@/lib/platform/navigation';
import { palettes } from '@/design-system/tokens';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

export default function EmbassyDetailScreen() {
  const bottomInset = useBottomInset();
  const gutter = useScreenGutter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { embassy, isLoading, isNotFound, isHeld, error, refresh } = useEmbassy(id);
  // `mediaId` is a Media reference, never a URL (ADR-005).
  const photo = useMediaAsset(embassy?.mediaId ?? null);

  if (isLoading) {
    return (
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-surface-background items-center justify-center"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading mission"
      >
        <ActivityIndicator color={palettes.primary[500]} />
      </SafeAreaView>
    );
  }

  // Nothing answered, or nothing yet: no signal, a timeout, a 500, or a read held while the app
  // believes it is offline. The mission may be fine, so this says so. "Not available" below is
  // reserved for the server's 404 or 410; it used to cover these too (20 Dec 2026).
  if (!embassy && !isNotFound && (error || isHeld)) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-surface-background">
        <EmptyState
          layout="screen"
          alert={Boolean(error)}
          icon="cloud-offline-outline"
          title={error ? 'We could not load this mission' : 'You are offline'}
          message={error ?? 'This mission will open by itself when you are back online.'}
          actions={[
            error ? { label: 'Try again', onPress: refresh } : null,
            { label: 'Go back', onPress: () => backOr() },
          ]}
        />
      </SafeAreaView>
    );
  }

  if (!embassy) {
    return (
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-surface-background items-center justify-center py-6"
        style={{ paddingHorizontal: gutter }}
      >
        <Icon name="business-outline" size="xl" tone="primary" style={{ marginBottom: 12 }} />
        <Text className="text-base font-bold text-content-primary text-center">
          This mission is not available
        </Text>
        <Text className="text-xs text-content-muted text-center mt-2 leading-relaxed max-w-[280px]">
          {error ?? 'It may have been removed from the directory.'}
        </Text>
        <Card variant="inset" padding="none" className="mt-6 px-4 py-2.5" onPress={() => backOr()}>
          <Text className="text-xs font-bold text-content-secondary uppercase">Go back</Text>
        </Card>
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title={embassy.name} showBack />

      <ScrollEndScrollView className="flex-1" contentContainerStyle={{ paddingBottom: bottomInset }}>
        {/* Nothing until it is known whether there is a picture, and nothing where there is none for this
            reader: a panel in its place would only push the emergency line down. */}
        {embassy.mediaId && !photo.isLoading && !photo.isGone ? (
          <ReaderPhoto uri={photo.url} mediaId={embassy.mediaId} style={{ width: '100%', height: 180 }} />
        ) : null}

        <Gutter className="py-6">
          {/* ── The emergency line, first ─────────────────────────────────── */}
          {embassy.emergencyTelephone ? (
            <Card
              className="mb-5 flex-row items-center justify-between"
              onPress={() => void Linking.openURL(`tel:${embassy.emergencyTelephone}`)}
              accessibilityRole="button"
              accessibilityLabel={`Call the emergency line, ${embassy.emergencyTelephone}`}
            >
              <View className="flex-1 mr-3">
                <Text className="text-[11px] font-bold text-error-default uppercase tracking-widest mb-1">
                  Emergency line · out of hours
                </Text>
                <Text className="text-lg font-bold text-content-primary">
                  {embassy.emergencyTelephone}
                </Text>
              </View>
              <Icon name="call-outline" size="md" tone="primary" />
            </Card>
          ) : null}

          {/* Every mission is recorded by a Diaspora platform admin (decided
              7 Oct 2026). Members are told who wrote this, not left to assume
              the mission did. */}
          <Text className="text-[11px] font-bold text-content-muted mb-1">
            {PLATFORM_ATTRIBUTION}
          </Text>
          <View className="flex-row items-center flex-wrap mb-4">
            <Text className="text-[11px] font-bold text-content-muted">
              In {embassy.countryCode}
              {embassy.city ? ` · ${embassy.city}` : ''} · Serving {embassy.servesCountryCode}
            </Text>
            {embassy.isVerified ? (
              <View className="flex-row items-center gap-1 ml-2">
                <Icon name="shield-checkmark" size="xs" tone="success" />
                <Text className="text-[11px] font-bold text-success-default">VERIFIED</Text>
              </View>
            ) : null}
          </View>

          {embassy.description ? (
            <Text className="text-sm text-content-secondary leading-relaxed mb-5">
              {embassy.description}
            </Text>
          ) : null}

          {/* ── Contact ──────────────────────────────────────────────────── */}
          <Section title="Contact">
            {embassy.address ? <Row label="Address" value={embassy.address} /> : null}
            {embassy.telephone ? (
              <ActionRow
                label="Telephone"
                value={embassy.telephone}
                onPress={() => void Linking.openURL(`tel:${embassy.telephone}`)}
              />
            ) : null}
            {embassy.email ? (
              <ActionRow
                label="Email"
                value={embassy.email}
                onPress={() => void Linking.openURL(`mailto:${embassy.email}`)}
              />
            ) : null}
            {embassy.website ? (
              <ActionRow
                label="Website"
                value={embassy.website}
                onPress={() => void Linking.openURL(embassy.website as string)}
              />
            ) : null}
            {embassy.appointmentUrl ? (
              <ActionRow
                label="Book an appointment"
                value={embassy.appointmentUrl}
                onPress={() => void Linking.openURL(embassy.appointmentUrl as string)}
              />
            ) : null}
            {embassy.requiresAppointment ? (
              <Text className="text-[11px] font-bold text-content-muted mt-2">
                This mission sees people by appointment only.
              </Text>
            ) : null}
          </Section>

          {/* ── Opening hours ────────────────────────────────────────────── */}
          {embassy.officeHours.length > 0 ? (
            <Section title="Opening hours">
              {embassy.officeHours.map((day) => (
                <View key={day.day} className="flex-row justify-between py-1.5">
                  <Text className="text-xs font-bold text-content-secondary">{day.day}</Text>
                  {/* `isClosed` is the one structured part, because it is the
                      one thing a client renders as a state rather than as a
                      sentence. The hours themselves are free text because real
                      missions publish sentences. */}
                  <Text
                    className={`text-xs font-semibold ${
                      day.isClosed ? 'text-error-default' : 'text-content-tertiary'
                    }`}
                  >
                    {day.isClosed ? 'Closed' : (day.hours ?? '—')}
                  </Text>
                </View>
              ))}
            </Section>
          ) : null}

          {/* ── Services ─────────────────────────────────────────────────── */}
          <Section title="Services">
            <View className="flex-row flex-wrap mb-2">
              {embassy.offersPassportServices ? <Chip label="Passports" /> : null}
              {embassy.offersVisaServices ? <Chip label="Visas" /> : null}
              {embassy.offersConsularServices ? <Chip label="Consular services" /> : null}
              {embassy.offersEmergencyAssistance ? <Chip label="Emergency assistance" /> : null}
            </View>

            {embassy.services.map((service) => (
              <View key={service.key} className="border-t border-faint pt-2 mt-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-bold text-content-secondary flex-1 mr-2">
                    {service.name}
                  </Text>
                  {/* Per service, because a mission that takes walk-ins for one
                      and not another is normal. */}
                  {service.requiresAppointment ? (
                    <Text className="text-[11px] font-bold text-content-muted uppercase">
                      Appointment
                    </Text>
                  ) : null}
                </View>
                {service.description ? (
                  <Text className="text-[11px] text-content-muted mt-1">{service.description}</Text>
                ) : null}
              </View>
            ))}
          </Section>

          <Card
            className="flex-row items-center justify-between"
            onPress={() =>
              router.push(`/intelligence/visas?country=${embassy.countryCode}`)
            }
            accessibilityRole="button"
          >
            <Text className="text-xs font-bold text-content-secondary">
              Entry rules for {embassy.countryCode}
            </Text>
            <Icon name="chevron-forward" size="xs" tone="faint" />
          </Card>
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
    <View className="py-1.5">
      <Text className="text-[11px] font-bold text-content-muted uppercase">{label}</Text>
      <Text className="text-xs text-content-secondary mt-0.5">{value}</Text>
    </View>
  );
}

function ActionRow({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} className="py-1.5">
      <Text className="text-[11px] font-bold text-content-muted uppercase">{label}</Text>
      <Text className="text-xs font-bold text-content-link mt-0.5" numberOfLines={1}>
        {value}
      </Text>
    </TouchableOpacity>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <Card variant="inset" padding="none" className="px-2 py-1 mr-1.5 mb-1.5">
      <Text className="text-[11px] font-bold text-content-tertiary">{label}</Text>
    </Card>
  );
}
