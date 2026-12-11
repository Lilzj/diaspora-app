import React from 'react';
import { Text, View } from 'react-native';
import { TutorialCategory } from '@/types/explore';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';

interface CategoryCardProps {
  category: TutorialCategory;
  onPress: () => void;
  isSelected?: boolean;
}

export const CategoryCard: React.FC<CategoryCardProps> = ({
  category,
  onPress,
  isSelected = false,
}) => {
  return (
    <Card
      onPress={onPress}
      className="flex-1 m-1"
      style={{ minWidth: 140 }}
      accessibilityRole="button"
      accessibilityLabel={`Category ${category.name}. ${category.description}`}
      accessibilityState={{ selected: isSelected }}
    >
      {/* Icon Badge, and a check on the chosen category: one card look, the
          state in the content rather than a selection edge (Wave 2g). */}
      <View className="flex-row items-start justify-between mb-3">
        <View
          style={{ backgroundColor: category.color }}
          className="w-10 h-10 rounded-full justify-center items-center"
        >
          <Icon name={category.icon} size="sm" tone="primary" />
        </View>
        {isSelected ? <Icon name="checkmark-circle" size="sm" tone="selection-control" /> : null}
      </View>

      {/* Title */}
      <Text className="text-xs font-bold text-content-primary mb-1 leading-snug">
        {category.name}
      </Text>

      {/* Description */}
      <Text className="text-[11px] text-content-muted leading-normal" numberOfLines={2}>
        {category.description}
      </Text>
    </Card>
  );
};

export default CategoryCard;
