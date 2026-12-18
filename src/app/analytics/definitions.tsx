// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Metric catalogue (Frontend Phase 15, §35 · §63)
//
// Every figure Diaspora reports, with what it counts, how it is worked out, who
// owns it and whether a real contract answers it today.
//
// §63 asks for a centralized documentation artifact so that different dashboards
// cannot interpret the same metric differently. This is that artifact rendered in
// the app, from the same `ANALYTICS_DEFINITIONS` record the metric cards read —
// so the document and the product cannot disagree, because they are the same
// data.
//
// The `status` column is unusual to put in front of a member and is deliberate:
// somebody looking at a development build is entitled to know that "Views" has no
// backend behind it, and burying that in a markdown file nobody opens is how a
// simulated figure ends up quoted in a meeting.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { useTheme } from '@/design-system';
import { useAnalyticsDefinitions } from '@/hooks/analytics';
import { trackAnalyticsEvent } from '@/lib/analytics/events';
import { AnalyticsSection } from '@/components/analytics';
import type { AnalyticsDefinition } from '@/types/analytics';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';

const STATUS_COPY: Record<AnalyticsDefinition['status'], { label: string; tone: 'ok' | 'partial' | 'gap' }> =
  {
    CONNECTED: { label: 'Real measurement', tone: 'ok' },
    PARTIAL: { label: 'Partly real', tone: 'partial' },
    DEVELOPMENT_ADAPTER: { label: 'Development data', tone: 'gap' },
    BACKEND_GAP: { label: 'Not measured yet', tone: 'gap' },
  };

export default function AnalyticsDefinitionsScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    trackAnalyticsEvent('analytics.definitions.viewed');
  }, []);

  // The platform's own catalogue, folded into the shipped one. The hook never
  // returns nothing: `GET /api/v1/analytics/definitions` can only improve the
  // list this screen already has, so a dropped connection costs a reader the
  // platform's *latest* sentence rather than the whole page.
  const catalogue = useAnalyticsDefinitions();

  const definitions = useMemo(() => {
    const all = catalogue.definitions;
    const needle = query.trim().toLowerCase();
    if (!needle) return all;
    return all.filter(
      (entry) =>
        entry.label.toLowerCase().includes(needle) ||
        entry.definition.toLowerCase().includes(needle) ||
        entry.key.toLowerCase().includes(needle)
    );
  }, [query, catalogue.definitions]);

  // Grouped by the domain prefix of the key, so the list reads as an account of
  // what the platform measures rather than as an alphabetical index.
  const groups = useMemo(() => {
    const byDomain = new Map<string, AnalyticsDefinition[]>();
    for (const entry of definitions) {
      const domain = entry.key.split('.')[0];
      byDomain.set(domain, [...(byDomain.get(domain) ?? []), entry]);
    }
    return [...byDomain.entries()];
  }, [definitions]);

  const counts = useMemo(() => {
    const all = catalogue.definitions;
    return {
      total: all.length,
      connected: all.filter((entry) => entry.status === 'CONNECTED').length,
      partial: all.filter((entry) => entry.status === 'PARTIAL').length,
    };
  }, [catalogue.definitions]);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="What the figures mean" subtitle={`${counts.total} ${countNoun(counts.total, 'definition')}`} showBack />

      <Gutter className="pt-4">
        <Input
          variant="search"
          accessibilityLabel="Search definitions"
          placeholder="Search figures"
          value={query}
          onChangeText={setQuery}
        />

        <Text
          accessible
          accessibilityRole="text"
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-semibold mt-3 leading-relaxed"
        >
          {counts.connected + counts.partial} of {counts.total} {countNoun(counts.total, 'figure')} have something real behind
          them today. The rest are what Diaspora would measure once it records the events they
          need — the definitions are the ones a real implementation would have to honour.
        </Text>

        {/*
          Said only once the platform has answered. Before that the sentences on
          this screen are the client's, and claiming otherwise would be the same
          kind of unearned marker §38 rules out in the other direction.
        */}
        {catalogue.isReconciled ? (
          <Text
            accessible
            accessibilityRole="text"
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-semibold mt-2 leading-relaxed"
          >
            {catalogue.version
              ? `Definitions for the figures Diaspora measures come from the platform itself, catalogue version ${catalogue.version}.`
              : 'Definitions for the figures Diaspora measures come from the platform itself.'}
          </Text>
        ) : null}
      </Gutter>

      <ScrollEndScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 40 }}
      >
        {groups.map(([domain, entries]) => (
          <AnalyticsSection key={domain} title={domainLabel(domain)}>
            <Card padding="none" className="overflow-hidden">
              {entries.map((entry, index) => {
                const isOpen = expanded === entry.key;
                const status = STATUS_COPY[entry.status];

                return (
                  <Pressable
                    key={entry.key}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    accessibilityLabel={`${entry.label}. ${status.label}. ${
                      isOpen ? entry.definition : 'Double tap to read the definition.'
                    }`}
                    onPress={() => setExpanded(isOpen ? null : entry.key)}
                    style={{
                      borderTopColor: tokens.color.border.default,
                      borderTopWidth: index === 0 ? 0 : 1,
                    }}
                    className="px-4 py-3.5"
                  >
                    <View className="flex-row items-center">
                      <View className="flex-1 mr-2">
                        <Text
                          style={{ color: tokens.color.text.primary }}
                          className="text-[13px] font-bold"
                        >
                          {entry.label}
                        </Text>
                        <Text
                          style={{
                            color:
                              status.tone === 'ok'
                                ? tokens.color.success.default
                                : status.tone === 'partial'
                                  ? tokens.color.info.default
                                  : tokens.color.warning.default,
                          }}
                          className="text-[11px] font-bold uppercase tracking-widest mt-0.5"
                        >
                          {status.label}
                        </Text>
                      </View>
                      <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size="xs" tone="muted" />
                    </View>

                    {isOpen ? (
                      <View className="mt-2.5">
                        <Text
                          style={{ color: tokens.color.text.secondary }}
                          className="text-[12px] font-semibold leading-relaxed"
                        >
                          {entry.definition}
                        </Text>

                        {entry.formula ? (
                          <Card variant="inset" padding="none" className="px-2.5 py-2 mt-2">
                            <Text
                              style={{ color: tokens.color.text.placeholder }}
                              className="text-[11px] font-semibold"
                            >
                              {entry.formula}
                            </Text>
                          </Card>
                        ) : null}

                        <Text
                          style={{ color: tokens.color.text.muted }}
                          className="text-[11px] font-semibold mt-2 leading-relaxed"
                        >
                          {entry.freshnessPolicy} · Owned by {entry.owner} ·{' '}
                          {entry.higherIsBetter ? 'Higher is better' : 'Lower is better'}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </Card>
          </AnalyticsSection>
        ))}

        {groups.length === 0 ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[12px] font-semibold text-center py-10"
          >
            Nothing matches “{query}”.
          </Text>
        ) : null}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

function domainLabel(domain: string): string {
  switch (domain) {
    case 'audience':
      return 'Audience and engagement';
    case 'growth':
      return 'Growth';
    case 'retention':
      return 'Retention';
    case 'content':
      return 'Content';
    case 'search':
      return 'Search';
    case 'recommendation':
      return 'Recommendations';
    case 'map':
      return 'Maps';
    case 'reach':
      return 'Reach';
    case 'listing':
      return 'Marketplace';
    case 'job':
      return 'Jobs';
    case 'housing':
      return 'Housing';
    case 'provider':
      return 'Providers';
    case 'event':
      return 'Events';
    case 'organization':
      return 'Organizations';
    case 'conversion':
    case 'funnel':
      return 'Conversion';
    case 'revenue':
    case 'spend':
      return 'Money';
    case 'wallet':
      return 'Wallet';
    case 'rewards':
      return 'Rewards';
    case 'monetization':
      return 'Promotions';
    case 'notification':
      return 'Notifications';
    case 'messaging':
      return 'Messages';
    case 'inventory':
      return 'What exists';
    default:
      return domain;
  }
}
