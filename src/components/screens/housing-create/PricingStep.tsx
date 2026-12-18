// List a home, step 4: the rent and the lease.
// Lifted out of `app/housing/create.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text } from 'react-native';
import { Chip, FilterChips } from '@/components/Chip';
import { Input } from '@/components/Input';
import { DatePickerInput } from '@/components/DatePickerInput';
import { CurrencyNote } from '@/components/CurrencyNote';
import { AVAILABILITY_OPTIONS } from '@/components/screens/housing-create/form';
import type {
  AvailabilityCalendar,
} from '@/components/screens/housing-create/useAvailabilityCalendar';
import type { HousingCatalogue } from '@/components/screens/housing-create/useHousingCatalogue';
import type { HousingPricing } from '@/components/screens/housing-create/useHousingPricing';
import { valueWords } from '@/lib/domain/value-words';

const AVAILABILITY_CHIPS = AVAILABILITY_OPTIONS.map((opt) => ({ value: opt, label: valueWords(opt) }));

interface PricingStepProps {
  calendar: AvailabilityCalendar;
  catalogue: HousingCatalogue;
  pricing: HousingPricing;
}

export function PricingStep({ calendar, catalogue, pricing }: PricingStepProps) {
  const { setCalendarVisible } = calendar;
  const { leaseOptions } = catalogue;
  const {
    rent, setRent, memberCurrency, deposit, setDeposit, billsIncluded, setBillsIncluded,
    internetIncluded, setInternetIncluded, parkingAvailable, setParkingAvailable, leaseDuration,
    setLeaseDuration, availabilityDate, setAvailabilityDate,
  } = pricing;

  return (
    <View className="pb-8">
      <Text className="text-sm text-content-muted mb-6 leading-relaxed">
        Configure rent, required deposit, utility parameters, and availability date.
      </Text>

      <CurrencyNote currency={memberCurrency} />

      <Input
        label="Monthly rent amount"
        placeholder="e.g. 1500"
        value={rent}
        onChangeText={setRent}
        keyboardType="numeric"
        className="mb-4"
      />

      <Input
        label="Security deposit required"
        placeholder="e.g. 1500"
        value={deposit}
        onChangeText={setDeposit}
        keyboardType="numeric"
        className="mb-4"
      />

      {/* Utility switches */}
      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3">Amenities Included in Rent</Text>
      <View className="flex-row flex-wrap gap-2.5 mb-6">
        {([
          { label: 'Bills included', icon: 'flash-outline', value: billsIncluded, setter: setBillsIncluded },
          { label: 'Internet included', icon: 'wifi-outline', value: internetIncluded, setter: setInternetIncluded },
          { label: 'Parking included', icon: 'car-outline', value: parkingAvailable, setter: setParkingAvailable },
        ] as const).map((perk, i) => (
          <Chip
            key={i}
            label={perk.label}
            icon={perk.icon}
            size="sm"
            selected={perk.value}
            onPress={() => perk.setter(!perk.value)}
            accessibilityRole="checkbox"
          />
        ))}
      </View>

      {/* Lease */}
      <Text className="text-xs font-bold text-content-secondary mb-2">Lease length</Text>
      <FilterChips
        options={leaseOptions.map((opt) => ({ value: opt.key, label: opt.label }))}
        value={leaseDuration}
        onChange={setLeaseDuration}
        size="sm"
        scroll={false}
        accessibilityLabel="Lease length"
        className="mb-6"
      />

      {/* Move-in. A date that is none of the presets came from the calendar. */}
      <Text className="text-xs font-bold text-content-secondary mb-2">Availability date</Text>
      <FilterChips
        options={AVAILABILITY_CHIPS}
        value={
          ['Available Now', 'Available This Week', 'Available Next Month'].includes(availabilityDate)
            ? availabilityDate
            : 'Custom Date'
        }
        onChange={(opt) => {
          if (opt === 'Custom Date') {
            setCalendarVisible(true);
          } else {
            setAvailabilityDate(opt);
          }
        }}
        size="sm"
        scroll={false}
        accessibilityLabel="Availability date"
        className="mb-3"
      />

      {!['Available Now', 'Available This Week', 'Available Next Month'].includes(availabilityDate) && (
        <DatePickerInput
          label="Selected availability date"
          value={availabilityDate.match(/^\d{4}-\d{2}-\d{2}$/) ? availabilityDate : ''}
          onChangeDate={setAvailabilityDate}
          placeholder="Select custom availability date..."
        />
      )}
    </View>
  );
}
