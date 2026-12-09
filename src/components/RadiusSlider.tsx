import React, { useState } from 'react';
import { TouchableOpacity, Text, View, Modal, TouchableWithoutFeedback, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeTokens } from '@/design-system';
import { palettes } from '@/design-system/tokens';
import { Icon } from '@/components/Icon';

interface RadiusSliderProps {
  value: number; // in kilometers. -1 = City, -2 = Country
  onChange: (radius: number) => void;
}

const RADIUS_OPTIONS = [
  { label: '500m', value: 0.5 },
  { label: '1 km', value: 1 },
  { label: '3 km', value: 3 },
  { label: '5 km', value: 5 },
  { label: '10 km', value: 10 },
  { label: '25 km', value: 25 },
  { label: 'City-wide', value: -1 },
  { label: 'Country-wide', value: -2 },
];

export function RadiusSlider({ value, onChange }: RadiusSliderProps) {
  const tokens = useThemeTokens();
  const insets = useSafeAreaInsets();
  const [isOpen, setIsOpen] = useState(false);
  const activeOption = RADIUS_OPTIONS.find((opt) => opt.value === value) || RADIUS_OPTIONS[3];

  return (
    <View className="px-6 mb-2">
      {/* Dropdown Selector Trigger */}
      <TouchableOpacity
        onPress={() => setIsOpen(true)}
        className="flex-row justify-between items-center bg-surface-background border border-subtle rounded-2xl p-4 active:bg-surface-muted"
      >
        <View className="flex-row items-center">
          <View className="w-8 h-8 rounded-full bg-surface-muted items-center justify-center mr-3">
            <Ionicons name="navigate-outline" size={16} color={palettes.primary[500]} />
          </View>
          <View className="flex-col">
            <Text className="text-[11px] font-bold text-content-muted uppercase tracking-widest">
              Discovery Radius
            </Text>
            <Text className="text-sm font-bold text-content-strong mt-0.5">
              {activeOption.label}
            </Text>
          </View>
        </View>
        <Ionicons name="chevron-down" size={20} color={palettes.neutral[400]} />
      </TouchableOpacity>

      {/* Radius selector Bottom Sheet Modal */}
      <Modal
        visible={isOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsOpen(false)}
      
        statusBarTranslucent
        navigationBarTranslucent>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setIsOpen(false)}
          className="flex-1 justify-end bg-black/50"
        >
          <TouchableWithoutFeedback>
            <View className="bg-surface-card rounded-t-[32px] h-[55%] max-h-[480px] p-6 shadow-2xl w-full">
              {/* Drag Handle Indicator */}
              <View className="w-12 h-1 bg-subtle rounded-full mx-auto mb-5" />

              <View className="flex-row items-center justify-between mb-4">
                <Text className="text-lg font-bold text-content-primary">Select Discovery Radius</Text>
                <TouchableOpacity
                  onPress={() => setIsOpen(false)}
                  className="p-1"
                >
                  <Ionicons name="close" size={20} color={tokens.color.text.secondary} />
                </TouchableOpacity>
              </View>

              {/* Options List */}
              {/* The sheet runs to the bottom edge of the screen, so without
                  this the last option sits under the gesture bar — confirmed on
                  a 360x640 device, where "Country-wide" landed on the pill and
                  a tap there is the system's, not the app's. */}
              <ScrollView
                className="flex-1 py-1"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: insets.bottom + 12 }}
              >
                {RADIUS_OPTIONS.map((opt) => {
                  const isActive = value === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.label}
                      onPress={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`flex-row items-center justify-between p-3.5 my-1 rounded-2xl ${
                        isActive ? 'bg-surface-muted' : 'active:bg-surface-background'
                      }`}
                    >
                      <Text className={`text-xs font-bold ${isActive ? 'text-content-primary' : 'text-content-secondary'}`}>
                        {opt.label}
                      </Text>
                      {isActive && <Icon name="checkmark" size="sm" tone="selection-control" />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}
