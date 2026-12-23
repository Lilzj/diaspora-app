// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Whom an automation is for, in an address (23 Dec 2026)
//
// The ready-made automations and the builder are told whom they are for by their
// address. It is written here on the way from one screen to the next, and read
// here on arrival, so what somebody chose is still chosen. The list used to leave
// it out on the way to the ready-made ones, which started at "For me" whatever it
// was showing, and those told the builder it was for an organisation without
// saying which.
// ─────────────────────────────────────────────────────────────────────────────

import type { AutomationOwnerKind, AutomationScope } from '@/types/automation';
import { belongsToAGroup } from './authority';

/**
 * The scopes an address may name. `platform` is left out on purpose, although it
 * is a valid `AutomationOwnerKind`: a hand-typed `?scope=platform` cannot reach
 * the builder.
 */
const OWNER_KINDS: readonly AutomationOwnerKind[] = [
  'user',
  'creator',
  'community',
  'organization',
  'provider',
  'employer',
  'landlord',
  'seller',
];

/**
 * The scope an address names.
 *
 * One that is missing, unknown or invented is read as `user` rather than trusted.
 * §49: the client never treats a request parameter as an authorization, and a
 * personal automation reaches nobody but its owner.
 */
export function ownerKindFrom(scope: string | undefined): AutomationOwnerKind {
  return OWNER_KINDS.find((kind) => kind === scope) ?? 'user';
}

/**
 * The ready-made automations, for one kind of owner.
 *
 * Which organisation is not in it: that can be changed there as well as on the
 * list, so both read it from `useAutomationScopeStore`.
 */
export function readyMadeAddress(ownerKind: AutomationOwnerKind): string {
  return `/automation/templates?scope=${ownerKind}`;
}

/**
 * The builder, for this owner and, where it starts from one, this template.
 *
 * A group goes by its id. By its kind alone it is whichever the builder finds
 * first, which need not be the one the screen before it named.
 */
export function builderAddress(
  { ownerKind, ownerId }: Pick<AutomationScope, 'ownerKind' | 'ownerId'>,
  templateId?: string | null
): string {
  const group = belongsToAGroup(ownerKind) && ownerId ? `&group=${encodeURIComponent(ownerId)}` : '';
  const template = templateId ? `&template=${encodeURIComponent(templateId)}` : '';
  return `/automation/create?scope=${ownerKind}${group}${template}`;
}
