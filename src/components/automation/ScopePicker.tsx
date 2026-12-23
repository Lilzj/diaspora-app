// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Owner scope picker (Frontend Phase 18, §45 · §14)
//
// Which hat a member is wearing when they create an automation.
//
// ── Why this exists as its own control ───────────────────────────────────────
//
// §45 requires every automation to have a clear owner, and the domain supports
// nine: user, creator, provider, employer, landlord, seller, organization,
// community and platform. Without a picker, every screen would have to assume
// one — and the first version of this phase did assume `user`, which left the
// community, creator and business templates built and unreachable.
//
// So the scope is chosen once, at the point a member starts, and carried
// through the builder as a route parameter. That is also the honest place for
// it: "am I setting this up for myself or for the community I moderate?" is the
// first question, not a setting buried in a later step.
//
// ── What it never offers ─────────────────────────────────────────────────────
//
// **`platform` is never in the list**, whatever the capability set says.
// `useAvailableScopes()` refuses to add it and this component renders what that
// hook returns. §66: platform-wide automation is not a member surface, and a
// picker is exactly where one would accidentally be introduced.
//
// A scope the server has not granted is **not shown** — the same
// hidden-not-disabled rule as everywhere else in this phase. A member who is
// not a moderator does not learn from this control that community automations
// exist.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View } from 'react-native';
import type { IconName } from '@/components/Icon';

import { Chip } from '@/components/Chip';
import { ChoiceCard } from '@/components/ChoiceCard';
import type { AutomationOwnerKind } from '@/types/automation';
import { BleedScrollView } from '@/components/layout/gutter';

/** How each scope reads, and what it means. One place, so screens agree. */
export const SCOPE_PRESENTATION: Record<
  AutomationOwnerKind,
  { label: string; description: string; icon: IconName }
> = {
  user: {
    label: 'For me',
    description: 'Automations that only affect you.',
    icon: 'person-outline',
  },
  creator: {
    label: 'As a creator',
    description: 'Milestones, rewards and your followers.',
    icon: 'sparkles-outline',
  },
  community: {
    label: 'For a community',
    description: 'Reaches members of a community you help run.',
    icon: 'people-outline',
  },
  organization: {
    label: 'For an organization',
    description: 'Reaches members of an organization you help run.',
    icon: 'business-outline',
  },
  provider: {
    label: 'As a provider',
    description: 'Leads, reviews and your featured placement.',
    icon: 'briefcase-outline',
  },
  employer: {
    label: 'As an employer',
    description: 'Applications to jobs you posted.',
    icon: 'document-text-outline',
  },
  landlord: {
    label: 'As a landlord',
    description: 'Enquiries about your properties.',
    icon: 'home-outline',
  },
  seller: {
    label: 'As a seller',
    description: 'Offers, enquiries and your listings.',
    icon: 'pricetag-outline',
  },
  // Present so the type is exhaustive and a *rendered* platform automation can
  // be labelled correctly. Never offered — see the file header.
  platform: {
    label: 'Platform-wide',
    description: 'Managed by Diaspora.',
    icon: 'globe-outline',
  },
};

export interface ScopePickerProps {
  scopes: AutomationOwnerKind[];
  selected: AutomationOwnerKind;
  onSelect: (scope: AutomationOwnerKind) => void;
  /** A compact row of chips, for a screen that already has a heading. */
  compact?: boolean;
}

export function ScopePicker({ scopes, selected, onSelect, compact = false }: ScopePickerProps) {
  // One scope is not a choice. Rendering a picker with a single option teaches
  // somebody that a control does something when it does not. Unless it is not the
  // one on the screen: a link, or a role somebody has lost, can leave them on a
  // scope they are not offered, and this is their way back to their own.
  if (scopes.every((scope) => scope === selected)) return null;

  if (compact) {
    return (
      <BleedScrollView
        accessibilityRole="radiogroup"
        accessibilityLabel="Who this automation is for"
        className="mb-3"
        testID="automation-scope-picker"
      >
        {scopes.map((scope) => {
          const presentation = SCOPE_PRESENTATION[scope];

          return (
            <Chip
              key={scope}
              label={presentation.label}
              icon={presentation.icon}
              size="sm"
              selected={selected === scope}
              accessibilityRole="radio"
              accessibilityHint={presentation.description}
              onPress={() => onSelect(scope)}
              className="mr-2"
            />
          );
        })}
      </BleedScrollView>
    );
  }

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Who this automation is for"
      testID="automation-scope-picker"
    >
      {scopes.map((scope) => {
        const presentation = SCOPE_PRESENTATION[scope];

        return (
          <ChoiceCard
            key={scope}
            title={presentation.label}
            description={presentation.description}
            icon={presentation.icon}
            selected={selected === scope}
            onPress={() => onSelect(scope)}
            accessibilityLabel={presentation.label}
            accessibilityHint={presentation.description}
            className="mb-2"
          />
        );
      })}
    </View>
  );
}
