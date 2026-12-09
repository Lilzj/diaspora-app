import React from 'react';
import { Text } from 'react-native';

import { FilterChips } from '@/components/Chip';

// The pieces the job forms share: the full wizard (`app/job/create.tsx`) and
// the simple form (`SimpleJobForm`), so the two read as one product.

export function SectionLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <Text className={`text-xs font-bold text-content-faint uppercase tracking-widest mb-3 ${className}`}>
      {children}
    </Text>
  );
}

export function Chips<T extends string>({
  options,
  selected,
  onSelect,
}: {
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return <FilterChips options={options} value={selected} onChange={onSelect} size="sm" scroll={false} />;
}

