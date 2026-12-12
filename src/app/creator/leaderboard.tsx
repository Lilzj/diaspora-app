// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Creator leaderboards (Frontend Phase 7, §32)
//
// §32: "Do not create authoritative ranking logic in frontend."
//
// Nothing is ranked here. The scope and the period go up, an ordered page comes
// back, and it is rendered in the order it arrived. The two things this screen
// insists on are both about honesty rather than ranking:
//
//   **The score is labelled.** A rank without a scoring rule is a number
//   somebody will argue with. `scoreLabel` and `periodLabel` are served and
//   always shown.
//
//   **The viewer's own position is always visible**, even when it falls off the
//   page — `viewerEntry` comes back separately for exactly that reason, and it
//   is pinned above the list rather than being something to scroll for.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Chip } from '@/components/Chip';
import { CreatorCard, CreatorScreen, LeaderboardHeader, LeaderboardRow } from '@/components/creator-economy';
import { ListState } from '@/components/ListState';
import { useCreatorLeaderboard } from '@/hooks/creator-economy';
import { trackCreatorEvent } from '@/lib/platform/creator-analytics';
import { Gutter } from '@/components/layout/gutter';

const SCOPES = [
  { key: 'top-creators', label: 'Top creators' },
  { key: 'top-contributors', label: 'Contributors' },
  { key: 'country', label: 'Your country' },
  { key: 'community', label: 'Your community' },
] as const;

const PERIODS = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'all', label: 'All time' },
] as const;

export default function CreatorLeaderboardScreen() {
  const { tokens } = useTheme();

  const [scope, setScope] = useState<string>('top-creators');
  const [period, setPeriod] = useState<string>('30d');
  const [isRefreshing, setRefreshing] = useState(false);

  const query = useCreatorLeaderboard({ scope, period });

  useEffect(() => {
    trackCreatorEvent('creator.leaderboard.viewed', { scope, period });
  }, [scope, period]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    void query.refetch();
    setRefreshing(false);
  }, [query]);

  const leaderboard = query.leaderboard;
  const viewer = leaderboard?.viewerEntry;

  return (
    <CreatorScreen
      title="Leaderboards"
      subtitle="Where you stand"
      availability={{ gapKey: 'leaderboards', isEnabled: query.isEnabled }}
      load={{
        isLoading: query.isLoading,
        error: query.error,
        onRetry: query.refetch,
        onRefresh: handleRefresh,
        isRefreshing,
      }}
      sticky={
        <Gutter
          style={{
            backgroundColor: tokens.color.surface.card,
            borderBottomColor: tokens.color.border.default,
          }}
          className="border-b py-3"
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingRight: 16, paddingBottom: 8 }}
          >
            {SCOPES.map((item) => (
              <Chip
                key={item.key}
                label={item.label}
                size="sm"
                accessibilityLabel={`${item.label} leaderboard`}
                selected={scope === item.key}
                onPress={() => setScope(item.key)}
                className="mr-2"
              />
            ))}
          </ScrollView>

          <View className="flex-row">
            {PERIODS.map((item) => {
              const isActive = period === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`Ranked over ${item.label}`}
                  onPress={() => setPeriod(item.key)}
                  className="mr-4"
                >
                  <Text
                    style={{
                      color: isActive ? tokens.color.text.primary : tokens.color.text.placeholder,
                    }}
                    className="text-[11px] font-bold uppercase tracking-wider"
                  >
                    {item.label}
                  </Text>
                  {/* The active period is underlined in the selection colour, never amber (OD-7). */}
                  {isActive ? (
                    <View
                      style={{ backgroundColor: tokens.color.selection.indicator }}
                      className="h-0.5 rounded-full mt-1"
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </Gutter>
      }
    >
      <Gutter className="pt-5">
        {/* The first read and its failure are the shell's to draw (`load`); the list draws its empty. */}
        <ListState
          isEmpty={!leaderboard || leaderboard.entries.length === 0}
          empty={{
            icon: 'podium-outline',
            title: 'No ranking yet',
            message: 'Diaspora has not published a ranking for this scope and period.',
          }}
        >
          {leaderboard ? (
            <>
              <LeaderboardHeader leaderboard={leaderboard} />

              {/* The viewer's position, pinned. Always visible, even when off-page. */}
              {viewer ? (
                <View
                  style={{ backgroundColor: tokens.color.neutral[100] }}
                  className="rounded-2xl p-3.5 mb-4"
                  accessible
                  accessibilityLabel={`Your position: rank ${viewer.rank} with ${viewer.score.toLocaleString()} ${leaderboard.scoreLabel.toLowerCase()}.`}
                >
                  <Text
                    style={{ color: tokens.color.text.secondary }}
                    className="text-[11px] font-bold uppercase tracking-widest mb-1"
                  >
                    Where you are
                  </Text>
                  <View className="flex-row items-baseline">
                    <Text
                      style={{ color: tokens.color.text.primary, fontVariant: ['tabular-nums'] }}
                      className="text-2xl font-bold"
                    >
                      #{viewer.rank}
                    </Text>
                    <Text
                      style={{ color: tokens.color.text.secondary }}
                      className="text-[12px] font-bold ml-2"
                    >
                      {viewer.score.toLocaleString()} {leaderboard.scoreLabel.toLowerCase()}
                    </Text>
                  </View>
                </View>
              ) : null}

              <CreatorCard padded={false}>
                <View className="px-2 py-1">
                  {leaderboard.entries.map((entry) => (
                    <LeaderboardRow
                      key={entry.creatorId}
                      entry={entry}
                      scoreLabel={leaderboard.scoreLabel}
                      isViewer={entry.creatorId === viewer?.creatorId}
                    />
                  ))}
                </View>
              </CreatorCard>
            </>
          ) : null}
        </ListState>

        <Text
          style={{ color: tokens.color.text.disabled }}
          className="text-[11px] font-semibold text-center mt-4 mb-4 leading-relaxed"
        >
          Diaspora produces this ranking. Nothing here is ordered on your phone.
        </Text>
      </Gutter>
    </CreatorScreen>
  );
}
