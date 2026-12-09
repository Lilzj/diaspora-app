/**
 * ConnectionBanner — WhatsApp-style connection status bar
 * Shows: Connecting... | Connected | Disconnected | Reconnecting...
 */

import React, { useEffect, useState } from 'react';
import { View, Text, Animated } from 'react-native';
import type { ConnectionState } from '@/types/conversation';
import { fixedColours, statusColours } from '@/design-system/tokens';
import { Icon, type IconName } from '@/components/Icon';

interface Props {
  state: ConnectionState;
}

const BANNER_CONFIG: Record<ConnectionState, { label: string; icon?: IconName; bg: string; text: string; show: boolean }> = {
  connecting: { label: 'Connecting...', bg: statusColours.warning.solid, text: fixedColours.white, show: true },
  connected: { label: 'Connected', icon: 'checkmark', bg: statusColours.success.solid, text: fixedColours.white, show: true },
  disconnected: { label: 'Connection lost', bg: statusColours.error.solid, text: fixedColours.white, show: true },
  reconnecting: { label: 'Reconnecting...', bg: statusColours.warning.solid, text: fixedColours.white, show: true },
};

export function ConnectionBanner({ state }: Props) {
  const [visible, setVisible] = useState(false);
  const opacity = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (state !== 'connected' || visible) {
      setVisible(true);
      Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();

      if (state === 'connected') {
        // Auto-hide after 2s when connected
        const timer = setTimeout(() => {
          Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }).start(() => {
            setVisible(false);
          });
        }, 2000);
        return () => clearTimeout(timer);
      }
    }
    // `visible` is read as a snapshot, not watched: the `|| visible` guard says
    // "show the connected confirmation only if a banner was already up", which
    // is a question about the moment `state` changed. Naming it would re-run
    // this when the effect's own `setVisible` lands and restart the fade.
    // `opacity` is a ref-held Animated.Value and never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (!visible) return null;

  const config = BANNER_CONFIG[state];

  return (
    <Animated.View style={{ opacity }}>
      <View
        className="flex-row items-center justify-center gap-1 py-1.5"
        style={{ backgroundColor: config.bg }}
      >
        {config.icon ? <Icon name={config.icon} size="xs" color={config.text} /> : null}
        <Text style={{ color: config.text, fontSize: 12, fontWeight: '700' }}>
          {config.label}
        </Text>
      </View>
    </Animated.View>
  );
}
