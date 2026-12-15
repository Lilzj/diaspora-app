import React from 'react';
import { Switch } from 'react-native';
import { fixedColours, useSchemeColours } from '@/design-system';

/**
 * An on/off switch.
 *
 * Switches were amber when on in some screens, teal in others and the
 * platform's default elsewhere (VI-063). A selection control is teal when on
 * (OD-3), so every switch comes through here.
 */
interface ToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  /** What the switch turns on, for a screen reader. Required: a switch has no words of its own. */
  accessibilityLabel: string;
  accessibilityHint?: string;
  testID?: string;
}

export function Toggle({ value, onValueChange, disabled, accessibilityLabel, accessibilityHint, testID }: ToggleProps) {
  const colours = useSchemeColours();

  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      // Off, the track is the switch's shape: `edge`, 3:1 or more on every surface
      // (WCAG 1.4.11). It was `line`, 1.5:1, so a switch that was off all but vanished.
      trackColor={{ false: colours.edge, true: colours['selection-control'] }}
      thumbColor={fixedColours.white}
      ios_backgroundColor={colours.edge}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      testID={testID}
    />
  );
}
