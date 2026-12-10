// List a home: the calendar the availability date is picked from.
// Lifted out of `app/housing/create.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, TouchableOpacity, Text } from 'react-native';
import { Dialog } from '@/components/overlays/AppModal';
import type {
  AvailabilityCalendar,
} from '@/components/screens/housing-create/useAvailabilityCalendar';
import type { HousingPricing } from '@/components/screens/housing-create/useHousingPricing';

import { Icon } from '@/components/Icon';
interface AvailabilityPickerProps {
  calendar: AvailabilityCalendar;
  pricing: HousingPricing;
}

export function AvailabilityPicker({ calendar, pricing }: AvailabilityPickerProps) {
  const {
    calendarVisible, setCalendarVisible, calendarMonth, setCalendarMonth, calendarYear,
    setCalendarYear,
  } = calendar;
  const { availabilityDate, setAvailabilityDate } = pricing;

  const monthsList = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const handleDaySelect = (day: number) => {
    const formattedMonth = String(calendarMonth + 1).padStart(2, '0');
    const formattedDay = String(day).padStart(2, '0');
    setAvailabilityDate(`${calendarYear}-${formattedMonth}-${formattedDay}`);
    setCalendarVisible(false);
  };

  const nextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear(calendarYear + 1);
    } else {
      setCalendarMonth(calendarMonth + 1);
    }
  };

  const prevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear(calendarYear - 1);
    } else {
      setCalendarMonth(calendarMonth - 1);
    }
  };

  const renderCalendarDays = () => {
    const totalDays = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const firstDayIndex = new Date(calendarYear, calendarMonth, 1).getDay();
    
    const dayCells = [];
    for (let i = 0; i < firstDayIndex; i++) {
      dayCells.push(<View key={`empty-${i}`} style={{ width: '14.28%', height: 40 }} />);
    }
    
    for (let day = 1; day <= totalDays; day++) {
      const formattedMonth = String(calendarMonth + 1).padStart(2, '0');
      const formattedDay = String(day).padStart(2, '0');
      const dateStr = `${calendarYear}-${formattedMonth}-${formattedDay}`;
      const isSelected = availabilityDate === dateStr;

      dayCells.push(
        <TouchableOpacity
          key={`day-${day}`}
          onPress={() => handleDaySelect(day)}
          style={{ width: '14.28%', height: 40 }}
          accessibilityRole="button"
          accessibilityLabel={dateStr}
          accessibilityState={{ selected: isSelected }}
          // The chosen day takes the selected-chip fill, never amber (OD-7).
          className={`items-center justify-center rounded-full ${
            isSelected ? 'bg-selection-chip' : 'active:bg-surface-muted'
          }`}
        >
          <Text className={`text-xs font-bold ${isSelected ? 'text-selection-on-chip' : 'text-content-strong'}`}>
            {day}
          </Text>
        </TouchableOpacity>
      );
    }
    return dayCells;
  };

  return (
    <Dialog
      visible={calendarVisible}
      onClose={() => setCalendarVisible(false)}
      title="Availability Date"
      testID="availability-calendar-dialog"
    >
      {/* Header row */}
      <View className="flex-row justify-between items-center mb-4 border-b border-faint pb-2">
        <TouchableOpacity onPress={prevMonth} className="p-2" accessibilityRole="button" accessibilityLabel="Previous month">
          <Icon name="chevron-back" size="xs" tone="muted" />
        </TouchableOpacity>
        <Text className="text-sm font-bold text-content-primary">
          {monthsList[calendarMonth]} {calendarYear}
        </Text>
        <TouchableOpacity onPress={nextMonth} className="p-2" accessibilityRole="button" accessibilityLabel="Next month">
          <Icon name="chevron-forward" size="xs" tone="muted" />
        </TouchableOpacity>
      </View>

      {/* Days of the week row */}
      <View className="flex-row justify-between mb-2">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <View key={d} style={{ width: '14.28%' }} className="items-center">
            <Text className="text-[11px] font-bold text-content-faint uppercase">{d}</Text>
          </View>
        ))}
      </View>

      {/* Calendar Days Grid */}
      <View className="flex-row flex-wrap">
        {renderCalendarDays()}
      </View>
    </Dialog>
  );
}
