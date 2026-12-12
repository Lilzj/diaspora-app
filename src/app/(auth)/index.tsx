import React, { useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Icon, type IconName } from '@/components/Icon';
import { Button } from '@/components/Button';
import { BrandMark } from '@/components/brand/BrandMark';
import { FocusedStatusBar } from '@/components/layout/FocusedStatusBar';
import { useAuthStore } from '@/store/auth';
import { fixedColours, palettes, statusColours } from '@/design-system/tokens';
import { Gutter } from '@/components/layout/gutter';

// --- Feature Column Item ---
interface FeatureColumnProps {
  name: string;
  subtext: string;
  icon: IconName;
  iconBg: string;
}

const FeatureColumn = ({ name, subtext, icon, iconBg }: FeatureColumnProps) => (
  <View className="flex-1 items-center px-1">
    {/* A neutral pill in both schemes: the pale tints it had stayed pale in
        dark mode, and the name on them disappeared (Android UAT, 3 Nov 2026). */}
    <View className="flex-row items-center bg-surface-muted border border-subtle px-3 py-2 rounded-full">
      <View
        style={{ backgroundColor: iconBg }}
        className="w-6 h-6 rounded-full items-center justify-center mr-2"
      >
        <Icon name={icon} size="xs" color={fixedColours.white} />
      </View>
      <Text className="text-sm font-bold text-content-strong">{name}</Text>
    </View>
    <Text className="text-[11px] text-content-muted text-center mt-2 leading-tight px-1">
      {subtext}
    </Text>
  </View>
);

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const signOutReason = useAuthStore((state) => state.signOutReason);

  // A member the app signed out for inactivity is a returning member, not a
  // newcomer: straight to Sign in, where the reason is explained. Seen on an
  // emulator (13 Oct 2026): they landed here, with no word of why.
  useEffect(() => {
    if (signOutReason === 'inactivity') router.replace('/(auth)/login');
  }, [signOutReason]);

  const handleGetStarted = () => {
    router.push('/(auth)/register');
  };

  return (
    <View className="flex-1 bg-[#050B18]">
      <FocusedStatusBar style="light" />

      <ScrollView
        className="flex-1 bg-surface-card"
        contentContainerStyle={{ 
          flexGrow: 1, 
          paddingBottom: Math.max(insets.bottom, 16) 
        }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ===== DARK TOP SECTION: Globe Hero Image ===== */}
        <View style={{ height: 220, overflow: 'hidden' }} className="bg-[#050B18]">
          {/* JPEG at quality 88: the same picture at a fifth of the PNG's 1.6 MB,
              which took two to three seconds to appear (visual audit VI-012). */}
          <Image
            source={require('../../../assets/globe-hero.jpg')}
            style={{ width: '112%', height: 280, marginTop: -20, alignSelf: 'center' }}
            contentFit="cover"
            transition={300}
          />
        </View>

        {/* ===== WHITE BOTTOM SECTION: Card Content ===== */}
        <Gutter style={{ marginTop: -50, zIndex: 10 }} className="bg-surface-card rounded-t-[32px] pt-6 pb-6 relative flex-1 justify-between">

          {/* Upper Card Content */}
          <View className="w-full items-center">
            {/* The mark with a real alpha channel, on its white disc (VI-002). The
                old 1536 × 1024 logo carried a painted-in checkerboard and was
                1.2 MB for a 95-pixel badge, which is why it arrived late (VI-012). */}
            <View className="items-center mb-3">
              <BrandMark size={96} bordered />
            </View>

            {/* Title */}
            <Text className="text-2xl font-bold text-content-primary tracking-tight text-center">
              Diaspora
            </Text>

            {/* Tagline */}
            <Text style={{ marginTop: 6 }} className="text-base font-bold text-content-strong text-center leading-snug">
              Your community abroad, all in one place
            </Text>

            {/* Description */}
            <Text style={{ marginTop: 8 }} className="text-xs text-content-muted text-center leading-relaxed max-w-[300px] mx-auto">
              Find trusted services, jobs, homes, local guides and opportunities from people who understand your journey.
            </Text>

            {/* Feature Columns */}
            <View style={{ marginTop: 24 }} className="flex-row justify-between">
              <FeatureColumn
                name="Services"
                subtext="Access essential expat services"
                icon="construct"
                iconBg={palettes.primary[500]}
              />
              <FeatureColumn
                name="Jobs"
                subtext="Discover global career opportunities"
                icon="briefcase"
                iconBg={palettes.secondary[500]}
              />
              <FeatureColumn
                name="Housing"
                subtext="Find a home abroad"
                icon="home"
                iconBg={statusColours.info.solid}
              />
            </View>

            {/* Trust and Scale Metrics Callout */}
            <View style={{ marginTop: 32 }} className="w-full bg-surface-background/70 border border-faint rounded-3xl p-4 flex-row justify-around items-center">
              <View className="items-center">
                <Text className="text-lg font-bold text-primary-500">50+</Text>
                <Text className="text-[11px] font-bold text-content-muted uppercase tracking-wider mt-0.5">Countries</Text>
              </View>
              <View className="w-px h-8 bg-subtle" />
              <View className="items-center">
                <Text className="text-lg font-bold text-success-default">10k+</Text>
                <Text className="text-[11px] font-bold text-content-muted uppercase tracking-wider mt-0.5">Expats</Text>
              </View>
              <View className="w-px h-8 bg-subtle" />
              <View className="items-center">
                <Text className="text-lg font-bold text-info-default">200+</Text>
                <Text className="text-[11px] font-bold text-content-muted uppercase tracking-wider mt-0.5">Local Guides</Text>
              </View>
            </View>
          </View>

          {/* Lower Card Content */}
          <View style={{ marginTop: 20 }} className="w-full">
            {/* CTA Buttons */}
            <View className="flex-col">
              <Button
                label="Join Your Community"
                variant="primary"
                size="lg"
                onPress={handleGetStarted}
                style={{
                  shadowColor: palettes.primary[500],
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 8,
                  elevation: 4,
                }}
              />

              {/* Already have an account link */}
              <TouchableOpacity
                onPress={() => router.push('/(auth)/login')}
                style={{ marginTop: 12 }}
                className="py-2 items-center active:opacity-75"
              >
                <Text className="text-sm text-content-muted font-medium">
                  Already have an account? <Text className="font-bold text-primary-500">Sign in</Text>
                </Text>
              </TouchableOpacity>
            </View>

            {/* Social Proof */}
            <Text style={{ marginTop: 18 }} className="text-center text-[11px] font-semibold text-content-faint">
              Private community for people living abroad  ·  Trusted by thousands
            </Text>
          </View>
        </Gutter>
      </ScrollView>
    </View>
  );
}
