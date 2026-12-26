import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { UnifiedContentItem } from '@/types/creator';
import { HEALTH_STATUS_LABEL } from '@/lib/creator/health';
import { analyticsRouteFor } from '@/lib/creator/editor-route';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';
import { Card } from '@/components/Card';

interface InsightCardProps {
  item: UnifiedContentItem | null;
  visible: boolean;
  onClose: () => void;
}

/** Colour for a status, so 44% is not drawn in the green that means healthy. */
const STATUS_TEXT: Record<string, string> = {
  healthy: 'text-success-default',
  needs_attention: 'text-warning-default',
  expiring_soon: 'text-warning-default',
  action_required: 'text-error-default',
};

/**
 * One item's sheet in the Creator Studio workspace.
 *
 * It said only some of what it showed until 3 Nov 2026 (Android UAT): "↑ 18% vs
 * last week" and "High audience intent" were fixed text, the conversion rate
 * was `|| '84%'` on a field nothing sets, and each type panel swapped a real
 * 0 for a figure (`|| 89` helpful votes, `|| 7` applications). The views,
 * saves and messages it showed were the workspace's placeholder zeros for most
 * kinds of item. The sheet now opens the item's own analytics for those,
 * states the facts the item carries, and names its health in words.
 */
export const InsightCard: React.FC<InsightCardProps> = ({ item, visible, onClose }) => {
  if (!item) return null;

  const analytics = analyticsRouteFor(item);
  const status = item.healthStatus ? HEALTH_STATUS_LABEL[item.healthStatus] : null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`${item.contentType} Analytics`}
      subtitle={item.title}
      height="85%"
      scrollable={false}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
        {/* Where the real figures are: views, enquiries and saves, compared
            with the period before, on the item's own analytics screen. */}
        <View className="flex-row gap-2.5 mb-6">
          {analytics ? (
            <Card
              variant="inset"
              padding="sm"
              className="flex-1"
              accessibilityRole="button"
              onPress={() => {
                onClose();
                router.push(analytics as never);
              }}
            >
              <Text className="text-xs font-bold text-content-primary">See full analytics</Text>
              <Text className="text-[11px] text-content-muted font-semibold mt-0.5">Views, enquiries and saves</Text>
            </Card>
          ) : null}

          <Card
            variant="inset"
            padding="sm"
            className="flex-1"
            accessibilityRole="button"
            onPress={() => {
              onClose();
              router.push({
                pathname: '/(tabs)/messages',
                params: { category: item.contentType },
              });
            }}
          >
            <Text className="text-xs font-bold text-content-primary">Messages →</Text>
            <Text className="text-[11px] text-content-muted font-semibold mt-0.5">Enquiries about this item</Text>
          </Card>
        </View>

        {/* What the item itself carries. A row with nothing to say is left out. */}
        {item.contentType === 'Marketplace' && item.price ? (
          <Fact label={item.isBuyingRequest ? 'Budget' : 'Asking price'} value={item.price} />
        ) : null}
        {item.contentType === 'Housing' && item.price ? (
          <Fact label="Listed rent" value={item.price} />
        ) : null}
        {item.contentType === 'Job' && item.salaryRange ? (
          <Fact label="Salary range" value={item.salaryRange} />
        ) : null}
        {item.contentType === 'Guide' && typeof item.helpfulVotes === 'number' ? (
          <Fact label="Helpful votes" value={String(item.helpfulVotes)} />
        ) : null}

        {/* Health Score Panel */}
        {typeof item.healthScore === 'number' && status ? (
          <Card variant="inset" className="mb-4 mt-2">
            <Text className="text-xs font-bold text-content-primary uppercase tracking-wider mb-1">Content health</Text>
            <Text className={`text-xs font-bold ${STATUS_TEXT[item.healthStatus ?? ''] ?? 'text-content-secondary'}`}>
              {item.healthScore}% · {status}
            </Text>
            {(item.healthRecommendations ?? []).map((rec) => (
              <View key={rec.id} className="mt-2.5">
                <View className="flex-row items-center gap-1">
                  <Icon name="bulb-outline" size="xs" tone="strong" />
                  <Text className="flex-shrink text-xs font-bold text-content-strong">{rec.title}</Text>
                </View>
                {rec.description ? (
                  <Text className="text-[11px] text-content-muted mt-0.5">{rec.description}</Text>
                ) : null}
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
    </Sheet>
  );
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between items-center py-2.5 border-b border-faint">
      <Text className="text-xs text-content-secondary font-semibold">{label}</Text>
      <Text className="text-xs font-bold text-content-primary">{value}</Text>
    </View>
  );
}
