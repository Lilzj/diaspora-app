// When an event is, on the form that creates one and on the one that changes it.

import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DatePickerInput } from '@/components/DatePickerInput';
import { Input } from '@/components/Input';
import { endsNextDay, type EventTimes } from '@/lib/community/event-times';
import { deviceTimeZone, isKnownTimeZone, suggestTimeZones } from '@/lib/platform/event-timezone';
import { useNotification } from '@/providers/notification-provider';

interface EventWhenFieldsProps {
  when: EventTimes;
  onChange: (part: Partial<EventTimes>) => void;
  /** The look of the labels around it, which is not the same on both forms. */
  labelClassName: string;
}

export function EventWhenFields({ when, onChange, labelClassName }: EventWhenFieldsProps) {
  return (
    <>
      <DatePickerInput
        label="Date"
        value={when.date}
        onChangeDate={(date) => onChange({ date })}
        placeholder="Select event date..."
      />

      {/* The platform accepts events of up to 30 days. */}
      <DatePickerInput
        label="End date (if it runs over several days)"
        value={when.endDate}
        onChangeDate={(endDate) => onChange({ endDate })}
        placeholder={endsNextDay(when) ? 'The next day' : 'Same day'}
      />

      <View className="flex-row gap-3">
        <View className="flex-1">
          <Text className={labelClassName}>Start time</Text>
          <Input
            placeholder="e.g. 13:00"
            value={when.time}
            onChangeText={(time) => onChange({ time })}
            accessibilityLabel="Start time"
          />
        </View>
        <View className="flex-1">
          <Text className={labelClassName}>End time</Text>
          <Input
            placeholder="e.g. 17:00"
            value={when.endTime}
            onChangeText={(endTime) => onChange({ endTime })}
            accessibilityLabel="End time"
          />
        </View>
      </View>
    </>
  );
}

interface EventTimezoneCardProps {
  timezone: string;
  onChange: (timezone: string) => void;
  /** The one the event has been saved in, on the form that changes it. */
  itsOwn?: string;
  /** Where the event is, for suggestions. */
  countryCode: string;
  cityName: string;
}

/**
 * Whose clock the times are on.
 *
 * It was taken from the phone and shown nowhere, so an organiser in Port Louis with a phone set to
 * Africa/Lagos filed an event three hours out and had no way to notice. The country cannot settle
 * it: this repository has no table from one to the other, and being confidently wrong about the
 * time of somebody's event is worse than a default that is at least stated.
 */
export function EventTimezoneCard({ timezone, onChange, itsOwn, countryCode, cityName }: EventTimezoneCardProps) {
  const { showAlert } = useNotification();
  /** The one being typed. Null while the card only says which it is. */
  const [draft, setDraft] = useState<string | null>(null);
  const suggestions = draft === null ? [] : suggestTimeZones(countryCode, cityName).slice(0, 4);

  const use = () => {
    const zone = (draft ?? '').trim();
    // A name this runtime cannot resolve would be stored and then silently ignored by every reader of it.
    if (!isKnownTimeZone(zone)) {
      showAlert({
        type: 'error',
        title: 'Not a timezone',
        message: 'Use an identifier like Indian/Mauritius or Africa/Lagos.',
      });
      return;
    }
    onChange(zone);
    setDraft(null);
  };

  return (
    <Card variant="inset" className="mt-2">
      <Text className="text-xs font-bold text-content-muted uppercase tracking-wider mb-1">Times are saved in</Text>
      <Text className="text-sm font-bold text-content-strong">{timezone}</Text>
      <Text className="text-[11px] text-content-muted font-semibold mt-1 leading-relaxed">
        {timezone === deviceTimeZone()
          ? "This device's timezone. Change it if the event is somewhere else."
          : timezone === itsOwn
            ? "The timezone the event has now. It is not this device's."
            : 'You chose this.'}
      </Text>

      {draft === null ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Change the timezone this event is saved in"
          onPress={() => setDraft(timezone)}
          className="mt-3 self-start"
        >
          <Text className="text-[11px] font-bold text-content-secondary">Change timezone</Text>
        </TouchableOpacity>
      ) : (
        <View className="mt-3">
          <Input
            placeholder="e.g. Indian/Mauritius"
            value={draft}
            onChangeText={setDraft}
            autoCapitalize="none"
            autoCorrect={false}
            size="sm"
            accessibilityLabel="Timezone identifier"
          />

          {suggestions.length > 0 ? (
            <View className="flex-row flex-wrap gap-2 mt-2">
              {suggestions.map((zone) => (
                <TouchableOpacity
                  key={zone}
                  accessibilityRole="button"
                  onPress={() => setDraft(zone)}
                  className="bg-surface-card border border-subtle rounded-full px-3 py-1.5"
                >
                  <Text className="text-[11px] font-bold text-content-secondary">{zone}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <View className="flex-row gap-2 mt-3">
            {/* Not "Save": it only changes what the form says, and the form has a button that saves. */}
            <Button label="Use this timezone" size="sm" fullWidth={false} onPress={use} />
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setDraft(null)}
              className="border border-subtle rounded-full px-5 py-2.5"
            >
              <Text className="text-[11px] font-bold text-content-secondary">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </Card>
  );
}
