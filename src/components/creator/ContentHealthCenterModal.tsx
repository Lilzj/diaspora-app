import React from 'react';
import { View, Text, Modal, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useContentManagementStore } from '@/store/content-management';
import { UnifiedContentItem } from '@/types/creator';
import Svg, { Circle } from 'react-native-svg';
import { palettes } from '@/design-system/tokens';
import { Button } from '@/components/Button';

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
  const insets = useSafeAreaInsets();
  const { items, getHealthStats } = useContentManagementStore();
  const stats = getHealthStats();

  const unhealthyItems = items.filter((i) => i.healthStatus !== 'healthy');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <TouchableOpacity activeOpacity={1} onPress={onClose} className="flex-1 bg-black/60 justify-end">
        <TouchableOpacity
          activeOpacity={1}
          style={{ paddingBottom: Math.max(insets.bottom + 16, 28) }}
          className="bg-surface-card rounded-t-3xl p-6 max-h-[88%]"
        >
          {/* Drag Handle Indicator */}
          <View className="w-12 h-1.5 bg-subtle rounded-full self-center mb-3" />

          {/* Header */}
          <View className="flex-row justify-between items-center pb-4 border-b border-faint mb-4">
            <View>
              <Text className="text-base font-bold text-content-primary tracking-tight">Content Health Center</Text>
              <Text className="text-xs text-content-muted">Quality and freshness checks</Text>
            </View>
            <TouchableOpacity onPress={onClose} className="bg-surface-muted p-2 rounded-full">
              <Text className="text-xs font-bold text-content-tertiary">✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
            {/*
              ── Nothing to audit ────────────────────────────────────────────

              `store/content-management` used to open seeded from
              `mockCreatorContent`, so this sheet always had seven items to
              grade and every member saw the same audit of the same fabricated
              listings. The fixture is gone — no route lists a creator's own
              content — and an audit with no subject cannot report a result.

              This branch matters more than a normal empty state because of what
              the panels below say when the list is empty: an overall score of
              100% captioned "Excellent! Your content is active, verified, and
              highly trusted", four zeroed status categories, and a green "All
              Content is Healthy!" A quality report is exactly the screen a
              member would trust over their own memory, so it must never grade
              a set it could not read.
            */}
            {items.length === 0 ? (
              <View className="bg-surface-background border border-subtle rounded-2xl p-5">
                <Text className="text-sm font-bold text-content-primary mb-2">
                  Diaspora cannot audit your content yet
                </Text>
                <Text className="text-xs text-content-secondary leading-relaxed">
                  No route serves a creator’s own published items, so there is nothing here to assess. This is
                  not a clean bill of health and not an empty portfolio — it is a check that could not be run.
                </Text>
              </View>
            ) : (
            <>
            {/* Overall Score Banner. A card, not the inverted surface, which is
                near-white in dark mode (Android UAT, 3 Nov 2026). */}
            <View className="bg-surface-muted rounded-3xl p-5 mb-6 flex-row items-center justify-between border border-subtle">
              <View className="flex-1 pr-4">
                <Text className="text-xs font-bold text-primary-500 uppercase tracking-widest">Overall Health Score</Text>
                <Text className="text-2xl font-bold text-content-primary mt-1">{stats.overallScore}%</Text>
                <Text className="text-xs text-content-muted leading-relaxed mt-1">
                  {stats.overallScore >= 85
                    ? 'Excellent! Your content is active, verified, and highly trusted.'
                    : 'Attention needed: Resolve flagged items to improve community trust.'}
                </Text>
              </View>

              {/* Gauge */}
              <Svg height="64" width="64" viewBox="0 0 36 36">
                <Circle cx="18" cy="18" r="16" fill="none" stroke={palettes.neutral[700]} strokeWidth="3.5" />
                <Circle
                  cx="18"
                  cy="18"
                  r="16"
                  fill="none"
                  stroke={palettes.primary[500]}
                  strokeWidth="3.5"
                  strokeDasharray="100"
                  strokeDashoffset={100 - stats.overallScore}
                  strokeLinecap="round"
                  transform="rotate(-90 18 18)"
                />
              </Svg>
            </View>

            {/* Health Status Breakdown */}
            <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">Status Categories</Text>
            <View className="flex-row flex-wrap gap-2.5 mb-6">
              <View className="bg-surface-muted border border-subtle p-3 rounded-2xl flex-1 min-w-[45%]">
                <Text className="text-sm font-bold text-success-default">🟢 Healthy ({stats.healthy})</Text>
                <Text className="text-[11px] text-content-muted mt-0.5">Active & receiving engagement</Text>
              </View>

              <View className="bg-surface-muted border border-subtle p-3 rounded-2xl flex-1 min-w-[45%]">
                <Text className="text-sm font-bold text-warning-default">🟡 Needs Attention ({stats.needsAttention})</Text>
                <Text className="text-[11px] text-content-muted mt-0.5">No messages in last 10 days</Text>
              </View>

              <View className="bg-surface-muted border border-subtle p-3 rounded-2xl flex-1 min-w-[45%]">
                <Text className="text-sm font-bold text-warning-default">🟠 Expiring Soon ({stats.expiringSoon})</Text>
                <Text className="text-[11px] text-content-muted mt-0.5">Event or listing nearing expiry</Text>
              </View>

              <View className="bg-surface-muted border border-subtle p-3 rounded-2xl flex-1 min-w-[45%]">
                <Text className="text-sm font-bold text-error-default">🔴 Action Required ({stats.actionRequired})</Text>
                <Text className="text-[11px] text-content-muted mt-0.5">User report / status conflict</Text>
              </View>
            </View>

            {/* Actionable Recommendations List */}
            <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">
              {/* Not "AI": the tips are the server's fixed rubric. */}
              Recommendations ({unhealthyItems.length} {unhealthyItems.length === 1 ? 'item' : 'items'})
            </Text>

            {unhealthyItems.map((item) => (
              <View key={item.id} className="bg-surface-card border border-subtle rounded-2xl p-4 mb-3.5 shadow-sm">
                <View className="flex-row justify-between items-start mb-2">
                  <Text className="text-xs font-bold text-content-primary flex-1 mr-2" numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text className="text-[11px] font-bold text-primary-500">{item.healthScore}%</Text>
                </View>

                {(item.healthRecommendations ?? []).map((rec) => (
                  <View key={rec.id} className="bg-surface-background border border-faint rounded-xl p-3 mt-2">
                    <Text className="text-xs font-bold text-content-strong mb-0.5">💡 {rec.title}</Text>
                    {rec.description ? (
                      <Text className="text-[11px] text-content-tertiary leading-relaxed mb-2">{rec.description}</Text>
                    ) : null}
                    <Button
                      label={rec.actionText}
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
                  </View>
                ))}
              </View>
            ))}

            {unhealthyItems.length === 0 && (
              <View className="items-center py-8 bg-surface-background rounded-2xl border border-subtle">
                <Text className="text-3xl mb-2">🎉</Text>
                <Text className="text-xs font-bold text-content-strong">All Content is Healthy!</Text>
                <Text className="text-[11px] text-content-faint mt-1">No action required at this time.</Text>
              </View>
            )}
            </>
            )}
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};
