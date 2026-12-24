/**
 * The date picker shows the day that was chosen, wherever the phone is (24 Dec 2026).
 *
 * It read "2026-12-30" as JavaScript does, as midnight UTC, and then asked for the
 * local day. In New York that is the 29th, so the picker marked the day before the
 * chosen one, and opened December for the first of January. The day it sent was
 * right. The field wrote the day as "2026-12-30", and a screen reader read that out
 * without saying which field it was in.
 */
import React, { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { ThemeProvider } from '@/design-system';
import { DatePickerInput } from '@/components/DatePickerInput';
import { TIME_ZONES, WEST_OF_GREENWICH, setPhoneTimeZone } from '@/lib/__tests__/support/time-zones';

const onChangeDate = jest.fn();

/** A form that keeps the day it is given, as every page with this picker does. */
function Form({ start, ...rest }: { start: string } & Partial<React.ComponentProps<typeof DatePickerInput>>) {
  const [day, setDay] = useState(start);
  return (
    <DatePickerInput
      label="Start date"
      {...rest}
      value={day}
      onChangeDate={(chosen) => {
        onChangeDate(chosen);
        setDay(chosen);
      }}
    />
  );
}

const draw = (start: string, rest: Partial<React.ComponentProps<typeof DatePickerInput>> = {}) =>
  render(
    <ThemeProvider initialPreference="light">
      <Form start={start} {...rest} />
    </ThemeProvider>
  );

/** The field, by what a screen reader says of it. */
const field = (words: string) => screen.getByRole('button', { name: `Start date: ${words}` });
const calendar = () => within(screen.getByTestId('date-picker-dialog'));
/** The days marked as chosen, in full. Only the days of the month on show are drawn, so this is the month too. */
const marked = () => calendar().queryAllByRole('button', { selected: true }).map((day) => day.props.accessibilityLabel);

beforeEach(() => onChangeDate.mockClear());

it('is tested where JavaScript takes a day for the day before', () => {
  const dayBefore = TIME_ZONES.filter((zone) => {
    setPhoneTimeZone(zone);
    return new Date('2024-12-30').getDate() === 29;
  });
  expect(dayBefore).toEqual(WEST_OF_GREENWICH);
});

describe.each(TIME_ZONES)('on a phone in %s', (zone) => {
  beforeEach(() => setPhoneTimeZone(zone));

  it('says the chosen day, opens on its month and marks it', () => {
    draw('2024-12-30');
    expect(screen.getByText('30 Dec 2024')).toBeTruthy();
    fireEvent.press(field('30 December 2024'));
    expect(calendar().getByText('Dec')).toBeTruthy();
    expect(calendar().getByText('2024')).toBeTruthy();
    expect(marked()).toEqual(['Monday 30 December 2024']);
  });

  it('opens on January for the first of January', () => {
    draw('2025-01-01');
    fireEvent.press(field('1 January 2025'));
    expect(calendar().getByText('Jan')).toBeTruthy();
    expect(calendar().getByText('2025')).toBeTruthy();
    expect(marked()).toEqual(['Wednesday 1 January 2025']);
  });

  it('sends the day that was pressed, and shows that one from then on', () => {
    draw('2024-12-30');
    fireEvent.press(field('30 December 2024'));
    fireEvent.press(calendar().getByLabelText('Next month'));
    expect(marked()).toEqual([]);
    fireEvent.press(calendar().getByLabelText('Wednesday 1 January 2025'));
    expect(onChangeDate.mock.calls).toEqual([['2025-01-01']]);

    expect(screen.getByText('1 Jan 2025')).toBeTruthy();
    fireEvent.press(field('1 January 2025'));
    expect(marked()).toEqual(['Wednesday 1 January 2025']);
  });
});

describe('with no day chosen', () => {
  afterEach(() => jest.useRealTimers());

  it('asks for one, and opens on the month it is where the phone is', () => {
    setPhoneTimeZone('America/New_York');
    // Half past eleven on New Year's Eve there, and already January in London.
    jest.useFakeTimers({ now: new Date('2025-01-01T04:30:00Z') });
    draw('', { placeholder: 'No deadline' });
    expect(screen.getByText('No deadline')).toBeTruthy();
    fireEvent.press(field('No deadline'));
    expect(calendar().getByText('Dec')).toBeTruthy();
    expect(calendar().getByText('2024')).toBeTruthy();
    expect(marked()).toEqual([]);
  });

  it('takes a day that does not exist for none', () => {
    draw('2025-02-31');
    fireEvent.press(field('Select date...'));
    expect(marked()).toEqual([]);
  });
});

describe('the name of the field', () => {
  it('is above it, and heads the calendar', () => {
    draw('2024-12-30');
    expect(screen.getByText('Start date')).toBeTruthy();
    fireEvent.press(field('30 December 2024'));
    expect(calendar().getByRole('header', { name: 'Start date' })).toBeTruthy();
  });

  it('is left to a page with a heading of its own, and kept for the calendar and a screen reader', () => {
    draw('2024-12-30', { hideLabel: true });
    expect(screen.queryByText('Start date')).toBeNull();
    fireEvent.press(field('30 December 2024'));
    expect(calendar().getByRole('header', { name: 'Start date' })).toBeTruthy();
  });
});
