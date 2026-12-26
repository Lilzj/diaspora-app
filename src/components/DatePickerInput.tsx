import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, FlatList, ScrollView } from 'react-native';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { Dialog } from '@/components/overlays/AppModal';
import { Card } from '@/components/Card';
import { MONTH_NAMES, dateWords, spokenDate } from '@/lib/domain/date-words';
import { toDateString } from '@/utils/calendar-date';

interface DatePickerInputProps {
  /** Names the field for a screen reader and heads the calendar, so it is never empty. */
  label: string;
  /** Leaves the name above the field to a page that draws its own. */
  hideLabel?: boolean;
  value: string; // YYYY-MM-DD format
  onChangeDate: (date: string) => void;
  placeholder?: string;
  /** Earliest day that may be picked, YYYY-MM-DD. Earlier days are shown greyed and cannot be pressed. */
  minDate?: string;
  /** Latest day that may be picked, YYYY-MM-DD. A document's issue date passes today. */
  maxDate?: string;
}

const MONTHS = MONTH_NAMES;

/**
 * The year and month (0 is January) the calendar opens on: the chosen day's, or
 * this month's when no day is chosen.
 *
 * Read from the digits. `new Date('2027-01-01')` is midnight UTC, which west of
 * Greenwich is still 31 December.
 */
function openingMonth(value: string): { year: number; month: number } {
  const day = dateWords(value) ? value : toDateString(new Date());
  const [year, month] = day.split('-').map(Number);
  return { year, month: month - 1 };
}

