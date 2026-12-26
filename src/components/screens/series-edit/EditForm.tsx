// Editing a series or one of its dates: the fields, and the button that saves.
// Lifted out of `app/community-life/series/edit/[id].tsx` when one date got the same form.

import React from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { TownPicker } from '@/components/forms/TownPicker';
import { Input } from '@/components/Input';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter } from '@/components/layout/gutter';
import type { Typed } from '@/components/screens/series-edit/useTyped';
import { MAX_SUMMARY } from '@/lib/api/community-life-api';
import { seriesEndNote, type EditSource, type SeriesEditForm } from '@/lib/api/event-series-edit';

/** The form as its screen's hook keeps it. */
export interface Editing {
  source: EditSource;
  typed: Typed;
  /** Which days it is about: the pattern of a series, or the day of one date. */
  when: string;
  /** What has to be put right before it can be saved. */
  problem: string | null;
  hasChanges: boolean;
  isSaving: boolean;
  onSave: () => void;
}

interface EditFormProps {
  thing: 'series' | 'date';
  editing: Editing;
  /** What this form cannot change, said at its end. */
  footnote: string;
}

export function EditForm({ thing, editing, footnote }: EditFormProps) {
  const bottomInset = useBottomInset();
  const { source, typed, when, problem, hasChanges, isSaving, onSave } = editing;
  const { form, change, changeTown } = typed;

  const venueLine = (line: keyof SeriesEditForm['venue'], label: string) => (
    <Input
      label={label}
      value={form.venue[line]}
      onChangeText={(value) => change({ venue: { ...form.venue, [line]: value } })}
      className="mb-4"
    />
  );

  const contactLine = (
    line: keyof SeriesEditForm['contact'],
    label: string,
    keyboard: 'phone-pad' | 'email-address' | 'url'
  ) => (
    <Input
      label={label}
      placeholder={keyboard === 'url' ? 'https://' : undefined}
      value={form.contact[line]}
      onChangeText={(value) => change({ contact: { ...form.contact, [line]: value } })}
      keyboardType={keyboard}
      autoCapitalize="none"
      className="mb-4"
    />
  );

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1">
      <ScrollView className="flex-1 pt-2" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Gutter className="pb-8">
          <Input
            label="Title"
            value={form.title}
            onChangeText={(title) => change({ title })}
            maxLength={200}
            className="mb-4"
          />
          <Input
            label="Summary"
            placeholder="The one line shown on event cards"
            value={form.summary}
            onChangeText={(summary) => change({ summary })}
            maxLength={MAX_SUMMARY}
            multiline
            rows={2}
            className="mb-4"
          />
          <Input
            label="Description (optional)"
            value={form.description}
            onChangeText={(description) => change({ description })}
            multiline
            rows={5}
            className="mb-4"
          />

          <SectionLabel>When</SectionLabel>
          <Text className="text-sm font-semibold text-content-primary mb-3">{when}</Text>
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Input
                label="Starts"
                placeholder="18:30"
                value={form.starts}
                onChangeText={(starts) => change({ starts })}
              />
            </View>
            <View className="flex-1">
              <Input label="Ends" placeholder="20:00" value={form.ends} onChangeText={(ends) => change({ ends })} />
            </View>
          </View>
          <Hint>
            {[seriesEndNote(source, form), `The times are in the ${source.timeZoneId} time zone.`]
              .filter(Boolean)
              .join(' ')}
          </Hint>

          <SectionLabel>Where</SectionLabel>
          {source.attendanceMode === 'Online' ? (
            <Hint>{`This ${thing} is online, so it has no address.`}</Hint>
          ) : (
            <>
              {/* The form for a new series asks for neither a name, a second line nor a postcode.
                  One set elsewhere can be put right here, or it would follow the series to the next
                  address. */}
              {source.venue.name ? venueLine('name', 'Venue name') : null}
              {venueLine('addressLine1', 'Address')}
              {source.venue.addressLine2 ? venueLine('addressLine2', 'Address line 2') : null}
              {venueLine('landmark', 'Landmark (optional)')}
              {source.venue.postalCode ? venueLine('postalCode', 'Postcode') : null}
              <TownPicker
                label="Town"
                value={form.town.cityName}
                countryCode={source.location.countryCode}
                onChange={changeTown}
                testID="series-edit-town"
              />
              <Input
                label="Area (optional)"
                value={form.area}
                onChangeText={(area) => change({ area })}
                className="mb-6"
              />
            </>
          )}

          <SectionLabel>How many can come</SectionLabel>
          <Input
            label={thing === 'series' ? 'Places per date (optional)' : 'Places (optional)'}
            placeholder="No limit"
            value={form.capacity}
            onChangeText={(capacity) => change({ capacity })}
            keyboardType="number-pad"
          />
          <Hint>
            {[
              source.capacity ? 'A limit can be changed here, but not removed.' : 'Leave it empty for no limit.',
              // For one date this is said in the question, where it is about the later ones.
              thing === 'series' && 'A date with more people already going stays as it is.',
            ]
              .filter(Boolean)
              .join(' ')}
          </Hint>

          <SectionLabel>How to reach you</SectionLabel>
          {contactLine('phone', 'Phone (optional)', 'phone-pad')}
          {contactLine('whatsApp', 'WhatsApp (optional)', 'phone-pad')}
          {contactLine('email', 'Email (optional)', 'email-address')}
          {contactLine('website', 'Website (optional)', 'url')}

          <Hint>{footnote}</Hint>
        </Gutter>
      </ScrollView>

      <Gutter
        className="py-4 border-t border-faint bg-surface-card"
        style={{ paddingBottom: Math.max(16, bottomInset) }}
      >
        {problem ? <Text className="text-xs font-semibold text-content-muted mb-3">{problem}</Text> : null}
        <Button
          label="Save changes"
          isLoading={isSaving}
          disabled={problem !== null || !hasChanges || isSaving}
          onPress={onSave}
        />
      </Gutter>
    </KeyboardAvoidingView>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3" accessibilityRole="header">
      {children}
    </Text>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <Text className="text-xs text-content-muted mt-2 mb-6 leading-relaxed">{children}</Text>;
}
