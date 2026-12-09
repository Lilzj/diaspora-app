import React from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { useThemeTokens } from '@/design-system';
import { Icon } from './Icon';

interface SearchBarProps {
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  onPress?: () => void;
  autoFocus?: boolean;
  editable?: boolean;
  onSubmit?: () => void;
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'What are you looking for?',
  onPress,
  autoFocus,
  editable = true,
  onSubmit,
}: SearchBarProps) {
  const tokens = useThemeTokens();
  if (onPress && !editable) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.7}
        className="flex-row items-center bg-surface-muted rounded-full h-12 px-4"
      >
        <Icon name="search" size="sm" tone="muted" style={{ marginRight: 8 }} />
        <Text className="text-base text-content-muted flex-1">{placeholder}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View className="flex-row items-center bg-surface-muted rounded-full h-12 px-4">
      <Icon name="search" size="sm" tone="muted" style={{ marginRight: 8 }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={tokens.color.text.placeholder}
        autoFocus={autoFocus}
        className="flex-1 text-base text-content-primary"
        returnKeyType="search"
        onSubmitEditing={onSubmit}
      />
      {Boolean(value) && value!.length > 0 && (
        <TouchableOpacity
          onPress={() => onChangeText?.('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Icon name="close" size="sm" tone="faint" />
        </TouchableOpacity>
      )}
    </View>
  );
}
