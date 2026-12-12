import React, { useState } from 'react';
import { Text, View, ScrollView } from 'react-native';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';
import { Card } from '@/components/Card';
import { ChoiceCard } from '@/components/ChoiceCard';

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
  const [isOpen, setIsOpen] = useState(false);
  const activeOption = RADIUS_OPTIONS.find((opt) => opt.value === value) || RADIUS_OPTIONS[3];

  return (
    // No side padding of its own: the band that draws it puts it on the screen gutter.
    <View className="mb-2">
      {/* Dropdown Selector Trigger */}
      <Card variant="inset" className="flex-row justify-between items-center" onPress={() => setIsOpen(true)}>
        <View className="flex-row items-center">
          <View className="w-8 h-8 rounded-full bg-surface-muted items-center justify-center mr-3">
            <Icon name="navigate-outline" size="xs" tone="primary" />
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
        <Icon name="chevron-down" size="sm" tone="faint" />
      </Card>

      {/* Radius selector Bottom Sheet Modal */}
      <Sheet
        visible={isOpen}
        onClose={() => setIsOpen(false)}
        title="Select Discovery Radius"
        height="55%"
        scrollable={false}
        testID="radius-sheet"
      >
        {/* Options List */}
        <ScrollView
          className="flex-1 py-1"
          showsVerticalScrollIndicator={false}
        >
          {RADIUS_OPTIONS.map((opt) => (
            <ChoiceCard
              key={opt.label}
              title={opt.label}
              selected={value === opt.value}
              onPress={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              className="my-1"
            />
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}
