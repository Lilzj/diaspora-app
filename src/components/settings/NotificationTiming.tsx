/**
 * When the phone may ring: the member's quiet hours, and how news that can wait
 * reaches them (owner, 23 Dec 2026).
 *
 * That news comes once a day in one notification, or as it happens. There is no
 * weekly choice, although the server has one: a reply could then wait seven days.
 *
 * An hour is picked from the twenty-four, not on a clock, because the server
 * keeps whole hours and a clock would offer minutes that are thrown away.
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { FilterChips } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';
import { timeWords } from '@/lib/domain/date-words';
import type { CommunicationPreferences, UpdateNotificationPreferences } from '@/types/notification-preferences';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** "08:00", or "8:00 am" on a phone set to the 12-hour clock. */
export function hourWords(hour: number): string {
  return timeWords(`${hour}:00`);
}

/** Whether a push waits at this hour. The first hour is quiet, the last is not, and most windows run past midnight. */
function isQuiet(hour: number, when: CommunicationPreferences): boolean {
  if (!when.quietHoursEnabled) return false;
  const { quietHoursStart: start, quietHoursEnd: end } = when;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

interface TimingProps {
  when: CommunicationPreferences;
  /** While a change is being saved. */
  disabled: boolean;
  onChange: (patch: UpdateNotificationPreferences) => void;
}

/** When quiet hours start and end. Each leaves out the other's hour, because the server refuses two that are the same. */
export function QuietHoursTimes({ when, disabled, onChange }: TimingProps) {
  const { quietHoursStart: start, quietHoursEnd: end } = when;

  return (
    <>
      <HourRow
        title="From"
        name="Start of your quiet hours"
        hint={`They end at ${hourWords(end)}.`}
        hour={start}
        except={end}
        disabled={disabled}
        onChange={(quietHoursStart) => onChange({ quietHoursStart })}
      />
      <HourRow
        title="Until"
        name="End of your quiet hours"
        hint={`They start at ${hourWords(start)}.`}
        hour={end}
        except={start}
        disabled={disabled}
        onChange={(quietHoursEnd) => onChange({ quietHoursEnd })}
      />
    </>
  );
}

/** Once a day, or as it happens. Only for a member with push on: nothing else waits. */
export function WaitingNews({ when, disabled, onChange }: TimingProps) {
  const daily = when.digestFrequency === 'Daily';
  const quietEnd = hourWords(when.quietHoursEnd);
  const wait = when.quietHoursEnabled ? ` In your quiet hours they wait until ${quietEnd}.` : '';

  return (
    <Card
      padding="none"
      className="mb-2.5 overflow-hidden"
      accessibilityRole="radiogroup"
      accessibilityLabel="News that can wait"
    >
      <Choice
        title="Once a day"
        detail="One notification sums up what is new."
        selected={daily}
        disabled={disabled}
        onPress={() => onChange({ digestFrequency: 'Daily' })}
      />
      {daily ? (
        <HourRow
          title="Time"
          name="Time of your daily notification"
          hint={when.quietHoursEnabled ? `In your quiet hours it waits until ${quietEnd}.` : undefined}
          hour={when.digestHour}
          disabled={disabled}
          onChange={(digestHour) => onChange({ digestHour })}
        />
      ) : null}
      {daily && isQuiet(when.digestHour, when) ? (
        <Text className="text-xs font-semibold leading-relaxed text-content-secondary px-4 pb-4">
          {`That is in your quiet hours, so it comes at ${quietEnd}, when they end.`}
        </Text>
      ) : null}

      <View className="border-t border-line">
        {/* 'Off' on the server: nothing is held back, so each piece goes out by itself. */}
        <Choice
          title="As it happens"
          detail={`Each one arrives on its own.${wait} Saved searches still notify you at most once an hour.`}
          selected={when.digestFrequency === 'Off'}
          disabled={disabled}
          onPress={() => onChange({ digestFrequency: 'Off' })}
        />
      </View>
    </Card>
  );
}

function Choice({
  title,
  detail,
  selected,
  disabled,
  onPress,
}: {
  title: string;
  detail: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => {
        // The chosen one has nothing left to save.
        if (!selected) onPress();
      }}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${detail}`}
      accessibilityState={{ checked: selected, disabled }}
      className="flex-row items-center p-4 active:bg-surface-muted"
    >
      <View className="flex-1 mr-3">
        <Text className="text-sm font-bold text-content-primary">{title}</Text>
        <Text className="text-xs font-semibold leading-relaxed text-content-secondary mt-1">{detail}</Text>
      </View>
      <Icon
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size="sm"
        tone={selected ? 'selection-control' : 'muted'}
      />
    </Pressable>
  );
}

/** An hour, and the sheet that changes it. */
function HourRow({
  title,
  name,
  hint,
  hour,
  except,
  disabled,
  onChange,
}: {
  title: string;
  /** Which hour this is, for whoever cannot see the rows around it: the sheet's title, and a screen reader. */
  name: string;
  /** Under the sheet's title. */
  hint?: string;
  hour: number;
  except?: number;
  disabled: boolean;
  onChange: (hour: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const time = hourWords(hour);

  const choose = (value: string) => {
    setOpen(false);
    if (Number(value) !== hour) onChange(Number(value));
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${name}. ${time}`}
        accessibilityState={{ disabled }}
        className="flex-row items-center border-t border-subtle px-4 min-h-12 active:bg-surface-muted"
      >
        <Text className="flex-1 text-sm font-semibold text-content-secondary">{title}</Text>
        <Text className="text-sm font-bold text-content-primary">{time}</Text>
        <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 8 }} />
      </Pressable>

      <Sheet visible={open} onClose={() => setOpen(false)} title={name} subtitle={hint}>
        <FilterChips
          options={HOURS.filter((option) => option !== except).map((option) => ({
            value: String(option),
            label: hourWords(option),
          }))}
          value={String(hour)}
          onChange={choose}
          scroll={false}
          accessibilityLabel={name}
        />
      </Sheet>
    </>
  );
}
