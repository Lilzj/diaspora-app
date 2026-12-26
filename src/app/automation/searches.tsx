// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Saved searches (Frontend Phase 18, §30)
//
// One saved-search surface, shared by jobs, marketplace, housing, providers and
// events.
//
// ── §30's instruction, and what it rules out ─────────────────────────────────
//
// *"Do not duplicate saved-search logic across modules."*
//
// So this is the only saved-search screen. A member who saved a job search and
// a housing search sees both here, with one set of alert controls, rather than
// two module-specific screens each holding half their searches and each with
// their own idea of what "alerts on" means.
//
// The list screens *save* searches — that is where the criteria are — and they
// bring the member here to manage them. That is an entry point, not a second
// management surface.
//
// ── What the audit found, and why this screen is new rather than migrated ────
//
// The application had **no saved-search capability of any kind**.
// `store/knowledge-search.ts` holds transient filter state that is discarded on
// navigation, and nothing persisted a query anywhere. So there was nothing to
// consolidate — this is new surface, and the consolidation §30 asks for is a
// constraint on what comes next rather than a cleanup of what was there.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router } from 'expo-router';

import { Chip } from '@/components/Chip';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListState } from '@/components/ListState';
import { useTheme } from '@/design-system';
import { useSavedSearches, useSavedSearchMutations } from '@/hooks/automation';
import { AutomationErrorNotice, SavedSearchRow } from '@/components/automation';
import { toAutomationError, type AutomationError } from '@/lib/automation/errors';
import type { SavedSearch, SavedSearchSubject } from '@/types/automation';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

const SUBJECTS: { value: SavedSearchSubject | null; label: string }[] = [
  { value: null, label: 'All' },
  { value: 'jobs', label: 'Jobs' },
  { value: 'housing', label: 'Housing' },
  { value: 'marketplace', label: 'Marketplace' },
  { value: 'providers', label: 'Providers' },
  { value: 'events', label: 'Events' },
];

export default function SavedSearchesScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();
  const gutter = useScreenGutter();

  const { tokens } = useTheme();
  const [subject, setSubject] = useState<SavedSearchSubject | null>(null);

  const { searches, isLoading, error } = useSavedSearches(subject);
  const mutations = useSavedSearchMutations();
  // What went wrong with the last switch. It was dropped here, so the switch stayed
  // where it was and nothing said why.
  const [problem, setProblem] = useState<AutomationError | null>(null);

  const toggleAlerts = useCallback(
    async (search: SavedSearch) => {
      setProblem(null);

      try {
        await mutations.update.mutateAsync({
          id: search.id,
          changes: {
            alertsEnabled: !search.alertsEnabled,
            // Turning alerts on without a frequency would save a search that
            // says "alerts on" and has no cadence — a state that reads as
            // working and is not. Instant is the default because it is what
            // somebody switching alerts on is asking for.
            alertFrequency: !search.alertsEnabled ? 'instant' : 'off',
          },
        });
      } catch (cause) {
        setProblem(toAutomationError(cause));
      }
    },
    [mutations]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, SavedSearch[]>();
    for (const search of searches) {
      const existing = map.get(search.subject);
      if (existing) existing.push(search);
      else map.set(search.subject, [search]);
    }
    return map;
  }, [searches]);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1" style={{ backgroundColor: tokens.color.surface.background }}>
      <ScreenHeader title="Saved searches" showBack />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="grow-0 pt-2 pb-1"
        contentContainerStyle={{ paddingHorizontal: gutter }}
        accessibilityRole="tablist"
      >
        {SUBJECTS.map((entry) => (
          <Chip
            key={entry.label}
            label={entry.label}
            size="sm"
            selected={subject === entry.value}
            accessibilityRole="tab"
            onPress={() => setSubject(entry.value)}
            className="mr-2"
          />
        ))}
      </ScrollView>

      <ScrollEndScrollView className="flex-1 pt-2" contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        <ListState
          loading={isLoading}
          loadingLabel="Loading saved searches"
          error={
            error && searches.length === 0 ? (
              <AutomationErrorNotice
                message={
                  error.blame === 'platform' ? 'Saved searches are not ready yet' : error.message
                }
                hint={
                  error.blame === 'platform'
                    ? 'You will be able to save a search from any list and be told when something new matches it.'
                    : error.recoveryHint
                }
                blame={error.blame}
              />
            ) : null
          }
          isEmpty={searches.length === 0}
          empty={{
            icon: 'bookmark-outline',
            title: 'No saved searches yet',
            message:
              'Search for a job, a home or something in the marketplace, then save it. Diaspora can watch it for you.',
          }}
        >
          {Array.from(grouped.entries()).map(([key, entries]) => (
            <View key={key} className="mb-5">
              <Text
                accessibilityRole="header"
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-bold uppercase tracking-widest mb-2"
              >
                {SUBJECTS.find((entry) => entry.value === key)?.label ?? key}
              </Text>

              {entries.map((search) => (
                <SavedSearchRow
                  key={search.id}
                  name={search.name}
                  querySummary={search.querySummary}
                  subject={search.subject}
                  alertsEnabled={search.alertsEnabled}
                  alertFrequency={search.alertFrequency}
                  isSimulated={search.isSimulated}
                  onPress={() =>
                    search.automationId
                      ? router.push(`/automation/${search.automationId}` as never)
                      : router.push('/automation' as never)
                  }
                  onToggleAlerts={() => toggleAlerts(search)}
                />
              ))}
            </View>
          ))}
        </ListState>
      </ScrollEndScrollView>

      {/* At the foot of the screen, and not in the list: that can be scrolled to anywhere. */}
      {problem ? (
        <Gutter
          style={{ backgroundColor: tokens.color.surface.card, borderTopColor: tokens.color.surface.border }}
          className="border-t pt-3 pb-6"
        >
          <AutomationErrorNotice message={problem.message} hint={problem.recoveryHint} blame={problem.blame} />
        </Gutter>
      ) : null}
    </SafeAreaView>
  );
}
