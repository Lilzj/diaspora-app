import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Sheet } from '@/components/overlays/AppModal';
import { describeRole } from '@/lib/domain/organization-permissions';
import { asOrganizationRole, isBiggerRole, organizationRoleWords } from '@/lib/domain/organization-roles';
import type { OrganizationMembershipRole, OrganizationMembershipWire } from '@/types/community-life';
import { useSheetSend } from './useSheetSend';

/**
 * Asks which role somebody in an organisation is to have, and says what each one includes.
 *
 * **It says whether they are told before it is sent.** The server tells them of a bigger role and
 * not of a smaller one, which `organization-forms-drift` checks. Somebody who is not told finds out
 * when a button is gone.
 *
 * Mount it for one person at a time, with a key, so that what is chosen for one is never there for
 * the next.
 */
export function ChangeRoleSheet({
  name,
  role,
  roles,
  onChange,
  onClose,
}: {
  /** Whose role it is. The server does not always say. */
  name: OrganizationMembershipWire['displayName'];
  /** The one they have. */
  role: OrganizationMembershipRole;
  /** Those the reader may give, highest first. The one they have may be among them. */
  roles: OrganizationMembershipRole[];
  /** Gives them one. Resolves to why that did not happen, or to null once it has. */
  onChange: (role: OrganizationMembershipRole) => Promise<string | null>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<OrganizationMembershipRole | null>(null);
  const { isSending, refusal, send } = useSheetSend({ failedTitle: 'Role not changed', onClose });

  /** What follows from the chosen role, that the reader would not know. */
  const consequence = () => {
    if (!chosen) return null;
    if (isBiggerRole(chosen, role)) return 'Diaspora tells them about it.';
    const untold = 'Diaspora does not tell them about a smaller role, so that is for you to do.';
    // An owner is made by handing the organisation over, and then the reader is not one.
    return role === 'Owner' ? `You cannot make them an owner again here. ${untold}` : untold;
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={`Change ${name ?? 'this member'}’s role`}
      footer={
        <>
          {chosen ? (
            <Text className="text-sm text-content-secondary leading-relaxed mb-3">{consequence()}</Text>
          ) : null}
          {refusal ? (
            <Text accessibilityRole="alert" className="text-xs font-bold text-error-default mb-3">
              {refusal}
            </Text>
          ) : null}
          <Button
            label={chosen ? `Make them ${asOrganizationRole(chosen)}` : 'Choose a role'}
            disabled={!chosen}
            isLoading={isSending}
            onPress={() => chosen && void send(() => onChange(chosen))}
          />
        </>
      }
    >
      <Text className="text-sm text-content-secondary leading-relaxed mb-4">
        {name ? `${name} is` : 'They are'} {asOrganizationRole(role)} now.
      </Text>

      <View accessibilityRole="radiogroup" accessibilityLabel="Their new role" className="gap-2">
        {roles
          .filter((other) => other !== role)
          .map((other) => {
            const about = describeRole(other);
            return (
              <ChoiceCard
                key={other}
                title={organizationRoleWords(other)}
                description={about?.description}
                icon={about?.iconName}
                selected={other === chosen}
                // What is on its way is what was chosen.
                disabled={isSending}
                onPress={() => setChosen(other)}
              />
            );
          })}
      </View>
    </Sheet>
  );
}
