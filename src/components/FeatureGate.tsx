import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '@/store/auth';
import { grantsCommunityAccess } from '@/lib/domain/access-state';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Gutter } from '@/components/layout/gutter';

interface FeatureGateProps {
  children: React.ReactNode;
  featureName: string;
  fullScreen?: boolean;
}

/**
 * Whether the member may see what the gate guards.
 *
 * The predicate is shared with the translation that produces these values, so
 * the gate and the mapping cannot disagree about what "verified" means. A screen
 * that cannot wrap what it gates asks this instead: a virtualised list draws its
 * rows one at a time, so Discover draws the locked card in the list's empty slot
 * and gives the list no rows (FARCH-004, 27 Nov 2026).
 */
export function useCommunityAccess(): boolean {
  const accountState = useAuthStore((s) => s.user?.accountState) || 'LimitedAccess';
  return grantsCommunityAccess(accountState);
}

export function FeatureGate({ children, featureName, fullScreen = true }: FeatureGateProps) {
  const unlocked = useCommunityAccess();

  // If the user has full verified access, render the child component directly.
  if (unlocked) {
    return <>{children}</>;
  }

  // Otherwise, display the locked state card
  return <LockedFeatureCard featureName={featureName} fullScreen={fullScreen} />;
}

interface LockedFeatureCardProps {
  featureName: string;
  fullScreen?: boolean;
}

/**
 * What a member without verified access sees in place of a community feature,
 * drawn by EmptyState (Wave 2k).
 *
 * Full screen (the default), the lock is all the screen shows, on the page
 * behind it, and Start Verification is the screen's one primary action (OD-2).
 * Inline, in Discover's results, it stands where the rows would, and its step
 * is outlined.
 */
export function LockedFeatureCard({ featureName, fullScreen = true }: LockedFeatureCardProps) {
  const state = (
    <EmptyState
      icon="lock-closed-outline"
      title="Community access is available after Diaspora Verification"
      message={`Verify your identity and residency to unlock trusted ${featureName.toLowerCase()}, jobs, housing, marketplace, guides, community updates, and events.`}
      actions={[
        { label: 'Start Verification', primary: fullScreen, onPress: () => router.push('/verification/diaspora') },
      ]}
    />
  );

  // The support links it always had, as text actions. Kept beside the state, not
  // at the screen's foot, where they would sit under the gesture bar.
  const links = (
    <Gutter className="flex-row flex-wrap justify-center pb-6">
      <Button variant="ghost" size="sm" fullWidth={false} label="Guidelines" onPress={() => router.push('/profile/community-guidelines')} />
      <Button variant="ghost" size="sm" fullWidth={false} label="Privacy Policy" onPress={() => router.push('/profile/privacy-settings')} />
      <Button variant="ghost" size="sm" fullWidth={false} label="Trust Center" onPress={() => router.push('/profile/trust-center')} />
    </Gutter>
  );

  return fullScreen ? (
    <View className="flex-1 justify-center bg-surface-background">
      {state}
      {links}
    </View>
  ) : (
    <View>
      {state}
      {links}
    </View>
  );
}
