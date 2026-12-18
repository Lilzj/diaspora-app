/**
 * Membership categories speak the server's vocabulary (18 Dec 2026).
 *
 * The server sends a programme's `category` as its organization's type key and
 * filters discovery on that key: `CommunityProgrammeMapper.cs:146` sets
 * `Category = organization.OrganizationTypeKey`, and
 * `MembershipProgrammeQueries.cs:389-392` compares the `category` query with it.
 * The client sent and expected its own display categories ("Professional
 * Associations"), so every card read "Other" and every chip but All came back
 * empty. The server has one type for churches and mosques, so the owner chose
 * one "Places of worship" chip, and a card draws the type's own name.
 */
import fs from 'fs';
import path from 'path';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '../transport/apiClient';
import { discoverMemberships } from '../api/community-programme-api';
import { organizationTypeName, toOrgCategory } from '../domain/community-life-catalogue';
import { withoutComments } from './support/source-text';

const envelope = <T,>(data: T) => ({ data, meta: {} });

/** A programme as the server sends it: `category` is the organization's type key. */
const programmeWire = (category: string) => ({
  organizationId: `org-${category}`,
  organizationName: 'Rose Hill Association',
  category,
  isVerified: false,
  visibility: 'Public',
  isOpen: true,
  requiresApproval: false,
  summary: 'Belonging to the association.',
  tiers: [],
  memberCount: 3,
  myStatus: 'NotAMember',
});

describe('membership discovery', () => {
  let mock: MockAdapter;
  let sent: Record<string, unknown> | undefined;

  beforeEach(() => {
    sent = undefined;
    mock = new MockAdapter(apiClient, { delayResponse: 0 });
    mock.onGet('/communities/memberships/discover').reply((config) => {
      sent = config.params as Record<string, unknown>;
      return [
        200,
        envelope({
          items: ['place-of-worship', 'professional-body', 'womens-group', 'other'].map(programmeWire),
          nextCursor: null,
        }),
      ];
    });
  });

  afterEach(() => mock.restore());

  it('asks for a category by the type key the server filters on', async () => {
    await discoverMemberships({ category: 'Professional Associations' });
    expect(sent?.category).toBe('professional-body');

    // Singular: `sports-clubs` is the near miss the catalogue exists for.
    await discoverMemberships({ category: 'Sports Clubs' });
    expect(sent?.category).toBe('sports-club');

    // The "Places of worship" chip.
    await discoverMemberships({ category: 'Churches' });
    expect(sent?.category).toBe('place-of-worship');
  });

  it('asks for no category for All, or when none is chosen', async () => {
    await discoverMemberships({ category: 'All' });
    expect(sent?.category).toBeUndefined();

    await discoverMemberships({});
    expect(sent?.category).toBeUndefined();
  });

  it("reads a programme's type key as a category, and keeps the type's own name for the card", async () => {
    const page = await discoverMemberships({});

    expect(page.items.map((programme) => [programme.category, programme.categoryName])).toEqual([
      ['Churches', 'Place of worship'],
      ['Professional Associations', 'Professional body'],
      ['Other', "Women's group"],
      ['Other', 'Other'],
    ]);
  });
});

describe('the organization catalogue', () => {
  it('reads `other` as Other, not as the first category that maps to it', () => {
    // `Embassies` comes first among the six categories that map to `other`.
    expect(toOrgCategory('other')).toBe('Other');
    expect(toOrgCategory('professional-body')).toBe('Professional Associations');
    expect(toOrgCategory(undefined)).toBe('Other');
  });

  it('names a type as the server does, and a key it does not seed as Other', () => {
    expect(organizationTypeName('place-of-worship')).toBe('Place of worship');
    expect(organizationTypeName('no-such-type')).toBe('Other');
    // Not an inherited property either.
    expect(organizationTypeName('constructor')).toBe('Other');
    expect(organizationTypeName(null)).toBe('Other');
  });
});

describe('the membership screen', () => {
  const SOURCE = withoutComments(
    fs.readFileSync(path.join(process.cwd(), 'src/app/community-life/membership/index.tsx'), 'utf8')
  );

  it('offers one chip for places of worship, as the server has one type for them', () => {
    expect(SOURCE).toContain("{ value: 'Churches', label: 'Places of worship' }");
    expect(SOURCE).not.toContain("label: 'Churches'");
    expect(SOURCE).not.toContain("label: 'Mosques'");
  });
});
