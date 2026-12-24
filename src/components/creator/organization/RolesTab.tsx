// ─────────────────────────────────────────────────────────────────────────────
// Roles — §19, §20, §21, §22
//
// ── Why this tab changes shape rather than getting longer ────────────────────
//
// The old Roles tab was headed "Your Granted Permissions" and listed
// `organization.permissions` — a `string[]` on the creator store, uppercased.
// That is a read-only fact about *you*, and it belongs on a profile.
//
// A roles tab is about the organisation: which roles exist, what each may do,
// and how many people hold it. That is what somebody deciding whether to make
// a member a Moderator needs to read, and none of it was there.
//
// ── The two halves, and where each comes from ────────────────────────────────
//
// **What you may do** is `OrganizationCapabilities`, which the server answers
// and the client never computes. It knows that an account is restricted.
//
// **What each role includes** is `ROLE_CATALOGUE`, the app's copy of the
// server's table, and a drift test holds it to that. It is the same for
// everybody who has the role: the server gives what it gives by role, and
// nothing by person. The member counts beside it come from the roster.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/components/community';
import { Icon } from '@/components/Icon';
import { StatusPill } from '@/components/StatusPill';
import { useTheme } from '@/design-system';
import { useOrganizationMembers } from '@/hooks/community-life';
import {
  CAPABILITY_LABELS,
  ROLE_CATALOGUE,
  describeRole,
  isReadOnly,
  splitCapabilities,
} from '@/lib/domain/organization-permissions';
import { organizationRoleWords } from '@/lib/domain/organization-roles';
import type { OrganizationCapabilities } from '@/types/community-advanced';

import { TabHeading, TabLoading, TabUnavailable } from './OrganizationTabShared';

interface RolesTabProps {
  organizationId: string;
  capabilities: OrganizationCapabilities;
}

