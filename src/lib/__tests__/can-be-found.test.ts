/** What can be promoted is what others can find, by the platform's own rule (1 Jan 2027). */
import { canBeFound } from '@/lib/domain/can-be-found';

it.each([
  ['a published event', 'Published', 'Public', true],
  ['one that is going on', 'InProgress', 'Public', true],
  ['one for the members of its organisation', 'Published', 'MembersOnly', true],
  ['an active business for one country', 'Active', 'CountryCommunity', true],
  ['one whose visibility the page was not told', 'Active', null, true],
  ['a draft', 'Draft', 'Public', false],
  ['a cancelled event', 'Cancelled', 'Public', false],
  ['a suspended business', 'Suspended', 'Public', false],
  ['a guide for whoever has its address', 'Published', 'Unlisted', false],
  ['a private event', 'Published', 'Private', false],
  ['one whose state the page was not told', undefined, 'Public', false],
])('%s', (_what, status, visibility, expected) => {
  expect(canBeFound({ status, visibility })).toBe(expected);
});
