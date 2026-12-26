import React from 'react';
import { Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { Toggle } from '@/components/Toggle';

/** Whether there is anything to pay to come to an event, in words. */
export const entryCostWords = (isFree: boolean) => (isFree ? 'Free entry' : 'Pay on the door');

/**
 * Asks whether there is anything to pay, and not how much.
 *
 * The server has no field for an amount: "paid events and ticketing are explicitly out of scope,
 * and a price field would be the first half of a payment system". Two forms have asked for one all
 * the same, and an event that costs something was published as free.
 */
export function EntryCostField({
  isFree,
  onChange,
  labelClassName,
}: {
  isFree: boolean;
  onChange: (isFree: boolean) => void;
  /** The look of the labels around it, which is not the same on both forms. */
  labelClassName: string;
}) {
  return (
    <View>
      <Text className={labelClassName}>Is there anything to pay at the door?</Text>
      <Card variant="inset" className="flex-row items-center justify-between">
        <Text className="text-xs font-bold text-content-strong">{entryCostWords(isFree)}</Text>
        <Toggle
          value={!isFree}
          onValueChange={(charge) => onChange(!charge)}
          accessibilityLabel="Charge on the door"
        />
      </Card>
      <Text className="text-[11px] text-content-muted font-medium mt-1.5 leading-relaxed">
        Diaspora does not handle event payments, so an amount cannot be listed here. Say what it costs where
        you describe the event, and collect it yourself.
      </Text>
    </View>
  );
}