export function RolesTab({ organizationId, capabilities }: RolesTabProps) {
  const { tokens } = useTheme();
  const [openRole, setOpenRole] = useState<string | null>(null);

  // The roster is only used for the "how many hold this role" counts, and it is
  // already cached by the Members tab under the same key when both have been
  // opened, so this is usually free.
  //
  // **It is also refused to anyone without `canManageMembers`,** which is most
  // people. That must not take the tab down with it: the caller's own
  // capabilities and the role catalogue are the substance here, and both are
  // readable by everyone. So a failed roster costs the counts and nothing else.
  const { members, isLoading, isEnabled } = useOrganizationMembers(organizationId);
  const hasCounts = members.length > 0;

  const countByRole = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const member of members) {
      if (member.role) counts[member.role] = (counts[member.role] ?? 0) + 1;
    }
    return counts;
  }, [members]);

  const { granted, withheld } = splitCapabilities(capabilities);
  const mine = describeRole(capabilities.role);

  if (!isEnabled) return <TabUnavailable label="Roles" />;
  if (isLoading) return <TabLoading label="roles" />;

  return (
    <View>
      {/* ── What you hold ─────────────────────────────────────────────────── */}
      <TabHeading title="Your role here" />

      <Card style={{ marginBottom: 14 }}>
        <View className="flex-row items-center mb-2.5">
          <Icon name={mine?.iconName ?? 'person-outline'} size="sm" tone="primary" style={{ marginRight: 8 }} />
          <View className="flex-1">
            <Text style={{ color: tokens.color.text.primary }} className="text-[13px] font-bold">
              {organizationRoleWords(capabilities.role)}
            </Text>
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-[11px] font-semibold mt-0.5 leading-relaxed"
            >
              {capabilities.role === null
                ? 'You hold no role in this organisation.'
                : mine?.description ??
                  'This version of the app has no description of your role. What you can do here is below.'}
            </Text>
          </View>
        </View>

        {isReadOnly(capabilities) ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-semibold leading-relaxed"
          >
            You can read this organisation but not manage any part of it. Management controls are
            hidden throughout — and refused by the organisation even if they were not.
          </Text>
        ) : (
          <>
            {granted.map((key) => (
              <View key={key} className="flex-row items-center py-0.5">
                <Icon name="checkmark-circle" size="xs" tone="success" />
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-[11px] font-bold ml-2"
                >
                  {CAPABILITY_LABELS[key]}
                </Text>
              </View>
            ))}
            {withheld.map((key) => (
              <View key={key} className="flex-row items-center py-0.5">
                <Icon name="close-circle-outline" size="xs" tone="muted" />
                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-semibold ml-2"
                >
                  {CAPABILITY_LABELS[key]}
                </Text>
              </View>
            ))}
          </>
        )}
      </Card>

      {/* ── The catalogue ─────────────────────────────────────────────────── */}
      <TabHeading title="Roles in this organisation" count={ROLE_CATALOGUE.length} />

      {ROLE_CATALOGUE.map((entry) => {
        const isOpen = openRole === entry.role;
        const holders = countByRole[entry.role] ?? 0;
        const isMine = capabilities.role === entry.role;

        return (
          <Card key={entry.role} style={{ marginBottom: 8 }}>
            <Pressable
              onPress={() => setOpenRole(isOpen ? null : entry.role)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${organizationRoleWords(entry.role)}.${
                hasCounts ? ` ${holders} ${holders === 1 ? 'person' : 'people'}.` : ''
              } ${entry.description}`}
              className="flex-row items-center"
            >
              <Icon name={entry.iconName} size="xs" tone="primary" style={{ marginRight: 10 }} />

              <View className="flex-1 mr-2">
                <View className="flex-row items-center">
                  <Text
                    style={{ color: tokens.color.text.primary }}
                    className="text-[12px] font-bold"
                  >
                    {organizationRoleWords(entry.role)}
                  </Text>
                  {isMine ? (
                    <StatusPill tone="neutral" label="You" size="sm" className="ml-2" accessible={false} />
                  ) : null}
                </View>
                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-semibold mt-0.5"
                >
                  {/*
                    Three cases, and the third is the one that would otherwise
                    read as a contradiction. The seeded roster for an
                    organisation does not include the caller's own membership,
                    so an Owner reading this tab would see "Your role here:
                    Owner" above and "Nobody holds this" on the Owner row.
                  */}
                  {!hasCounts
                    ? 'Held by an unknown number of people'
                    : holders === 0
                      ? isMine
                        ? 'You'
                        : 'Nobody in the loaded roster'
                      : `${holders} ${holders === 1 ? 'person' : 'people'}${isMine ? ', and you' : ''}`}
                </Text>
              </View>

              <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size="xs" tone="muted" />
            </Pressable>

            {isOpen ? (
              <View
                style={{ borderTopColor: tokens.color.border.default }}
                className="border-t mt-3 pt-3"
              >
                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-semibold leading-relaxed mb-2.5"
                >
                  {entry.description}
                </Text>

                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-bold uppercase tracking-widest mb-1.5"
                >
                  What it includes
                </Text>

                {entry.capabilities.length === 0 ? (
                  <Text
                    style={{ color: tokens.color.text.placeholder }}
                    className="text-[11px] font-semibold"
                  >
                    No management capabilities.
                  </Text>
                ) : (
                  entry.capabilities.map((key) => (
                    <View key={key} className="flex-row items-center py-0.5">
                      <Icon name="checkmark" size="xs" tone="secondary" />
                      <Text
                        style={{ color: tokens.color.text.secondary }}
                        className="text-[11px] font-semibold ml-2"
                      >
                        {CAPABILITY_LABELS[key]}
                      </Text>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </Card>
        );
      })}

      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-medium leading-relaxed mt-1 px-1"
      >
        Roles are assigned from the Members tab. Custom roles are not supported — these six are the
        organisation role model the platform defines.
      </Text>

      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-medium leading-relaxed mt-2 px-1"
      >
        {hasCounts
          ? 'Counts are taken from the members loaded so far.'
          : 'How many people hold each role is only shown to members who can manage the roster.'}
      </Text>
    </View>
  );
}
