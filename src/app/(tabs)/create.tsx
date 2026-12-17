import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { FeatureGate } from '@/components/FeatureGate';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Card } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';
import { useScreenGutter } from '@/components/layout/gutter';

/**
 * One kind of post. Its icon is the one the rest of the app gives that kind
 * (a conversation about it, My listings, a community's sections), so the job a
 * member posts here wears the same icon everywhere after.
 */
interface CreateOption {
  id: string;
  title: string;
  desc: string;
  value: string;
  badge: string;
  route: string;
  icon: IconName;
}

/**
 * Each option used to draw its own two-colour gradient icon, in six hues that
 * no palette role named, and an amber category label (VI-037). They are
 * Ionicons in `ListRow`'s neutral tile now, the one icon treatment of a menu,
 * and the label is neutral: amber is for one primary action, and the cards of
 * this menu are its actions (OD-2).
 */
const OPTIONS: CreateOption[] = [
  {
    id: 'listing',
    title: 'Provider Listing',
    desc: 'Add a new business, professional, or service.',
    value: 'Supports diaspora-owned shops and helps the community discover trusted service providers.',
    badge: 'DIRECTORY',
    route: '/post',
    icon: 'storefront-outline',
  },
  {
    id: 'guide',
    title: 'Community Guide',
    desc: 'Share your knowledge in a long-form article.',
    value: 'Helps newcomers settle in seamlessly with visa, housing, transit, and local culture guides.',
    badge: 'EVERGREEN',
    route: '/guide/create',
    icon: 'book-outline',
  },
  {
    id: 'update',
    title: 'Community Update',
    desc: 'Post a quick, time-sensitive warning or alert.',
    value: 'Keeps the neighborhood safe and informed on traffic, police checkpoints, or price changes.',
    badge: 'REAL-TIME',
    route: '/update/create',
    icon: 'megaphone-outline',
  },
  {
    id: 'job',
    title: 'Jobs & Opportunities',
    desc: 'Post an employment option, temporary gig, or shift.',
    value: 'Helps community members discover nearby work, gigs, and opportunities to support themselves.',
    badge: 'WORK & GIGS',
    route: '/job/create',
    icon: 'briefcase-outline',
  },
  {
    id: 'housing',
    title: 'Homes & Housing',
    desc: 'List an apartment, studio, shared room, or roommate search.',
    value: 'Helps newcomers and community members find safe, trusted accommodation near key spots.',
    badge: 'ACCOMMODATION',
    route: '/housing/create',
    icon: 'home-outline',
  },
  {
    id: 'marketplace',
    title: 'Buy & Sell',
    desc: 'Sell, swap, wanted request, or give away items locally.',
    value: 'Enables members to exchange goods safely, support local commerce, and reduce waste.',
    badge: 'MARKETPLACE',
    route: '/marketplace/create',
    icon: 'bag-handle-outline',
  },
  {
    id: 'community-event',
    title: 'Community Event',
    desc: 'Publish local events, cultural festivals, or conferences.',
    value: 'Brings community members together for shared cultural and networking experiences.',
    badge: 'SOCIAL & LIFE',
    route: '/community-life/event/create',
    icon: 'calendar-outline',
  },
  {
    id: 'community-org',
    title: 'Community Organization Hub',
    desc: 'Register a church, mosque, professional or student union.',
    value: 'Gives your organization a real presence, lets members follow updates, and links local guides.',
    badge: 'COMMUNITY HUB',
    route: '/community-life/org/create',
    icon: 'business-outline',
  },
];

export default function CreateSelectorScreen() {
  const gutter = useScreenGutter();
  // Under the tab bar, which is in the layout flow and reserves the safe
  // area itself, so this is the breathing room above it.
  const bottomInset = useBottomInset({ chrome: 'tab-bar' });

  return (
    <FeatureGate featureName="Creation Hub">
      <View className="flex-1 bg-surface-background">
      <ScreenHeader
        variant="large"
        title="Create post"
        subtitle="What would you like to contribute to the diaspora community today?"
        showBack={false}
      />
      <ScrollView className="flex-1 mt-2" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        {OPTIONS.map((opt) => (
          <Card
            padding="lg"
            className="flex-row items-start mb-5"
            key={opt.id}
            onPress={() => router.push(opt.route as never)}
          >
            <View className="w-10 h-10 rounded-md bg-surface-muted items-center justify-center mr-4">
              <Icon name={opt.icon} size="sm" tone="secondary" />
            </View>

            <View className="flex-1">
              <View className="flex-row items-center mb-1">
                <Text className="text-[11px] font-bold text-content-secondary tracking-wider mr-2 bg-surface-muted px-2 py-0.5 rounded-xs">
                  {opt.badge}
                </Text>
              </View>
              <Text className="text-base font-bold text-content-primary leading-snug">{opt.title}</Text>
              <Text className="text-sm text-content-tertiary mt-1 leading-relaxed">{opt.desc}</Text>

              {/* Value proposition to the community */}
              <View className="mt-3.5 pt-2.5 border-t border-faint">
                <Text className="text-xs text-content-muted font-medium italic leading-relaxed">
                  Value: {opt.value}
                </Text>
              </View>
            </View>
          </Card>
        ))}
        <View className="h-8" />
      </ScrollView>
      </View>
    </FeatureGate>
  );
}
