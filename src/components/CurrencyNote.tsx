// Stands where a "Currency" chip row used to be (13 Oct 2026): it tells the
// member what their prices are in, and offers no choice. See member-currency.

import React from 'react';
import { Text } from 'react-native';

import type { MemberCurrency } from '@/lib/domain/member-currency';
import { allCountries } from '@/lib/reference/countries';
import { Card } from '@/components/Card';

export function CurrencyNote({ currency }: { currency: MemberCurrency }) {
  const country = allCountries.find((item) => item.code === currency.countryCode)?.name;

  return (
    <Card
      variant="inset"
      padding="none"
      className="flex-row items-center px-3 py-2 mb-4"
      accessibilityRole="text"
    >
      <Text className="text-xs font-bold text-content-secondary">
        {currency.isKnown && country
          ? `Prices are in ${currency.code}, the currency of ${country}.`
          : `Prices are in ${currency.code}.`}
      </Text>
    </Card>
  );
}
