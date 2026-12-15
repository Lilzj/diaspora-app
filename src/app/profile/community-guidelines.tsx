import React from 'react';
import { View, Text } from 'react-native';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';

export default function CommunityGuidelinesScreen() {
  const gutter = useScreenGutter();
  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Community Guidelines" />

      <ScrollEndScrollView className="flex-1 py-6" showsVerticalScrollIndicator={false} activeTab="profile"
        contentContainerStyle={{ paddingHorizontal: gutter }}>
        
        {/* Core Premise */}
        <Card padding="lg" className="mb-4">
          {/* Section labels are neutral: amber is for the one primary action and progress (OD-2). */}
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2">Our Foundation</Text>
          <Text className="text-xl font-bold text-content-primary tracking-tight mb-3">Community-First Trust</Text>
          <Text className="text-xs text-content-tertiary leading-relaxed">
            Diaspora is a private, trusted environment for individuals living outside their country of origin. We are not a general-purpose social network. Every interaction here should support fellow expats and maintain local safety.
          </Text>
        </Card>

        {/* Quality Guidelines Sections */}
        <Card padding="lg" className="mb-4 gap-4">
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-1">Publishing Standards</Text>

          <View className="border-b border-faint pb-3">
            <Text className="text-xs font-bold text-content-strong mb-1">1. Guide Quality Standards</Text>
            <Text className="text-[11px] text-content-muted leading-relaxed">
              Guides must contain accurate, up-to-date, and actionable steps (e.g. visa processing, housing guides). We review and flag low-quality outline blocks, ads, or copy-pasted articles.
            </Text>
          </View>

          <View className="border-b border-faint pb-3">
            <Text className="text-xs font-bold text-content-strong mb-1">2. Marketplace Directories</Text>
            <Text className="text-[11px] text-content-muted leading-relaxed">
              Only post physical items or verified local services. Listings with duplicate stock imagery, hidden pricing, or false locations are instantly flagged for fraud review.
            </Text>
          </View>

          <View className="border-b border-faint pb-3">
            <Text className="text-xs font-bold text-content-strong mb-1">3. Jobs & Housing Listings</Text>
            <Text className="text-[11px] text-content-muted leading-relaxed">
              Postings must feature clear terms, accurate salaries/rents, and verified contact points. Impersonation of landlords or employers leads to permanent account suspension.
            </Text>
          </View>

          <View>
            <Text className="text-xs font-bold text-content-strong mb-1">4. Comment & Feedback Policy</Text>
            <Text className="text-[11px] text-content-muted leading-relaxed">
              Comments must remain respectful. Spamming, advertising, harassment, or spreading false information in reviews will degrade your trust rating and suspend comments capability.
            </Text>
          </View>
        </Card>

        {/* Scam & Spam Protections */}
        <Card variant="inset" padding="lg" className="mb-4">
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2">Scam Prevention Rules</Text>
          <Text className="text-xs text-content-secondary leading-relaxed mb-3">
            To prevent fraud, Diaspora runs automated checking processes:
          </Text>
          <View className="gap-2 pl-2">
            <Text className="text-[11px] text-content-tertiary">• Never pay deposits for rooms before physical viewings.</Text>
            <Text className="text-[11px] text-content-tertiary">• Always hire local providers with Verified badges.</Text>
            <Text className="text-[11px] text-content-tertiary">• Reuse of cover photos across different listings will trigger fraud flags.</Text>
          </View>
        </Card>

        {/* Consequences of Violations */}
        <Card padding="lg" className="mb-10">
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2">Policy Enforcement</Text>
          <Text className="text-sm font-bold text-content-primary mb-3">Consequences of Violations</Text>
          
          <View className="gap-3">
            <View className="flex-row items-start gap-2">
              <Icon name="warning-outline" size="xs" tone="warning" />
              <View className="flex-1">
                <Text className="text-xs font-bold text-content-strong">Warning</Text>
                <Text className="text-[11px] text-content-muted">First-time light violations trigger a warning and degrade reputation scores.</Text>
              </View>
            </View>

            <View className="flex-row items-start gap-2 border-t border-faint pt-2.5">
              <Icon name="ban-outline" size="xs" tone="error" />
              <View className="flex-1">
                <Text className="text-xs font-bold text-content-strong">Restricted Standing</Text>
                <Text className="text-[11px] text-content-muted">Repeated warnings restrict publishing and comment actions while permitting profile reading.</Text>
              </View>
            </View>

            <View className="flex-row items-start gap-2 border-t border-faint pt-2.5">
              <Icon name="alert-circle" size="xs" tone="error" />
              <View className="flex-1">
                <Text className="text-xs font-bold text-content-strong">Suspension</Text>
                <Text className="text-[11px] text-content-muted">Severe violations (identity theft, fraud, spam scams) lead to permanent account suspension.</Text>
              </View>
            </View>
          </View>
        </Card>

        <View className="h-24" />
      </ScrollEndScrollView>
    </View>
  );
}
