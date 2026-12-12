/**
 * TypingIndicator — Animated three-dot indicator
 */

import React, { useEffect, useRef } from 'react';
import { View, Text, Animated } from 'react-native';
import { palettes } from '@/design-system/tokens';
import { Gutter } from '@/components/layout/gutter';

interface Props {
  label?: string;
}

export function TypingIndicator({ label = 'Typing...' }: Props) {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const bounce = (dot: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, { toValue: -6, duration: 250, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0, duration: 250, useNativeDriver: true }),
          Animated.delay(500),
        ])
      );

    const a1 = bounce(dot1, 0);
    const a2 = bounce(dot2, 120);
    const a3 = bounce(dot3, 240);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
    // A ref-held Animated.Value. It cannot be named here: a dependency array is
    // evaluated during render and `react-hooks/refs` forbids reading a ref during
    // render, so naming it trades this rule for that one. It never changes
    // identity, so nothing is lost by leaving it out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Gutter className="flex-row items-center pb-2">
      <View className="bg-surface-muted rounded-2xl px-4 py-3 flex-row items-center"
        style={{ borderRadius: 20, borderBottomLeftRadius: 4 }}>
        <View className="flex-row items-center mr-2">
          {[dot1, dot2, dot3].map((dot, i) => (
            <Animated.View
              key={i}
              style={{
                transform: [{ translateY: dot }],
                width: 7,
                height: 7,
                borderRadius: 3.5,
                backgroundColor: palettes.neutral[400],
                marginHorizontal: 2,
              }}
            />
          ))}
        </View>
      </View>
      <Text className="text-xs text-content-faint font-semibold ml-2">{label}</Text>
    </Gutter>
  );
}
