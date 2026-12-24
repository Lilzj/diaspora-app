// ─────────────────────────────────────────────────────────────────────────────
// Set up a membership programme (16 Dec 2026)
//
// **Until this screen, no organisation could take members through Diaspora.**
// The app could show a programme, its tiers, an application and a membership,
// and the server could save one (`PUT /communities/{id}/membership`), but
// nothing called the save. Every membership screen had nothing to show.
//
// One form for both cases: it opens a programme when the organisation has none
// (the read answers 404), and rewrites it when it has one. The rules of the
// write (tiers replaced wholesale, a free tier has no price, an age rule cannot
// be sent back) live in `lib/domain/membership-programme-form.ts`.
//
// Only somebody whose role includes managing tiers sees the form: its owner and
// administrators. The server checks the same capability and answers 403
// otherwise; the refusal here saves a form that could never be saved.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/design-system';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Toggle } from '@/components/Toggle';
import { CurrencyNote } from '@/components/CurrencyNote';
import {
  Card,
  ChipRow,
  CommunityScreen,
  EmptyState,
  InlineRefusal,
  PrimaryButton,
  SecondaryButton,
  Section,
} from '@/components/community';
import { FinancialErrorInline } from '@/components/financial';
import { Gutter } from '@/components/layout/gutter';
import {
  useMembershipProgramme,
  useMyOrganizations,
  useOrganizationCapabilities,
  useSaveMembershipProgramme,
} from '@/hooks/community-life';
import { useMemberCurrency } from '@/lib/domain/member-currency';
import { whoseRoleIncludes } from '@/lib/domain/organization-permissions';
import {
  PROGRAMME_LIMITS,
  canRemoveTier,
  draftFromProgramme,
  emptyProgramme,
  emptyTier,
  parseCapacity,
  parsePrice,
  stillNeeded,
  tiersWithAgeRules,
  toSaveRequest,
  withRecommended,
  type ProgrammeDraft,
  type TierDraft,
} from '@/lib/domain/membership-programme-form';
import type { FinancialError } from '@/lib/transport/financial-errors';
import type { BillingPeriod, MembershipVisibility } from '@/types/community-advanced';

const VISIBILITIES: { value: MembershipVisibility; label: string }[] = [
  { value: 'Public', label: 'Anyone' },
  { value: 'Unlisted', label: 'People with the link' },
  { value: 'Private', label: 'Members only' },
  { value: 'InviteOnly', label: 'By invitation' },
];

const PERIODS: { value: BillingPeriod; label: string }[] = [
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Yearly', label: 'Yearly' },
  { value: 'OneOff', label: 'Once' },
  { value: 'Lifetime', label: 'For life' },
];

