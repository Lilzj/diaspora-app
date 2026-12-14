// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — map diagnostics (Frontend Phase 8, §55, §56)
//
// The gap registers, on screen. Which provider is answering, which backend
// contracts are missing, and what each would take.
//
// ── Why this ships rather than living only in a markdown file ────────────────
//
// The registers in `frontend-phase-8-*-gap-register.md` are the authoritative
// documents and a reviewer reads those. But the person holding a test build and
// wondering *why the map looks like a grid* is not reading a markdown file —
// and the honest answer ("no tile provider is configured, here is what that
// would take") is one screen away rather than one repository away.
//
// It contains no key, no key prefix and no URL that could carry one.
// `getProviderStatus()` is built to be safe to screenshot into a bug report.
//
// It rendered in every build, and Maps settings offered it to every member. It
// is a tool, not a member's screen (VI-047), so it opens where the maps gaps are
// enabled: a development build, or an internal one that asked for them.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Card } from '@/components/Card';
import { ScreenHeader } from '@/components/ScreenHeader';
import { getProviderStatus } from '@/lib/maps/providers/registry';
import { describeMapConfiguration, getMapFeatureFlags } from '@/config/map-config';
import { MAPS_GAP_LIST, areMapsGapsEnabled } from '@/config/maps-gaps';
import { DevelopmentOnlyScreen } from '@/components/DevelopmentOnlyScreen';
import { MAP_PROVIDER_GAP_LIST } from '@/config/map-provider-gaps';
import { describeNativeAvailability } from '@/lib/maps/providers/native-map';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

type Tab = 'providers' | 'backend' | 'provider-gaps';

