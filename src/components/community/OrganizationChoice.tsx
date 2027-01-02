// ─────────────────────────────────────────────────────────────────────────────
// Whom a poll, an opportunity, a campaign or an event is for — 23 Dec 2026
//
// What the four forms draw of `useOrganizationChoice`. Two are only for
// organisations: `OrganizationNeeded` stands in place of the form while there is
// none to offer, and `OrganizationChips` is the row at its top. Two are for
// whoever fills them in as well: `OrganizationOrMe` is the whole section.
//
// The words that differ between the four are in `lib/domain/organization-forms`.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Gutter } from '@/components/layout/gutter';
import { ListEmpty, ListError, ListLoading } from '@/components/ListState';
import { Notice } from '@/components/Notice';
import type { OrganizationChoice } from '@/hooks/community-life';
import {
  ORGANIZATION_FORMS,
  roleDoesNotInclude,
  whyNotNow,
  type OrganizationForm,
} from '@/lib/domain/organization-forms';
import { ChipRow, InlineRefusal, Section } from './CommunityPrimitives';

/**
 * Stands where organisations would be offered, or the button for something only they can make, when
 * the app could not find out whether there are any. With nothing there, somebody who runs one would
 * take it that they may not.
 */
export function OrganizationsUnchecked({
  form,
  isChecking,
  onRetry,
  className,
}: {
  form: OrganizationForm;
  /** It is being asked again. */
  isChecking: boolean;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <Notice
      tone="warning"
      icon="cloud-offline-outline"
      title={`We could not check whether you can ${ORGANIZATION_FORMS[form].can} for an organisation`}
      actions={[{ label: 'Try again', onPress: onRetry, isLoading: isChecking }]}
      accessibilityLiveRegion="polite"
      className={className}
    >
      Check your connection and try again.
    </Notice>
  );
}

/**
 * Stands in place of a form that is only for organisations, and says why there is none to offer.
 *
 * What is wrong with somebody's account is not here: the shell says it before the form.
 */
export function OrganizationNeeded({
  choice: { form, standing, stopped, checkAgain },
  why,
}: {
  choice: OrganizationChoice;
  /** Why it takes an organisation, for somebody who belongs to none. */
  why: string;
}) {
  const { can } = ORGANIZATION_FORMS[form];

  switch (standing) {
    case 'unchecked':
      // Unanswered is not "you have none" (held-reads audit, 20 Dec 2026): a failed read told
      // somebody who runs an organisation to register one.
      return (
        <ListError
          title={`We could not check whether you can ${can}`}
          message="Your organisations could not be loaded. Check your connection and try again."
          onRetry={checkAgain}
        />
      );
    case 'notIncluded':
      return <ListEmpty icon="lock-closed-outline" {...roleDoesNotInclude(form)} />;
    case 'stopped':
      return (
        <Gutter className="pt-4">
          <OrganizationsStopped form={form} stopped={stopped} />
        </Gutter>
      );
    case 'none':
      return (
        <ListEmpty
          icon="business-outline"
          title="You need an organisation"
          message={why}
          action={{ label: 'Register an organisation', onPress: () => router.push('/community-life/org/create') }}
        />
      );
    default:
      return null;
  }
}

/** The organisations offered, "Me" before them where the form can be for that, and which is chosen. */
export function OrganizationChips({
  choice: { form, standing, organizations, stopped, organizationId, orThemself, choose },
  accessibilityLabel,
  isNeeded = false,
}: {
  choice: OrganizationChoice;
  accessibilityLabel: string;
  /** Somebody tried to save it with nobody chosen. */
  isNeeded?: boolean;
}) {
  const isAnswered = standing !== 'checking' && standing !== 'unchecked';
  const problem = isAnswered
    ? `You cannot ${ORGANIZATION_FORMS[form].can} for the organisation that was chosen. Choose again.`
    : isNeeded
      ? 'This one is needed.'
      : null;

  return (
    <>
      <ChipRow
        accessibilityLabel={accessibilityLabel}
        options={[
          ...(orThemself ? [{ value: '', label: 'Me' }] : []),
          ...organizations.map(({ organizationId: value, name }) => ({ value, label: name })),
        ]}
        value={organizationId}
        onChange={choose}
      />
      {organizationId === null && problem ? (
        <Text className="text-xs font-bold text-error-default mt-2" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
      <OrganizationsStopped form={form} stopped={stopped} />
    </>
  );
}

/** The ones their role would let them make it for, that cannot have one now: why, and what to do about it. */
export function OrganizationsStopped({ form, stopped }: Pick<OrganizationChoice, 'form' | 'stopped'>) {
  return stopped.map((organization) => {
    const { title, message, canPublish } = whyNotNow(organization, ORGANIZATION_FORMS[form].can);
    const openItsPage = () => router.push(`/community-life/org/${organization.organizationId}` as never);

    return (
      <Notice
        key={organization.organizationId}
        tone="info"
        title={title}
        actions={canPublish ? [{ label: 'Open its page', onPress: openItsPage }] : undefined}
        className="mt-3"
      >
        {message}
      </Notice>
    );
  });
}

/**
 * The section of a form that can be for whoever fills it in, or for an organisation.
 *
 * Left out while there is nothing to choose and nothing to say: for somebody who belongs to none,
 * and until their organisations have been read.
 */
export function OrganizationOrMe({
  choice,
  title,
  subtitle,
  accessibilityLabel,
  isNeeded,
}: {
  choice: OrganizationChoice;
  title: string;
  /** What choosing an organisation does. Said only where there is one to choose. */
  subtitle: string;
  accessibilityLabel: string;
  isNeeded: boolean;
}) {
  const { form, standing, organizations, organizationId, isChecking, checkAgain } = choice;
  if (organizationId !== null && (standing === 'none' || standing === 'checking')) return null;

  const refusal = roleDoesNotInclude(form);

  return (
    <Section title={title} subtitle={organizations.length > 0 ? subtitle : null}>
      <Gutter>
        <OrganizationChips choice={choice} accessibilityLabel={accessibilityLabel} isNeeded={isNeeded} />
        {standing === 'checking' ? <ListLoading label="Loading your organisations" /> : null}
        {standing === 'unchecked' ? (
          <OrganizationsUnchecked form={form} isChecking={isChecking} onRetry={checkAgain} className="mt-3" />
        ) : null}
        {standing === 'notIncluded' ? (
          <View className="mt-3">
            <InlineRefusal icon="lock-closed-outline" reason={`${refusal.title}. ${refusal.message}`} />
          </View>
        ) : null}
      </Gutter>
    </Section>
  );
}
