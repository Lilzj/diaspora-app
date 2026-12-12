import React from 'react';
import { View, Text } from 'react-native';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { useTrustStore } from '@/store/trust';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';

export default function AuditLogScreen() {
  const gutter = useScreenGutter();
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();

  const trustStore = useTrustStore();
  const logs = trustStore.auditLogs;

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Security Audit Logs" />

      <ScrollEndScrollView className="flex-1 py-6" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        <Card padding="lg">
          <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2">Account Activity Trace</Text>
          <Text className="text-sm font-bold text-content-primary mb-6">Sensitive Operations History</Text>

          <View className="space-y-6">
            {logs.map((item) => (
              <View key={item.eventId} className="border-b border-faint pb-4 mb-4 last:border-b-0 last:pb-0 last:mb-0">
                <View className="flex-row justify-between items-center mb-1.5">
                  <Text className="text-xs font-bold text-content-strong">{item.action}</Text>
                  <Text className="text-[11px] text-content-faint font-bold">
                    {new Date(item.timestamp).toLocaleString()}
                  </Text>
                </View>

                <Text className="text-xs text-content-muted mb-2 leading-relaxed">{item.details}</Text>

                <View className="flex-row flex-wrap gap-x-4 gap-y-1">
                  <View className="flex-row items-center gap-1">
                    <Icon name="globe-outline" size="xs" tone="faint" />
                    <Text className="text-[11px] font-bold text-content-faint">IP: {item.ipAddress}</Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <Icon name="key-outline" size="xs" tone="faint" />
                    <Text className="text-[11px] font-bold text-content-faint">ID: {item.deviceFingerprint}</Text>
                  </View>
                </View>
              </View>
            ))}

            {logs.length === 0 && (
              <Text className="text-xs text-content-faint italic text-center py-6">No security events found.</Text>
            )}
          </View>
        </Card>

        <Text className="text-xs text-content-faint text-center leading-relaxed mt-6 px-4">
          Audit logs are tamper-proof read-only security events preserved on secure ledger storage to keep your profile secure.
        </Text>
      </ScrollEndScrollView>
    </View>
  );
}