export default function MapDiagnosticsScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const { tokens } = useTheme();
  const [tab, setTab] = useState<Tab>('providers');

  const status = useMemo(() => getProviderStatus(), []);
  const flags = getMapFeatureFlags();

  if (!areMapsGapsEnabled()) return <DevelopmentOnlyScreen />;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.color.surface.background }}>
      <ScreenHeader title="Map diagnostics" />

      <Gutter className="mb-3">
        <View
          accessibilityRole="tablist"
          style={{ backgroundColor: tokens.color.neutral[100] }}
          className="flex-row rounded-2xl p-1"
        >
          {(
            [
              ['providers', 'Providers'],
              ['backend', `Backend (${MAPS_GAP_LIST.length})`],
              ['provider-gaps', `Vendors (${MAP_PROVIDER_GAP_LIST.length})`],
            ] as const
          ).map(([value, label]) => {
            const isActive = tab === value;
            return (
              <Pressable
                key={value}
                onPress={() => setTab(value)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={label}
                style={{ backgroundColor: isActive ? tokens.color.surface.card : 'transparent' }}
                className="flex-1 py-2.5 rounded-xl items-center"
                testID={`diagnostics-tab-${value}`}
              >
                <Text
                  style={{ color: isActive ? tokens.color.text.primary : tokens.color.text.placeholder }}
                  className="text-[11px] font-bold"
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Gutter>

      <ScrollView contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingTop: 0, paddingBottom: bottomInset, gap: 10 }}>
        {tab === 'providers' ? (
          <>
            <Card>
              <CardTitle>Active configuration</CardTitle>
              <Mono>{describeMapConfiguration()}</Mono>
              <Mono>{describeNativeAvailability()}</Mono>
            </Card>

            <Card>
              <CardTitle>Map surface</CardTitle>
              <Row label="Renderer" value={status.surface.label} />
              <Row
                label="Real cartography"
                value={status.surface.rendersRealGeography ? 'yes' : 'no — schematic'}
              />
              {status.surface.gapKey ? <Row label="Gap" value={status.surface.gapKey} /> : null}
              {status.tiles.configured ? (
                <Row label="Attribution" value={status.tiles.attribution || '—'} />
              ) : null}
            </Card>

            <Card>
              <CardTitle>Location</CardTitle>
              <Row label="Provider" value={status.location.label} />
              <Row label="Native module" value={status.location.isNative ? 'installed' : 'absent'} />
              <Row label="Simulated" value={status.location.isSimulated ? 'yes' : 'no'} />
            </Card>

            <Card>
              <CardTitle>Routing</CardTitle>
              <Row label="Provider" value={status.routing.label} />
              <Row
                label="Modes"
                value={status.routing.supportedModes.join(', ') || 'none'}
              />
              <Row label="Simulated" value={status.routing.isSimulated ? 'yes' : 'no'} />
            </Card>

            <Card>
              <CardTitle>Geocoding</CardTitle>
              <Row label="Provider" value={status.geocoding.label} />
              <Row label="Simulated" value={status.geocoding.isSimulated ? 'yes' : 'no'} />
            </Card>

            <Card>
              <CardTitle>Feature gates</CardTitle>
              {Object.entries(flags).map(([key, value]) => (
                <Row key={key} label={key} value={value ? 'on' : 'off'} />
              ))}
            </Card>
          </>
        ) : null}

        {tab === 'backend'
          ? MAPS_GAP_LIST.map((gap) => (
              <Card key={gap.id}>
                {/* The gap's title, not its code: members open this from Settings in a release build. */}
                <View className="flex-row items-start justify-between">
                  <CardTitle className="flex-1 mr-3">{gap.title}</CardTitle>
                  <Text
                    style={{ color: tokens.color.text.placeholder }}
                    className="text-[11px] font-bold uppercase tracking-wider"
                  >
                    {gap.priority} · {gap.coverage}
                  </Text>
                </View>

                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-semibold leading-relaxed mt-1"
                >
                  {gap.frontendBehaviour}
                </Text>

                {/* The missing routes are for a developer, and no release build, preview included, runs this. */}
                {__DEV__ ? (
                  <>
                    <Text
                      style={{ color: tokens.color.text.placeholder }}
                      className="text-[11px] font-bold uppercase tracking-wider mt-3 mb-1"
                    >
                      Needs
                    </Text>
                    {gap.missingContract.map((line, index) => (
                      <Mono key={index}>• {line}</Mono>
                    ))}
                  </>
                ) : null}

                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-bold mt-2"
                >
                  Owner: {gap.owner} · {gap.recommendedPhase}
                </Text>
              </Card>
            ))
          : null}

        {tab === 'provider-gaps'
          ? MAP_PROVIDER_GAP_LIST.map((gap) => (
              <Card key={gap.id}>
                <View className="flex-row items-start justify-between">
                  <CardTitle className="flex-1 mr-3">{gap.capability}</CardTitle>
                  <Text
                    style={{ color: tokens.color.text.placeholder }}
                    className="text-[11px] font-bold uppercase tracking-wider"
                  >
                    {gap.priority}
                  </Text>
                </View>

                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-semibold leading-relaxed mt-1"
                >
                  {gap.currentBehaviour}
                </Text>

                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-bold uppercase tracking-wider mt-3 mb-1"
                >
                  Candidates
                </Text>
                {gap.candidateProviders.map((line, index) => (
                  <Mono key={index}>• {line}</Mono>
                ))}

                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-bold uppercase tracking-wider mt-3 mb-1"
                >
                  Integration work
                </Text>
                {gap.integrationWork.map((line, index) => (
                  <Mono key={index}>• {line}</Mono>
                ))}
              </Card>
            ))
          : null}
      </ScrollView>
    </View>
  );
}

function CardTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  const { tokens } = useTheme();
  return (
    <Text style={{ color: tokens.color.text.primary }} className={`text-sm font-bold ${className ?? ''}`}>
      {children}
    </Text>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const { tokens } = useTheme();
  return (
    <View
      className="flex-row items-center justify-between py-1.5"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-bold">
        {label}
      </Text>
      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-[11px] font-bold flex-shrink ml-3 text-right"
      >
        {value}
      </Text>
    </View>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  const { tokens } = useTheme();
  return (
    <Text
      style={{ color: tokens.color.text.placeholder }}
      className="text-[11px] font-semibold leading-relaxed mt-0.5"
    >
      {children}
    </Text>
  );
}