export function DatePickerInput({
  label,
  hideLabel = false,
  value,
  onChangeDate,
  placeholder = 'Select date...',
  minDate,
  maxDate,
}: DatePickerInputProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  
  const [currentYear, setCurrentYear] = useState(() => openingMonth(value).year);
  const [currentMonth, setCurrentMonth] = useState(() => openingMonth(value).month);

  // Sync internal view states when value changes externally
  useEffect(() => {
    const opening = openingMonth(value);
    setCurrentYear(opening.year);
    setCurrentMonth(opening.month);
  }, [value]);

  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  const handleSelectDay = (iso: string) => {
    onChangeDate(iso);
    setModalVisible(false);
  };

  const openDatePicker = () => {
    const opening = openingMonth(value);
    setCurrentYear(opening.year);
    setCurrentMonth(opening.month);
    setShowYearPicker(false);
    setShowMonthPicker(false);
    setModalVisible(true);
  };

  const renderCalendarDays = () => {
    const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();

    const dayViews = [];

    // Empty spaces for first week offset
    for (let i = 0; i < firstDayIndex; i++) {
      dayViews.push(
        <View key={`empty-${i}`} style={{ width: '14.28%', height: 36 }} />
      );
    }

    // Days grid
    for (let day = 1; day <= totalDays; day++) {
      // YYYY-MM-DD strings compare correctly as strings, so no Date parsing
      // (and no time zone) is involved in deciding which day is the chosen one
      // and what is out of range.
      const iso = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isSelected = iso === value;
      const outOfRange = (minDate !== undefined && iso < minDate) || (maxDate !== undefined && iso > maxDate);

      dayViews.push(
        <TouchableOpacity
          key={`day-${day}`}
          onPress={() => handleSelectDay(iso)}
          disabled={outOfRange}
          accessibilityRole="button"
          accessibilityLabel={spokenDate(iso, { weekday: true })}
          accessibilityState={{ disabled: outOfRange, selected: isSelected }}
          style={{ width: '14.28%', height: 36 }}
          // The chosen day takes the selected-chip fill, never amber (OD-7).
          className={`items-center justify-center rounded-full ${
            isSelected ? 'bg-selection-chip' : 'active:bg-surface-muted'
          }`}
        >
          <Text className={`text-xs font-bold ${
            isSelected ? 'text-selection-on-chip' : outOfRange ? 'text-content-faint opacity-40' : 'text-content-primary'
          }`}>
            {day}
          </Text>
        </TouchableOpacity>
      );
    }

    return dayViews;
  };

  // '' when no day is chosen.
  const words = dateWords(value);

  return (
    <View className="mb-4 w-full">
      {hideLabel ? null : (
        <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2">{label}</Text>
      )}

      <Card
        variant="inset"
        className="flex-row justify-between items-center h-14"
        onPress={openDatePicker}
        accessibilityLabel={`${label}: ${spokenDate(value) || placeholder}`}
      >
        <Text className={`text-sm font-semibold ${words ? 'text-content-strong' : 'text-content-muted'}`}>
          {words || placeholder}
        </Text>
        <Icon name="calendar-outline" size="xs" tone="muted" />
      </Card>

      <Dialog
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={label}
        // The year view is a FlatList: it scrolls itself.
        scrollable={false}
        testID="date-picker-dialog"
      >
        {/* Header row with interactive Month/Year links */}
        <View className="flex-row justify-between items-center mb-4 border-b border-faint pb-2">
          <TouchableOpacity
            onPress={prevMonth}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            className="p-2"
          >
            <Icon name="chevron-back" size="sm" tone="faint" />
          </TouchableOpacity>

          <View className="flex-row gap-2">
            <TouchableOpacity
              onPress={() => {
                setShowMonthPicker(!showMonthPicker);
                setShowYearPicker(false);
              }}
              className="flex-row items-center"
            >
              <Text className="text-sm font-bold text-content-primary">
                {MONTHS[currentMonth].substring(0, 3)}
              </Text>
              <Icon name="chevron-down" size="xs" tone="faint" style={{ marginLeft: 4 }} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setShowYearPicker(!showYearPicker);
                setShowMonthPicker(false);
              }}
              className="flex-row items-center"
            >
              <Text className="text-sm font-bold text-content-primary">
                {currentYear}
              </Text>
              <Icon name="chevron-down" size="xs" tone="faint" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={nextMonth}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            className="p-2"
          >
            <Icon name="chevron-forward" size="sm" tone="faint" />
          </TouchableOpacity>
        </View>

        {/* View A: Month Grid Picker */}
        {showMonthPicker && (
          <View className="flex-row flex-wrap gap-2.5 justify-center py-2" style={{ height: 216 }}>
            {MONTHS.map((m, idx) => (
              <Chip
                key={m}
                label={m.substring(0, 3)}
                size="sm"
                selected={currentMonth === idx}
                accessibilityLabel={m}
                className="w-[28%] justify-center"
                onPress={() => {
                  setCurrentMonth(idx);
                  setShowMonthPicker(false);
                }}
              />
            ))}
          </View>
        )}

        {/* View B: Year List Picker */}
        {showYearPicker && (
          <View style={{ height: 216 }} className="py-1">
            <FlatList
              data={Array.from({ length: 111 }, (_, i) => 2040 - i)} // 1930 to 2040
              keyExtractor={(item) => String(item)}
              initialScrollIndex={Math.max(0, Math.min(110, 2040 - currentYear))}
              getItemLayout={(data, index) => ({ length: 44, offset: 44 * index, index })}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isSelected = currentYear === item;
                return (
                  <TouchableOpacity
                    onPress={() => {
                      setCurrentYear(item);
                      setShowYearPicker(false);
                    }}
                    className={`py-2.5 items-center justify-center border-b border-faint ${
                      isSelected ? 'bg-surface-muted' : 'active:bg-surface-background'
                    }`}
                  >
                    <Text className={`text-sm font-bold ${isSelected ? 'text-content-primary' : 'text-content-secondary'}`}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        )}

        {/* View C: Standard Days Calendar Grid */}
        {!showYearPicker && !showMonthPicker && (
          <>
            {/* Days of the week row */}
            <View className="flex-row justify-between mb-2">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <View key={d} style={{ width: '14.28%' }} className="items-center">
                  <Text className="text-[11px] font-bold text-content-muted uppercase">{d}</Text>
                </View>
              ))}
            </View>

            {/* Calendar Days Grid */}
            <View className="flex-row flex-wrap">
              {renderCalendarDays()}
            </View>
          </>
        )}
      </Dialog>
    </View>
  );
}
