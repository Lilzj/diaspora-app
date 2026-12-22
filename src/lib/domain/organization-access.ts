// Who can find an organisation, and who can join it: the two answers its administrators give, in the
// words they read when they make, publish or edit one.

/**
 * The two answers of `OrganizationVisibility` that this app offers. The server also has `MembersOnly`
 * and `Unlisted`: an organisation with one of those keeps it until somebody chooses another.
 */
export const ORGANIZATION_VISIBILITIES = [
  {
    value: 'Public',
    label: 'Public',
    hint: 'Anybody can find it, open its page and follow it.',
  },
  {
    value: 'Private',
    label: 'Private',
    hint: 'Only its members and people you invite can open its page. No list or search shows it.',
  },
] as const;

/**
 * The four answers `MembershipPolicyKind` allows, in the platform's own words.
 *
 * Not a client invention: `Open`, `RequestToJoin`, `InviteOnly` and `Closed`
 * are the enum, and the organisation profile renders whichever one comes back.
 */
export const MEMBERSHIP_POLICIES = [
  {
    value: 'Open',
    label: 'Anyone, straight away',
    hint: 'People join without waiting for anybody to approve them.',
  },
  {
    value: 'RequestToJoin',
    label: 'Anyone may ask',
    hint: 'People ask to join and an administrator decides.',
  },
  {
    value: 'InviteOnly',
    label: 'Only people you invite',
    hint: 'Nobody can ask. Administrators invite people.',
  },
  {
    value: 'Closed',
    label: 'Nobody, for now',
    hint: 'Your page stays up and the door is shut. You can reopen it later.',
  },
] as const;

/**
 * Who can join, as asked of one organisation, and which answer it has.
 *
 * Nobody can ask to join a private one, whatever it says about that: the server lets in only people it
 * has invited. So it is asked whether it takes members at all, and the answer it had comes back when it
 * is public again.
 */
export function membershipChoices(policy: string, isPrivate: boolean) {
  return MEMBERSHIP_POLICIES.filter(
    ({ value }) => !isPrivate || value === 'InviteOnly' || value === 'Closed'
  ).map((option) => ({
    ...option,
    selected: option.value === (isPrivate && policy !== 'Closed' ? 'InviteOnly' : policy),
  }));
}
