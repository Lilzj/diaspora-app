import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useContentManagementStore } from '@/store/content-management';
import { UnifiedContentItem } from '@/types/creator';
import Svg, { Circle } from 'react-native-svg';
import { useSchemeColours } from '@/design-system';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ListLoading } from '@/components/ListState';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';
import { Card } from '@/components/Card';

interface ContentHealthCenterModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectAction: (item: UnifiedContentItem, actionType: string) => void;
}

export const ContentHealthCenterModal: React.FC<ContentHealthCenterModalProps> = ({
  visible,
  onClose,
  onSelectAction,
}) => {
  const { items, getHealthStats, isLoading, isUnavailable, unavailableReason, coverageNote, loadContent } =
    useContentManagementStore();
  const colours = useSchemeColours();
  const stats = getHealthStats();

  const unhealthyItems = items.filter((i) => i.healthStatus !== 'healthy');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Content Health Center"
      subtitle="Quality and freshness checks"
      height="88%"
      scrollable={false}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
        {/*
          ── Nothing to audit ────────────────────────────────────────────

          This branch matters more than a normal empty state because of what
          the panels below say when the list is empty: an overall score of
          100% captioned "Excellent! Your content is active, verified, and
          highly trusted", four zeroed status categories, and a green "All
          Content is Healthy!" A quality report is exactly the screen a
          member would trust over their own memory, so it must never grade
          a set it could not read.

          It used to say "Diaspora cannot audit your content yet": no route
          served a creator's own items. Four do now, and the store reads
          them, so an empty list is one of three things, said as the
          workspace says them (11 Dec 2026): still reading; nothing
          answered (an alert, with Try again); or nothing published, with
          the store's note on any list it could not read or was refused.
        */}
        {items.length === 0 && isLoading ? (
          <ListLoading label="Reading what you have published" />
        ) : items.length === 0 ? (
          <EmptyState
            alert={isUnavailable}
            icon={isUnavailable ? 'cloud-offline-outline' : 'color-palette-outline'}
            title={isUnavailable ? 'Your content could not be loaded' : 'Nothing published yet'}
            message={
              isUnavailable
                ? unavailableReason
                : [
                    'Guides, marketplace items, housing listings and events you publish are checked here.',
                    coverageNote,
                  ]
                    .filter(Boolean)
                    .join(' ')
            }
            actions={[isUnavailable && { label: 'Try again', onPress: loadContent }]}
          />
        ) : (
        <>
        {/* Overall Score Banner. A card, not the inverted surface, which is
            near-white in dark mode (Android UAT, 3 Nov 2026). */}
        <Card variant="inset" padding="lg" className="mb-6 flex-row items-center justify-between">
          <View className="flex-1 pr-4">
            <Text className="text-xs font-bold text-content-muted uppercase tracking-widest">Overall Health Score</Text>
            <Text className="text-2xl font-bold text-content-primary mt-1">{stats.overallScore}%</Text>
            <Text className="text-xs text-content-muted leading-relaxed mt-1">
              {stats.overallScore >= 85
                ? 'Excellent! Your content is active, verified, and highly trusted.'
                : 'Attention needed: Resolve flagged items to improve community trust.'}
            </Text>
          </View>

          {/* Gauge: a score, not progress or an action, so ink on the line grey, not amber (OD-2).
              Both follow the scheme; the fixed dark track would have hidden an ink arc in light mode. */}
          <Svg height="64" width="64" viewBox="0 0 36 36">
            <Circle cx="18" cy="18" r="16" fill="none" stroke={colours.line} strokeWidth="3.5" />
            <Circle
              cx="18"
              cy="18"
              r="16"
              fill="none"
              stroke={colours['content-primary']}
              strokeWidth="3.5"
              strokeDasharray="100"
              strokeDashoffset={100 - stats.overallScore}
              strokeLinecap="round"
              transform="rotate(-90 18 18)"
            />
          </Svg>
        </Card>

        {/* Health Status Breakdown */}
        <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">Status Categories</Text>
        <View className="flex-row flex-wrap gap-2.5 mb-6">
          <Card variant="inset" padding="sm" className="flex-1 min-w-[45%]">
            <View className="flex-row items-center gap-1">
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colours.success }} />
              <Text className="flex-shrink text-sm font-bold text-success-default">Healthy ({stats.healthy})</Text>
            </View>
            <Text className="text-[11px] text-content-muted mt-0.5">Active & receiving engagement</Text>
          </Card>

          <Card variant="inset" padding="sm" className="flex-1 min-w-[45%]">
            <View className="flex-row items-center gap-1">
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colours.warning }} />
              <Text className="flex-shrink text-sm font-bold text-warning-default">
                Needs Attention ({stats.needsAttention})
              </Text>
            </View>
            <Text className="text-[11px] text-content-muted mt-0.5">No messages in last 10 days</Text>
          </Card>

          <Card variant="inset" padding="sm" className="flex-1 min-w-[45%]">
            <View className="flex-row items-center gap-1">
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colours.warning }} />
              <Text className="flex-shrink text-sm font-bold text-warning-default">
                Expiring Soon ({stats.expiringSoon})
              </Text>
            </View>
            <Text className="text-[11px] text-content-muted mt-0.5">Event or listing nearing expiry</Text>
          </Card>

          <Card variant="inset" padding="sm" className="flex-1 min-w-[45%]">
            <View className="flex-row items-center gap-1">
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colours.error }} />
              <Text className="flex-shrink text-sm font-bold text-error-default">
                Action Required ({stats.actionRequired})
              </Text>
            </View>
            <Text className="text-[11px] text-content-muted mt-0.5">User report / status conflict</Text>
          </Card>
        </View>

        {/* Actionable Recommendations List */}
        <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">
          {/* Not "AI": the tips are the server's fixed rubric. */}
          Recommendations ({unhealthyItems.length} {unhealthyItems.length === 1 ? 'item' : 'items'})
        </Text>

        {unhealthyItems.map((item) => (
          <Card className="mb-3.5" key={item.id}>
            <View className="flex-row justify-between items-start mb-2">
              <Text className="text-xs font-bold text-content-primary flex-1 mr-2" numberOfLines={1}>
                {item.title}
              </Text>
              <Text className="text-[11px] font-bold text-content-muted">{item.healthScore}%</Text>
            </View>

            {(item.healthRecommendations ?? []).map((rec) => (
              <Card variant="inset" padding="sm" className="mt-2" key={rec.id}>
                <View className="flex-row items-center gap-1 mb-0.5">
                  <Icon name="bulb-outline" size="xs" tone="strong" />
                  <Text className="flex-shrink text-xs font-bold text-content-strong">{rec.title}</Text>
                </View>
                {rec.description ? (
                  <Text className="text-[11px] text-content-tertiary leading-relaxed mb-2">{rec.description}</Text>
                ) : null}
                {/* Outline: one per recommendation, so a primary put an amber fill on every
                    row (OD-2, VI-060). */}
                <Button
                  label={rec.actionText}
                  variant="outline"
                  icon="arrow-forward"
                  iconPosition="trailing"
                  onPress={() => {
                    onClose();
                    onSelectAction(item, rec.actionType);
                  }}
                  size="sm"
                  fullWidth={false}
                  className="self-start"
                />
              </Card>
            ))}
          </Card>
        ))}

        {unhealthyItems.length === 0 && (
          <EmptyState
            icon="sparkles-outline"
            title="All Content is Healthy!"
            message="No action required at this time."
          />
        )}
        </>
        )}
      </ScrollView>
    </Sheet>
  );
};
