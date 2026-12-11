import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useSchemeColours } from '@/design-system';
import { HealthStatusLevel } from '@/types/creator';
import { Card } from '@/components/Card';

interface ContentHealthBadgeProps {
  /**
   * Both optional, because **nothing on the platform computes content health.**
   *
   * Every score this badge has ever drawn came from `mocks/creator-data.ts`. The
   * real workspace fan-out returns rows with no score at all, and the honest
   * rendering of "no score" is a badge that says so — not a 0% in rose, which
   * reads as "your listing is failing".
   */
  score?: number;
  status?: HealthStatusLevel;
  recommendationCount?: number;
  onPress?: () => void;
  showDetails?: boolean;
}

export const ContentHealthBadge: React.FC<ContentHealthBadgeProps> = ({
  score,
  status,
  recommendationCount = 0,
  onPress,
  showDetails = true,
}) => {
  const colours = useSchemeColours();
  const getStatusConfig = (level: HealthStatusLevel) => {
    switch (level) {
      case 'healthy':
        return {
          dot: 'success' as const,
          label: 'Healthy',
          bg: 'bg-surface-muted border-subtle',
          text: 'text-success-default',
          badgeText: 'text-success-default bg-surface-muted',
        };
      case 'needs_attention':
        return {
          dot: 'warning' as const,
          label: 'Needs Attention',
          bg: 'bg-surface-muted border-subtle',
          text: 'text-warning-default',
          badgeText: 'text-warning-default bg-surface-muted',
        };
      case 'expiring_soon':
        return {
          dot: 'warning' as const,
          label: 'Expiring Soon',
          bg: 'bg-surface-muted border-subtle',
          text: 'text-warning-default',
          badgeText: 'text-warning-default bg-surface-muted',
        };
      case 'action_required':
        return {
          dot: 'error' as const,
          label: 'Action Required',
          bg: 'bg-surface-muted border-subtle',
          text: 'text-error-default',
          badgeText: 'text-error-default bg-surface-muted',
        };
    }
  };

  // Not measured is a state, not a zero. Rendered in the neutral palette so it
  // does not read as a verdict, and it is not pressable: there is no health
  // detail to open.
  if (status === undefined || score === undefined) {
    return (
      <Card
        variant="inset"
        padding="none"
        className="flex-row items-center px-2.5 py-1"
        accessible
        accessibilityRole="text"
        accessibilityLabel="Content health is not measured on this platform."
      >
        <Text className="text-[11px] font-bold text-content-tertiary uppercase tracking-tight">
          Health not measured
        </Text>
      </Card>
    );
  }

  const config = getStatusConfig(status);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className={`flex-row items-center border rounded-xl px-2.5 py-1 ${config.bg}`}
    >
      <View
        className="mr-1"
        style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colours[config.dot] }}
      />
      <Text className={`text-[11px] font-bold ${config.text} uppercase tracking-tight`}>
        {config.label}
      </Text>
      {/* The colour goes on the Text: a View's text class does not reach the
          Text inside it, so the score was the default black, invisible on a
          dark card (Android UAT, 3 Nov 2026). */}
      <View className="ml-1.5 px-1.5 rounded-full bg-surface-card">
        <Text className={`text-[11px] font-bold ${config.text}`}>{score}%</Text>
      </View>
      {/* Tips, not "AI tips": they come from the server's fixed rubric. */}
      {recommendationCount > 0 && showDetails && (
        <View className="ml-1.5 bg-surface-inverse px-1.5 rounded-full">
          <Text className="text-[11px] font-bold text-content-inverse">
            {recommendationCount} {recommendationCount === 1 ? 'tip' : 'tips'}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};
