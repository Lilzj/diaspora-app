import React from 'react';
import { Input } from './Input';

interface SearchBarProps {
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  /** With `editable={false}`, the bar opens something else when pressed instead of taking typing. */
  onPress?: () => void;
  autoFocus?: boolean;
  editable?: boolean;
  onSubmit?: () => void;
  className?: string;
}

/**
 * The search field, as `Input`'s search variant draws it: a muted pill with the
 * search icon and a clear button. The bar that opens a search screen is the
 * same field, so the two look alike (visual audit VI-024: Home drew a white
 * pill with a shadow, Discover, Messages and Knowledge a grey one, and
 * Communities an outlined one).
 */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'What are you looking for?',
  onPress,
  autoFocus,
  editable = true,
  onSubmit,
  className,
}: SearchBarProps) {
  return (
    <Input
      variant="search"
      className={className}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onSubmitEditing={onSubmit}
      onPress={onPress && !editable ? onPress : undefined}
    />
  );
}
