import React from 'react';
import { Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { Input } from '@/components/Input';
import { Toggle } from '@/components/Toggle';
import { entryCostProblem, entryCostToSend, entryCostWords, type EntryCost } from '@/lib/community/entry-cost';
import { useMemberCurrency } from '@/lib/domain/member-currency';

/**
 * Asks whether people pay to come, and how much (1 Jan 2027).
 *
 * A new price is in the organiser's own currency, like the price of anything they sell. One that the
 * event has already keeps its currency: whoever edits it may live somewhere else by now.
 */
export function EntryCostField({
  cost,
  onChange,
  labelClassName,
  isForOrganisation = false,
  isChecked = false,
}: {
  cost: EntryCost;
  onChange: (cost: EntryCost) => void;
  /** The look of the labels around it, which is not the same on every form. */
  labelClassName: string;
  /** What people pay goes to the organisation, and not to whoever makes the event. */
  isForOrganisation?: boolean;
  /** Says under the price what is wrong with it, on a form that says so once somebody tries to save. */
  isChecked?: boolean;
}) {
  const own = useMemberCurrency();
  const currency = cost.currency || own.code;

  return (
    <View>
      <Text className={labelClassName}>Do people pay to come?</Text>
      <Card variant="inset" className="flex-row items-center justify-between">
        <Text className="text-xs font-bold text-content-strong">
          {entryCostWords(entryCostToSend({ ...cost, currency }))}
        </Text>
        <Toggle
          value={!cost.isFree}
          onValueChange={(isPaid) => onChange({ ...cost, isFree: !isPaid })}
          accessibilityLabel="People pay to come"
        />
      </Card>
      {cost.isFree ? null : (
        <>
          <Input
            label={`Price per person in ${currency} (optional)`}
            placeholder="500"
            value={cost.price}
            onChangeText={(price) => onChange({ ...cost, price, currency })}
            keyboardType="decimal-pad"
            error={(isChecked && entryCostProblem(cost)) || undefined}
            className="mt-3"
          />
          <Text className="text-[11px] text-content-muted font-medium mt-1.5 leading-relaxed">
            {isForOrganisation
              ? 'People who are going pay it from their Diaspora wallet into the wallet of the organisation. Leave it empty if they pay at the door.'
              : 'People who are going pay it from their Diaspora wallet into yours. Leave it empty if they pay at the door.'}
          </Text>
        </>
      )}
    </View>
  );
}