export default function MembershipProgrammeSetupScreen() {
  const { organizationId } = useLocalSearchParams<{ organizationId?: string }>();
  const { tokens } = useTheme();
  const memberCurrency = useMemberCurrency();

  const { capabilities, isLoading: isLoadingCapabilities } = useOrganizationCapabilities(organizationId);
  const { data: organizations } = useMyOrganizations();
  const { programme, isLoading: isLoadingProgramme, error, refetch } = useMembershipProgramme(organizationId);
  const save = useSaveMembershipProgramme();

  // No programme yet is an answer, not a failure: the form opens one.
  const hasNone = error?.kind === 'notFound';
  const loadError = error && !hasNone ? error : null;

  const [draft, setDraft] = useState<ProgrammeDraft>(() => emptyProgramme(memberCurrency.code));
  const [loadedFrom, setLoadedFrom] = useState<string | null>(null);
  const [showValidation, setShowValidation] = useState(false);

  // The saved programme, once, when it arrives: never over what the organiser
  // typed. Adjusted while rendering rather than in an effect, so the form never
  // paints a frame of empty fields over a programme that has already loaded.
  if (programme && loadedFrom !== programme.organizationId) {
    setLoadedFrom(programme.organizationId);
    setDraft(draftFromProgramme(programme, memberCurrency.code));
  }

  const organisationName =
    programme?.organizationName ??
    organizations.find((organization) => organization.organizationId === organizationId)?.name;

  const needs = stillNeeded(draft);
  const ageRules = tiersWithAgeRules(draft);
  const isEditing = Boolean(programme);

  const setTier = (index: number, change: Partial<TierDraft>) =>
    setDraft((current) => ({
      ...current,
      tiers: current.tiers.map((tier, position) => (position === index ? { ...tier, ...change } : tier)),
    }));

  const submit = () => {
    if (!organizationId || ageRules.length > 0) return;
    if (needs.length > 0) {
      setShowValidation(true);
      return;
    }
    save.mutate(toSaveRequest(organizationId, draft), {
      onSuccess: () => router.replace(`/community-life/membership/${organizationId}` as never),
    });
  };

  const field = (
    label: string,
    value: string,
    onChange: (text: string) => void,
    options: {
      hint?: string;
      multiline?: boolean;
      keyboard?: 'default' | 'number-pad' | 'decimal-pad';
      required?: boolean;
      invalid?: boolean;
    } = {}
  ) => (
    <View className="mb-4">
      <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold mb-1">
        {label}
        {options.required ? ' *' : ''}
      </Text>
      <Input
        accessibilityLabel={`${label}${options.required ? ', required' : ', optional'}`}
        accessibilityHint={options.hint}
        value={value}
        onChangeText={onChange}
        multiline={options.multiline}
        rows={3}
        keyboardType={options.keyboard ?? 'default'}
        placeholder={options.hint}
        error={showValidation && options.invalid ? 'Check this one.' : undefined}
      />
    </View>
  );

  const switchRow = (label: string, detail: string, value: boolean, onChange: (next: boolean) => void) => (
    <View className="flex-row items-start mb-4">
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={label} accessibilityHint={detail} />
      <View className="ml-3 flex-1">
        <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold">
          {label}
        </Text>
        <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] mt-0.5 leading-relaxed">
          {detail}
        </Text>
      </View>
    </View>
  );

  const allowed = capabilities.canManageTiers;
  const ready = Boolean(organizationId) && allowed && !loadError;

  return (
    <CommunityScreen
      title={isEditing ? 'Membership programme' : 'Start a membership programme'}
      subtitle={organisationName}
      load={{
        isLoading: Boolean(organizationId) && (isLoadingCapabilities || isLoadingProgramme),
        error: loadError,
        onRetry: refetch,
      }}
      footer={
        ready ? (
          <View>
            {save.isError ? (
              <View className="mb-3">
                <FinancialErrorInline error={save.error as FinancialError} />
              </View>
            ) : null}
            {ageRules.length > 0 ? (
              <View className="mb-3">
                <InlineRefusal
                  icon="lock-closed-outline"
                  reason={`${ageRules.join(', ')} has an age rule this screen cannot keep. Saving here would erase the age, so it cannot be saved from this screen.`}
                />
              </View>
            ) : null}
            {showValidation && needs.length > 0 ? (
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: tokens.color.error.default }}
                className="text-[11px] font-bold mb-3"
              >
                Still needed: {needs.join(', ')}.
              </Text>
            ) : null}
            <PrimaryButton
              label={isEditing ? 'Save programme' : 'Open the programme'}
              icon="checkmark-circle-outline"
              busy={save.isPending}
              disabled={save.isPending || ageRules.length > 0}
              accessibilityHint={
                needs.length > 0 ? `Still needs ${needs.join(', ')}` : 'Saves the programme and its tiers'
              }
              onPress={submit}
            />
          </View>
        ) : null
      }
    >
      {!organizationId ? (
        <EmptyState
          icon="business-outline"
          title="No organisation chosen"
          body="Open this from your organisation's dashboard, so it knows which organisation's programme to set up."
        />
      ) : !allowed ? (
        <EmptyState
          icon="lock-closed-outline"
          title={`Only its ${whoseRoleIncludes('canManageTiers')} can change this`}
          body="They set an organisation's membership tiers and prices. Ask one of them if something here should change."
        />
      ) : (
        <>
          <Section title="The programme">
            <Gutter>
              {field('What members join for', draft.summary, (summary) => setDraft({ ...draft, summary }), {
                hint: 'What belonging means: what members get, and what is asked of them.',
                multiline: true,
                required: true,
                invalid: !draft.summary.trim() || draft.summary.trim().length > PROGRAMME_LIMITS.summary,
              })}

              <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold mb-2">
                Who can find it
              </Text>
              <ChipRow
                accessibilityLabel="Who can find the programme"
                options={VISIBILITIES}
                value={draft.visibility}
                onChange={(visibility) => setDraft({ ...draft, visibility })}
              />
              <View className="h-4" />

              {switchRow(
                'Taking new members',
                'Off, the programme stays on your page but nobody can apply.',
                draft.isOpen,
                (isOpen) => setDraft({ ...draft, isOpen })
              )}
              {switchRow(
                'Review each application',
                'On, somebody with the role approves each member. Off, people who meet the requirements join straight away.',
                draft.requiresApproval,
                (requiresApproval) => setDraft({ ...draft, requiresApproval })
              )}
            </Gutter>
          </Section>

          <Section title="Tiers" subtitle="At least one. Leave the price empty for a free tier.">
            <Gutter>
              <CurrencyNote currency={memberCurrency} />
              <View className="h-3" />

              {draft.tiers.map((tier, index) => (
                <Card key={tier.tierId ?? `new-${index}`} style={{ marginBottom: 12 }}>
                  <View className="flex-row items-center justify-between mb-2">
                    <Text
                      style={{ color: tokens.color.text.placeholder }}
                      className="text-[11px] font-bold uppercase tracking-widest"
                    >
                      Tier {index + 1}
                    </Text>
                    {canRemoveTier(draft, index) ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove tier ${index + 1}`}
                        hitSlop={14}
                        onPress={() =>
                          setDraft({ ...draft, tiers: draft.tiers.filter((_, position) => position !== index) })
                        }
                      >
                        <Icon name="trash-outline" size="xs" tone="error" />
                      </Pressable>
                    ) : null}
                  </View>

                  {tier.filledCount > 0 ? (
                    <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] mb-3">
                      {tier.filledCount.toLocaleString()} {tier.filledCount === 1 ? 'member' : 'members'} on
                      this tier, so it can be changed but not removed. Turn off new members to close it.
                    </Text>
                  ) : null}

                  {field('Name', tier.name, (name) => setTier(index, { name }), {
                    hint: 'Standard, Family, Student',
                    required: true,
                    invalid: !tier.name.trim() || tier.name.trim().length > PROGRAMME_LIMITS.tierName,
                  })}
                  {field('What it includes', tier.description, (description) => setTier(index, { description }), {
                    hint: 'A sentence or two about this tier',
                    multiline: true,
                  })}
                  {field(`Price, in ${tier.currency}`, tier.price, (price) => setTier(index, { price }), {
                    hint: 'Empty for a free tier',
                    keyboard: 'decimal-pad',
                    invalid: parsePrice(tier.price) === 'invalid',
                  })}

                  <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold mb-2">
                    How often it is paid
                  </Text>
                  <ChipRow
                    accessibilityLabel={`How often tier ${index + 1} is paid`}
                    options={PERIODS}
                    value={tier.billingPeriod}
                    onChange={(billingPeriod) => setTier(index, { billingPeriod })}
                  />
                  <View className="h-4" />

                  {field('Places', tier.capacity, (capacity) => setTier(index, { capacity }), {
                    hint: 'Empty for no limit',
                    keyboard: 'number-pad',
                    invalid: parseCapacity(tier.capacity) === 'invalid',
                  })}
                  {field('Benefits', tier.benefits, (benefits) => setTier(index, { benefits }), {
                    hint: 'One per line',
                    multiline: true,
                  })}

                  {switchRow(
                    'Recommend this tier',
                    'Shown first, and marked as the one most people choose.',
                    tier.isRecommended,
                    (recommended) => setDraft(withRecommended(draft, index, recommended))
                  )}

                  {tier.requirements.length > 0 ? (
                    <Text style={{ color: tokens.color.text.secondary }} className="text-[11px]">
                      Requirements, kept as they are: {tier.requirements.map((rule) => rule.label).join(', ')}.
                    </Text>
                  ) : null}
                </Card>
              ))}

              <SecondaryButton
                label="Add a tier"
                icon="add"
                disabled={draft.tiers.length >= PROGRAMME_LIMITS.tiers}
                onPress={() => setDraft({ ...draft, tiers: [...draft.tiers, emptyTier(memberCurrency.code)] })}
              />
            </Gutter>
          </Section>
        </>
      )}
    </CommunityScreen>
  );
}
