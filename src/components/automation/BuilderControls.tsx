// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Builder controls (Frontend Phase 18, §7 · §33 · §62)
//
// The WHEN / IF / THEN pickers, and the schedule editor.
//
// ── §7's requirement, and the design decision it forces ──────────────────────
//
// *"The UI must be understandable to ordinary users. Do not expose raw JSON
// rules to normal users."*
//
// So a condition is not rendered as `{ key, operator, value }`. It is rendered
// as a sentence with the value as the only editable part, and the operator is
// chosen from a list of English phrases. The member reads "Country is Nigeria"
// and taps "Nigeria" — they never meet the word `equals`.
//
// The consequence is that the editors are keyed on **`valueKind`, not on
// condition key**. There are twelve value kinds and twenty-odd conditions, so
// adding a condition adds no UI at all — which is what stops §33's builder
// growing a special case per entry in §9's list.
//
// ── §62, and the two decisions that matter most ──────────────────────────────
//
// **Every option is a real `accessibilityRole="radio"` or `"checkbox"` with
// `accessibilityState`**, not a styled `View`. A picker built from pressable
// boxes looks identical and is unusable with a screen reader, which is the
// single most common accessibility failure in a custom picker.
//
// **Selection is never indicated by colour alone.** Every selected option
// carries a check glyph as well as a fill or a border, and its accessibility
// state says `checked`.
// ─────────────────────────────────────────────────────────────────────────────

