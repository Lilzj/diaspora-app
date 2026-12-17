import React from 'react';
import { View, Text } from 'react-native';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/Card';
import { ListState } from '@/components/ListState';
import { StatusPill } from '@/components/StatusPill';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useScreenGutter } from '@/components/layout/gutter';
import { useSecurityEvents } from '@/hooks/security-events';
import { securityEventTitle, securityEventTone } from '@/lib/domain/security-events';
import { formatRelativeTime } from '@/utils/format';

/**
 * Settings → Security activity: what has happened to the member's account, as the
 * server recorded it (`GET /auth/security-events`).
 *
 * Until 17 Dec 2026 this screen read three events seeded in the trust store, a
 * sign-in "from iPhone 15 Pro (London, UK)" among them, and showed them to every
 * member as their own history under a claim of "tamper-proof … ledger storage"
 * (visual audit VI-045). The history is the server's now, or it says it could
 * not be read; it is never made up.
 *
 * **Each event shows the address it came from**, the member's own since backend
 * #130. Before that, the API recorded its own public address for every event
 * (all 318 of the 30 days to 17 Dec 2026 held 66.241.124.52), so those were
 * cleared and show none. An address, never a place: the server has no location,
 * and a guessed city on a security screen is the confident, wrong detail that
 * `account-security.tsx` deliberately leaves out.
 */
export default function SecurityActivityScreen() {
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();
  const { events, isLoading, isUnread, isEmpty, refresh } = useSecurityEvents();

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Security activity" />

      <ScrollEndScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: 16, paddingBottom: bottomInset }}
      >
        <Text className="text-sm text-content-secondary leading-relaxed mb-4">
          Sign-ins, sign-outs and changes to your account, as Diaspora recorded them. If something here was not you,
          change your password and sign out on every device.
        </Text>

        <ListState
          loading={isLoading}
          loadingLabel="Loading your security activity"
          error={
            isUnread
              ? {
                  icon: 'cloud-offline-outline',
                  title: 'Your security activity could not be loaded',
                  message: 'Check your connection and try again.',
                }
              : null
          }
          onRetry={refresh}
          isEmpty={isEmpty}
          empty={{
            icon: 'shield-checkmark-outline',
            title: 'Nothing recorded yet',
            message: 'Sign-ins and changes to your account will appear here.',
          }}
        >
          <Card padding="none">
            {events.map((event, index) => {
              const marker = securityEventTone(event.severity);
              return (
                <View key={event.id} testID="security-event" className={`px-4 py-3.5 ${index > 0 ? 'border-t border-faint' : ''}`}>
                  <View className="flex-row items-start justify-between">
                    <Text className="flex-1 mr-3 text-sm font-bold text-content-primary">{securityEventTitle(event.type)}</Text>
                    <Text className="text-xs text-content-muted">{formatRelativeTime(event.occurredAt)}</Text>
                  </View>

                  {event.description ? (
                    <Text className="mt-1 text-sm leading-relaxed text-content-secondary">{event.description}</Text>
                  ) : null}

                  {marker || event.ipAddress ? (
                    <View className="mt-2 flex-row flex-wrap items-center gap-x-3 gap-y-1">
                      {marker ? <StatusPill label={marker.label} tone={marker.tone} /> : null}
                      {event.ipAddress ? (
                        <View className="flex-row items-center gap-1" accessibilityLabel={`From IP address ${event.ipAddress}`}>
                          <Icon name="globe-outline" size="xs" tone="muted" />
                          <Text className="text-xs text-content-muted">{event.ipAddress}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
        </ListState>
      </ScrollEndScrollView>
    </View>
  );
}