import React, { memo, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/design-system';
import { Chip, FilterChips } from '@/components/Chip';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { ListError, ListLoading } from '@/components/ListState';
import { useAutomationAccess } from '@/hooks/automation';
import { automationKeys, scopeTokenFor } from '@/lib/automation/query-keys';
import { useAuthStore } from '@/store/auth';
import { allCountries } from '@/lib/reference/countries';
import {
  resolvePartSupport,
  type ServedSupportLookup,
} from '@/lib/automation/served-support';
import { OPERATOR_LABELS } from '@/lib/automation/conditions';
import { REMINDER_OFFSETS, describeOffset } from '@/lib/automation/schedule';
import { firesInBackground } from '@/lib/automation/triggers';
import type {
  AutomationActionDefinition,
  AutomationCondition,
  AutomationConditionDefinition,
  AutomationFrequency,
  AutomationSchedule,
  AutomationScope,
  AutomationTriggerDefinition,
} from '@/types/automation';
import { isLimitedSupport, SupportBadge } from './AutomationNotices';
import { Card } from '@/components/Card';
import { WEEKDAY_NAMES } from '@/lib/domain/date-words';

// ═════════════════════════════════════════════════════════════════════════════
// SHARED — the option row every picker is built from
// ═════════════════════════════════════════════════════════════════════════════

interface OptionRowProps {
  label: string;
  description?: string | null;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  disabledReason?: string | null;
  trailing?: React.ReactNode;
  role?: 'radio' | 'checkbox';
  testID?: string;
}

/**
 * One selectable option.
 *
 * The whole builder is made of these. A real `radio`/`checkbox` role with
 * `accessibilityState` rather than a styled box — see the file header.
 */
const OptionRow = memo(function OptionRow({
  label,
  description,
  selected,
  onPress,
  disabled = false,
  disabledReason,
  trailing,
  role = 'radio',
  testID,
}: OptionRowProps) {
  const { tokens } = useTheme();

  return (
    <ChoiceCard
      title={label}
      description={description ?? undefined}
      selected={selected}
      onPress={onPress}
      multiple={role === 'checkbox'}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityHint={disabled ? (disabledReason ?? 'Not available') : (description ?? undefined)}
      className="mb-2"
      testID={testID}
    >
      {disabled && disabledReason ? (
        <Text
          style={{ color: tokens.color.warning.default }}
          className="text-[11px] font-bold mt-1.5"
        >
          {disabledReason}
        </Text>
      ) : null}

      {trailing ? <View className="mt-2 self-start">{trailing}</View> : null}
    </ChoiceCard>
  );
});

// ═════════════════════════════════════════════════════════════════════════════
// TRIGGER PICKER — §8 · §33
// ═════════════════════════════════════════════════════════════════════════════

export interface TriggerPickerProps {
  triggers: AutomationTriggerDefinition[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  /**
   * What the deployment says it can observe — Phase 5.
   *
   * **Every badge here used to come from `trigger.support`, a constant compiled
   * into the app.** Measured against the live catalogue on 11 Sep 2026: 43 of
   * the 49 triggers this build declares `BACKEND_GAP` are served by the
   * deployment, and the builder told a member each one was not connected while
   * offering it. `useAutomationCatalog` had been fetching the answer since Wave
   * C-06 and only the template gallery read it.
   *
   * Optional, and absent means "use what this build declared". A catalogue that
   * has not answered yet must not repaint every badge through a wrong state on
   * the way, and one that cannot answer at all must not empty the builder.
   */
  servedSupport?: ServedSupportLookup;
  /**
   * The scope `triggers` were filtered for, by the member's capability set in it.
   *
   * Given, an empty list is called empty only once that set has answered: see
   * `UnlistedTriggers`. Absent, the list is taken as it comes.
   */
  scope?: AutomationScope;
}

export function TriggerPicker({
  triggers,
  selectedKey,
  onSelect,
  servedSupport,
  scope,
}: TriggerPickerProps) {
  if (triggers.length === 0) return scope ? <UnlistedTriggers scope={scope} /> : <NoTriggers />;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="What starts this automation"
      testID="automation-trigger-picker"
    >
      {triggers.map((trigger) => {
        const support = servedSupport
          ? resolvePartSupport(servedSupport, 'trigger', trigger.key, trigger.support)
          : trigger.support;

        return (
          <OptionRow
            key={trigger.key}
            label={trigger.label}
            description={
              // The background caveat is appended to the description rather than
              // rendered separately, so a screen reader hears it as part of the
              // option. §8: a member should know before choosing that a
              // device-local trigger cannot fire while the app is closed.
              firesInBackground(trigger)
                ? trigger.description
                : `${trigger.description} Runs only while Diaspora is open.`
            }
            selected={selectedKey === trigger.key}
            onPress={() => onSelect(trigger.key)}
            // Marked only when it does not fully work: see `isLimitedSupport`.
            trailing={isLimitedSupport(support) ? <SupportBadge support={support} compact /> : undefined}
            testID={`automation-trigger-option-${trigger.key}`}
          />
        );
      })}
    </View>
  );
}

/** The capability set answered, and grants no trigger for this kind of automation. */
function NoTriggers() {
  const { tokens } = useTheme();

  return (
    <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold leading-relaxed">
      There are no triggers available for this kind of automation.
    </Text>
  );
}

/**
 * An empty trigger list, called empty only once the capability set has answered
 * (held-reads audit, 20 Dec 2026).
 *
 * Every trigger needs the member's capability set, so the list is empty until
 * the set arrives: `noAutomationAccess()` stands in for it, and grants nothing.
 * The builder said "There are no triggers available" on every visit while the
 * set was read, and for as long as the read was held or had failed. This reads
 * the screen's own query, so it asks the server nothing more.
 */
function UnlistedTriggers({ scope }: { scope: AutomationScope }) {
  const { access, isLoading } = useAutomationAccess(scope);
  const queryClient = useQueryClient();
  const memberId = useAuthStore((state) => state.user?.userId ?? null);

  if (access.provenance === 'server') return <NoTriggers />;
  if (isLoading) return <ListLoading label="Loading triggers" />;

  return (
    <ListError
      title="We could not check which triggers you can use"
      message="Check your connection and try again."
      onRetry={() =>
        void queryClient.refetchQueries({ queryKey: automationKeys.capabilities(memberId, scopeTokenFor(scope)) })
      }
    />
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// CONDITION EDITOR — §9 · §33
// ═════════════════════════════════════════════════════════════════════════════

export interface ConditionEditorProps {
  condition: AutomationCondition;
  definition: AutomationConditionDefinition;
  onChange: (condition: AutomationCondition) => void;
  onRemove: () => void;
}

/**
 * One condition, as a sentence.
 *
 * "Country **is** [Nigeria]" — the operator is a control only when the
 * condition genuinely offers more than one, because a picker with a single
 * option is a control that teaches somebody it does something.
 */
export function ConditionEditor({
  condition,
  definition,
  onChange,
  onRemove,
}: ConditionEditorProps) {
  const { tokens } = useTheme();

  const needsValue = condition.operator !== 'isTrue' && condition.operator !== 'isFalse';
  const isRange = condition.operator === 'between' || condition.operator === 'within';

  return (
    <Card padding="sm" className="mb-2" testID={`automation-condition-${condition.id}`}>
      <View className="flex-row items-center justify-between mb-2">
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-[13px] font-bold flex-1 pr-2"
        >
          {definition.label}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove the ${definition.label} condition`}
          onPress={onRemove}
          hitSlop={8}
        >
          <Icon name="close-circle" size="sm" tone="muted" />
        </Pressable>
      </View>

      {definition.operators.length > 1 ? (
        <FilterChips
          options={definition.operators.map((operator) => ({
            value: operator,
            label: OPERATOR_LABELS[operator] ?? operator,
          }))}
          value={condition.operator}
          onChange={(operator) =>
            onChange({ ...condition, operator, value: valueForOperator(condition.value, operator) })
          }
          size="sm"
          scroll={false}
          accessibilityLabel={`How to compare ${definition.label}`}
          className="mb-2"
        />
      ) : (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-semibold mb-2"
        >
          {OPERATOR_LABELS[condition.operator] ?? condition.operator}
        </Text>
      )}

      {needsValue ? (
        <ConditionValueEditor
          definition={definition}
          value={condition.value}
          secondaryValue={condition.secondaryValue ?? null}
          isRange={isRange}
          isList={condition.operator === 'includes' || condition.operator === 'excludes'}
          onChange={(value, secondaryValue) =>
            onChange({ ...condition, value, secondaryValue: secondaryValue ?? undefined })
          }
        />
      ) : null}

      {/* §9's server-evaluation rule, said out loud where the member is
          choosing. Without it, "checked by Diaspora" in a run detail later
          would arrive with no context. */}
      {definition.requiresServerEvaluation ? (
        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-bold mt-2 leading-relaxed"
        >
          Diaspora checks this on its own servers when the automation runs.
        </Text>
      ) : null}
    </Card>
  );
}

interface ConditionValueEditorProps {
  definition: AutomationConditionDefinition;
  value: AutomationCondition['value'];
  secondaryValue: string | number | null;
  isRange: boolean;
  /** "is one of" and "is not one of" take several values; the others take one. */
  isList: boolean;
  onChange: (value: AutomationCondition['value'], secondaryValue?: string | number | null) => void;
}

/**
 * The editor for a value, chosen by `valueKind`.
 *
 * Twelve kinds, twenty-odd conditions, one switch. See the file header for why
 * this is keyed on the kind rather than on the condition.
 */
function ConditionValueEditor({
  definition,
  value,
  secondaryValue,
  isRange,
  isList,
  onChange,
}: ConditionValueEditorProps) {
  const { tokens } = useTheme();

  if (definition.valueKind === 'country') {
    return <CountryValueEditor value={value} isList={isList} onChange={(next) => onChange(next)} />;
  }

  if (definition.valueKind === 'choice' && definition.choices) {
    const selectedValues = Array.isArray(value) ? value : value !== null ? [String(value)] : [];
    // The operator the member chose, not the ones the condition could take. A
    // condition offering both "is" and "is one of" used to let several values be
    // picked under "is" — sent as "a,b" and compared whole, so it never matched.
    const multiple = isList;

    return (
      <View
        accessibilityRole={multiple ? undefined : 'radiogroup'}
        accessibilityLabel={definition.label}
        className="flex-row flex-wrap"
      >
        {definition.choices.map((choice) => {
          const selected = selectedValues.includes(choice.value);
          return (
            <Chip
              key={choice.value}
              label={choice.label}
              icon={selected ? 'checkmark' : undefined}
              size="sm"
              selected={selected}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              onPress={() => {
                if (!multiple) {
                  onChange(choice.value);
                  return;
                }
                const next = selected
                  ? selectedValues.filter((entry) => entry !== choice.value)
                  : [...selectedValues, choice.value];
                onChange(next);
              }}
              className="mr-1.5 mb-1.5"
            />
          );
        })}
      </View>
    );
  }

  const isNumeric =
    definition.valueKind === 'number' ||
    definition.valueKind === 'money' ||
    definition.valueKind === 'distance';

  return (
    <View className="flex-row items-center">
      <Input
        size="sm"
        accessibilityLabel={definition.label}
        accessibilityHint={definition.unit ? `Measured in ${definition.unit}` : undefined}
        value={value === null || value === undefined ? '' : String(value)}
        onChangeText={(text) =>
          onChange(isNumeric ? (text === '' ? null : Number(text)) : text, secondaryValue)
        }
        keyboardType={isNumeric ? 'numeric' : 'default'}
        placeholder={placeholderFor(definition)}
        className="flex-1"
        testID={`automation-condition-value-${definition.key}`}
      />

      {definition.unit ? (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-bold ml-2"
        >
          {definition.unit}
        </Text>
      ) : null}

      {isRange ? (
        <>
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-[11px] font-bold mx-2"
          >
            and
          </Text>
          <Input
            size="sm"
            accessibilityLabel={`${definition.label}, upper value`}
            value={secondaryValue === null ? '' : String(secondaryValue)}
            onChangeText={(text) =>
              onChange(value, isNumeric ? (text === '' ? null : Number(text)) : text)
            }
            keyboardType={isNumeric ? 'numeric' : 'default'}
            className="flex-1"
          />
        </>
      ) : null}
    </View>
  );
}

/**
 * A condition's value, fitted to the operator it now has.
 *
 * "is" compares one value. A list left in place when a member switches from "is
 * one of" reaches the platform as "MU,NG" and is compared whole — a rule that
 * looks right and never matches — so the list keeps its first value.
 */
export function valueForOperator(
  value: AutomationCondition['value'],
  operator: string
): AutomationCondition['value'] {
  if (operator === 'includes' || operator === 'excludes') return value;
  if (!Array.isArray(value)) return value;
  return value[0] ?? null;
}

/**
 * The countries a condition names, as the codes it stores.
 *
 * A comma-joined string is how a list comes back from the platform — the
 * request carries one string per value and `includes` splits it on commas.
 */
function countryCodesIn(value: AutomationCondition['value']): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || value.trim() === '') return [];
  return value.split(',').map((code) => code.trim()).filter(Boolean);
}

/**
 * A country, chosen by name and stored as its code.
 *
 * **It was a text box saying "e.g. Mauritius"**, and the platform compares the
 * condition with the subject's `CountryCode` — `MU`. A member who did what the
 * box asked wrote a rule that could never match, and nothing said so: an
 * automation that looks right and never runs. Found on the device on 11 Sep
 * 2026. The codes are what the platform holds on every event, job and listing,
 * so the code is what is kept, and the name is only ever shown.
 */
export function CountryValueEditor({
  value,
  isList,
  onChange,
}: {
  value: AutomationCondition['value'];
  isList: boolean;
  onChange: (value: AutomationCondition['value']) => void;
}) {
  const { tokens } = useTheme();
  const [query, setQuery] = useState('');

  const chosen = countryCodesIn(value);
  const needsMore = isList || chosen.length === 0;

  const matches = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (search.length < 2) return [];

    return allCountries
      .filter(
        (country) =>
          !chosen.includes(country.code) &&
          (country.name.toLowerCase().includes(search) || country.code.toLowerCase() === search)
      )
      .slice(0, 6);
  }, [query, chosen]);

  const choose = (code: string) => {
    onChange(isList ? [...chosen, code] : code);
    setQuery('');
  };

  const remove = (code: string) => {
    const rest = chosen.filter((entry) => entry !== code);
    onChange(isList ? rest : null);
  };

  return (
    <View>
      {chosen.length > 0 ? (
        <View className="flex-row flex-wrap mb-1">
          {chosen.map((code) => {
            const country = allCountries.find((entry) => entry.code === code);

            return (
              <View
                key={code}
                style={{ backgroundColor: tokens.color.neutral[100] }}
                className="flex-row items-center rounded-full pl-2.5 pr-1.5 py-1.5 mr-1.5 mb-1.5"
              >
                <Text className="text-[12px] mr-1">{country?.flag ?? ''}</Text>
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-[12px] font-bold mr-1"
                >
                  {country?.name ?? code}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${country?.name ?? code}`}
                  onPress={() => remove(code)}
                  hitSlop={8}
                >
                  <Icon name="close-circle" size="xs" tone="muted" />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {needsMore ? (
        <>
          <Input
            variant="search"
            accessibilityLabel={isList ? 'Add a country' : 'Search for a country'}
            value={query}
            onChangeText={setQuery}
            placeholder={chosen.length > 0 ? 'Add another country' : 'Search countries'}
            autoCorrect={false}
            testID="automation-condition-value-country"
          />

          {matches.map((country) => (
            <Pressable
              key={country.code}
              accessibilityRole="button"
              accessibilityLabel={`Choose ${country.name}`}
              onPress={() => choose(country.code)}
              className="flex-row items-center px-2 py-2"
            >
              <Text className="text-[14px] mr-2">{country.flag}</Text>
              <Text style={{ color: tokens.color.text.primary }} className="text-[13px] font-bold">
                {country.name}
              </Text>
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}

function placeholderFor(definition: AutomationConditionDefinition): string {
  switch (definition.valueKind) {
    case 'community':
      return 'Choose a community';
    case 'neighbourhood':
      return 'e.g. Curepipe';
    case 'category':
      return 'e.g. Software';
    case 'money':
      return 'Amount';
    case 'distance':
      return 'Distance';
    case 'number':
      return 'Number';
    case 'time':
      return 'HH:MM';
    case 'date':
      return 'Date';
    default:
      return 'Value';
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// ACTION PICKER — §10 · §33
// ═════════════════════════════════════════════════════════════════════════════

export interface ActionPickerProps {
  actions: AutomationActionDefinition[];
  selectedKeys: string[];
  onToggle: (key: string) => void;
  /** Channels the member has switched on. Drives the §53 caveat. */
  enabledChannels: string[];
  /** What the deployment says it can do. See `TriggerPickerProps.servedSupport`. */
  servedSupport?: ServedSupportLookup;
}

export function ActionPicker({
  actions,
  selectedKeys,
  onToggle,
  enabledChannels,
  servedSupport,
}: ActionPickerProps) {
  const { tokens } = useTheme();

  if (actions.length === 0) {
    return (
      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-xs font-semibold leading-relaxed"
      >
        Choose a trigger first, and the things it can do will appear here.
      </Text>
    );
  }

  return (
    <View accessibilityLabel="What should happen" testID="automation-action-picker">
      {actions.map((action) => {
        const channelOff =
          action.notificationChannel !== null &&
          !enabledChannels.includes(action.notificationChannel);
        const support = servedSupport
          ? resolvePartSupport(servedSupport, 'action', action.key, action.support)
          : action.support;

        return (
          <OptionRow
            key={action.key}
            role="checkbox"
            label={action.label}
            description={
              // §53's caveat is appended rather than shown as an error: the
              // member's setting is a legitimate choice and the action is still
              // selectable — it just would not be delivered on that channel.
              channelOff
                ? `${action.description} You currently have this kind of notification switched off.`
                : action.description
            }
            selected={selectedKeys.includes(action.key)}
            onPress={() => onToggle(action.key)}
            // Marked only when it does not fully work: see `isLimitedSupport`.
            trailing={isLimitedSupport(support) ? <SupportBadge support={support} compact /> : undefined}
            testID={`automation-action-option-${action.key}`}
          />
        );
      })}
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SCHEDULE EDITOR — §41 · §42
// ═════════════════════════════════════════════════════════════════════════════

const FREQUENCIES: { value: AutomationFrequency; label: string }[] = [
  { value: 'once', label: 'Once' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
];

const DAY_SHORT = WEEKDAY_NAMES.map((day) => day.slice(0, 3));
const DAY_FULL = WEEKDAY_NAMES;

export interface ScheduleEditorProps {
  schedule: AutomationSchedule;
  onChange: (schedule: AutomationSchedule) => void;
  /** The next-occurrence preview, from the server or from the local estimate. */
  nextOccurrenceLabel: string | null;
  /** False when the estimate is the client's rather than the platform's. §41. */
  isAuthoritative: boolean;
}

export function ScheduleEditor({
  schedule,
  onChange,
  nextOccurrenceLabel,
  isAuthoritative,
}: ScheduleEditorProps) {
  const { tokens } = useTheme();

  if (schedule.frequency === 'eventRelative') {
    return (
      <EventOffsetEditor
        schedule={schedule}
        onChange={onChange}
        nextOccurrenceLabel={nextOccurrenceLabel}
      />
    );
  }

  const hour = schedule.hour ?? 9;
  const minute = schedule.minute ?? 0;

  return (
    <View testID="automation-schedule-editor">
      <FilterChips
        options={FREQUENCIES}
        value={schedule.frequency}
        onChange={(frequency) => onChange({ ...schedule, frequency })}
        size="sm"
        scroll={false}
        accessibilityLabel="How often"
        className="mb-3"
      />

      {schedule.frequency === 'weekly' ? (
        <View
          accessibilityLabel="Which days"
          className="flex-row flex-wrap mb-3"
        >
          {DAY_SHORT.map((day, index) => {
            const selected = schedule.daysOfWeek.includes(index);
            return (
              <Chip
                key={day}
                label={day}
                size="sm"
                selected={selected}
                accessibilityRole="checkbox"
                accessibilityLabel={DAY_FULL[index]}
                onPress={() =>
                  onChange({
                    ...schedule,
                    daysOfWeek: selected
                      ? schedule.daysOfWeek.filter((entry) => entry !== index)
                      : [...schedule.daysOfWeek, index].sort((a, b) => a - b),
                  })
                }
                className="mr-1.5 mb-1.5"
              />
            );
          })}
        </View>
      ) : null}

      {schedule.frequency === 'monthly' ? (
        <View className="mb-3">
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-[11px] font-bold mb-1.5"
          >
            Day of the month
          </Text>
          <Input
            size="sm"
            accessibilityLabel="Day of the month"
            value={schedule.dayOfMonth === null ? '' : String(schedule.dayOfMonth)}
            onChangeText={(text) =>
              onChange({ ...schedule, dayOfMonth: text === '' ? null : Number(text) })
            }
            keyboardType="numeric"
            placeholder="1–31"
          />
        </View>
      ) : null}

      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-[11px] font-bold mb-1.5"
      >
        Time
      </Text>
      <View className="flex-row items-center mb-3">
        {/* w-20, not the old w-16: the field's 16 px padding and 16 px type
            left two digits 22 px, which a larger system font overruns. */}
        <Input
          size="sm"
          accessibilityLabel="Hour, from 0 to 23"
          value={String(hour).padStart(2, '0')}
          onChangeText={(text) => onChange({ ...schedule, hour: text === '' ? null : Number(text) })}
          keyboardType="numeric"
          maxLength={2}
          className="w-20"
        />
        <Text style={{ color: tokens.color.text.primary }} className="text-base font-bold mx-1.5">
          :
        </Text>
        <Input
          size="sm"
          accessibilityLabel="Minute, from 0 to 59"
          value={String(minute).padStart(2, '0')}
          onChangeText={(text) =>
            onChange({ ...schedule, minute: text === '' ? null : Number(text) })
          }
          keyboardType="numeric"
          maxLength={2}
          className="w-20"
        />

        {/* §42: the zone is rendered next to the time, always. A schedule whose
            timezone is a screen away is a schedule somebody will misread. */}
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-bold ml-3 flex-1"
          numberOfLines={2}
        >
          {schedule.timezone.label}
        </Text>
      </View>

      {nextOccurrenceLabel ? (
        <Card
          variant="inset"
          padding="none"
          className="px-3 py-2.5"
          accessible
          accessibilityRole="text"
          accessibilityLabel={
            isAuthoritative
              ? `Next run: ${nextOccurrenceLabel}`
              : `If Diaspora could run this, the next time would be ${nextOccurrenceLabel}. This is an estimate.`
          }
        >
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold uppercase tracking-widest"
          >
            {/* §41: the client's estimate is never presented as the schedule. */}
            {isAuthoritative ? 'Next run' : 'Would be'}
          </Text>
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-xs font-bold mt-0.5"
          >
            {nextOccurrenceLabel}
          </Text>
        </Card>
      ) : null}
    </View>
  );
}

interface EventOffsetEditorProps {
  schedule: AutomationSchedule;
  onChange: (schedule: AutomationSchedule) => void;
  nextOccurrenceLabel: string | null;
}

/** §12's offsets. A separate editor because the choice is one list, not four. */
function EventOffsetEditor({ schedule, onChange, nextOccurrenceLabel }: EventOffsetEditorProps) {
  const { tokens } = useTheme();
  const current = schedule.eventOffset?.minutesBefore ?? 60 * 24;

  const label = useMemo(
    () => (schedule.eventOffset ? describeOffset(schedule.eventOffset) : null),
    [schedule.eventOffset]
  );

  return (
    <View testID="automation-offset-editor">
      <View accessibilityRole="radiogroup" accessibilityLabel="How long before">
        {REMINDER_OFFSETS.map((offset) => (
          <OptionRow
            key={offset.minutes}
            label={offset.label}
            selected={current === offset.minutes}
            onPress={() =>
              onChange({
                ...schedule,
                eventOffset: { minutesBefore: offset.minutes, anchor: 'start' },
              })
            }
            testID={`automation-offset-${offset.minutes}`}
          />
        ))}
      </View>

      <Card
        variant="inset"
        padding="none"
        className="px-3 py-2.5 mt-1"
        accessible
        accessibilityRole="text"
        accessibilityLabel={`This runs ${label ?? ''} in ${schedule.timezone.label}`}
      >
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-xs font-bold leading-relaxed"
        >
          {label}
        </Text>
        {/* §42's whole point, in one line: the offset is in the *event's* zone,
            so it stays right if the member travels. */}
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-semibold mt-0.5"
        >
          {schedule.timezone.label}
        </Text>
        {nextOccurrenceLabel ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold mt-1"
          >
            {nextOccurrenceLabel}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}
