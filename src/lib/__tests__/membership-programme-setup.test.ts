// ─────────────────────────────────────────────────────────────────────────────
// An organisation can open a membership programme (16 Dec 2026)
//
// The app could show a programme, its tiers, an application and a membership,
// and the server could save one, but nothing called the save. So no
// organisation took members through Diaspora, and every membership screen had
// nothing to show. These tests pin the call, the form's rules, and the way in.
//
// The rules that matter most are the server's: the tier list is replaced
// wholesale, so an edit that drops a tier's id would replace the tier and orphan
// its members; a free tier has no price rather than a zero; and an age rule's
// minimum age is never returned, so sending one back would erase it.
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';
import MockAdapter from 'axios-mock-adapter';

import { apiClient } from '../transport/apiClient';
import { saveMembershipProgramme } from '../api/community-programme-api';
import {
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
} from '../domain/membership-programme-form';
import { withoutComments } from './support/source-text';
import type { MembershipProgramme, MembershipTier } from '@/types/community-advanced';

const ORG = '01a27d9c-1d7c-7dca-a711-f2148fa90903';

const envelope = <T,>(data: T) => ({ data, meta: {} });

const tierWire = (over: Record<string, unknown> = {}) => ({
  tierId: 'tier-standard',
  organizationId: ORG,
  name: 'Standard',
  description: '',
  price: null,
  billingPeriod: 'Yearly',
  benefits: [],
  requirements: [],
  capacity: null,
  filledCount: 0,
  isFull: false,
  isRecommended: false,
  sortOrder: 0,
  ...over,
});

const programmeWire = (over: Record<string, unknown> = {}) => ({
  organizationId: ORG,
  organizationName: 'Rose Hill Association',
  category: 'HometownAssociation',
  isVerified: false,
  visibility: 'Public',
  isOpen: true,
  requiresApproval: true,
  summary: 'Belonging to the association.',
  tiers: [tierWire()],
  memberCount: 0,
  myStatus: 'NotAMember',
  ...over,
});

const tier = (over: Partial<MembershipTier> = {}): MembershipTier => ({
  tierId: 'tier-standard',
  organizationId: ORG,
  name: 'Standard',
  description: 'The usual one',
  price: { amount: 250, currency: 'MUR', minorUnits: 25000, exponent: 2 },
  billingPeriod: 'Yearly',
  benefits: [
    { id: 'benefit-newsletter', title: 'Newsletter', description: 'Monthly', icon: 'mail-outline', isActive: true },
    { id: 'benefit-vote', title: 'A vote at the AGM', description: null, icon: null, isActive: true },
  ],
  requirements: [],
  capacity: 40,
  filledCount: 3,
  isFull: false,
  isRecommended: true,
  sortOrder: 0,
  ...over,
});

const programme = (tiers: MembershipTier[]): MembershipProgramme => ({
  organizationId: ORG,
  organizationName: 'Rose Hill Association',
  category: 'Associations',
  isVerified: false,
  visibility: 'Unlisted',
  isOpen: true,
  requiresApproval: false,
  summary: 'Belonging to the association.',
  tiers,
  memberCount: 3,
  myStatus: 'NotAMember',
});

const ready = (over: Partial<ProgrammeDraft> = {}): ProgrammeDraft => {
  const draft = emptyProgramme('MUR');
  return {
    ...draft,
    summary: 'Belonging to the association.',
    tiers: [{ ...draft.tiers[0], name: 'Standard' }],
    ...over,
  };
};

describe('the programme write', () => {
  let mock: MockAdapter;

  beforeEach(() => {
    mock = new MockAdapter(apiClient);
  });

  afterEach(() => {
    mock.restore();
  });

  it('puts the programme on the organisation, without the id in the body', async () => {
    mock.onPut(`/communities/${ORG}/membership`).reply(200, envelope(programmeWire()));

    const saved = await saveMembershipProgramme(toSaveRequest(ORG, ready()));

    expect(mock.history.put).toHaveLength(1);
    expect(mock.history.put[0].url).toBe(`/communities/${ORG}/membership`);
    const body = JSON.parse(mock.history.put[0].data);
    expect(body).not.toHaveProperty('organizationId');
    expect(body).toMatchObject({
      summary: 'Belonging to the association.',
      visibility: 'Public',
      isOpen: true,
      requiresApproval: true,
    });
    expect(body.tiers).toHaveLength(1);
    expect(saved.organizationId).toBe(ORG);
    expect(saved.tiers[0].tierId).toBe('tier-standard');
  });
});

describe('a new programme', () => {
  it('sends a free tier with no price and no currency, not a zero', () => {
    const [sent] = toSaveRequest(ORG, ready()).tiers;

    expect(sent.priceAmount).toBeNull();
    expect(sent.currency).toBeNull();
    expect(sent.tierId).toBeNull();
    expect(sent.billingPeriod).toBe('Yearly');
  });

  it('sends a priced tier with its amount and currency', () => {
    const draft = ready();
    draft.tiers[0] = { ...draft.tiers[0], price: '150.50', capacity: '25' };

    const [sent] = toSaveRequest(ORG, draft).tiers;

    expect(sent.priceAmount).toBe(150.5);
    expect(sent.currency).toBe('MUR');
    expect(sent.capacity).toBe(25);
  });

  it('numbers the tiers in the order they are shown', () => {
    const draft = ready();
    draft.tiers = [
      { ...draft.tiers[0], name: 'Standard' },
      { ...emptyTier('MUR'), name: 'Family' },
    ];

    expect(toSaveRequest(ORG, draft).tiers.map((sent) => [sent.name, sent.sortOrder])).toEqual([
      ['Standard', 0],
      ['Family', 1],
    ]);
  });

  it('turns benefit lines into benefits and drops blank ones', () => {
    const draft = ready();
    draft.tiers[0] = { ...draft.tiers[0], benefits: 'Newsletter\n\n  A vote at the AGM  \n' };

    expect(toSaveRequest(ORG, draft).tiers[0].benefits).toEqual([
      { title: 'Newsletter', isActive: true },
      { title: 'A vote at the AGM', isActive: true },
    ]);
  });
});

describe('what the form still needs', () => {
  it('is nothing once there is a summary and every tier has a name', () => {
    expect(stillNeeded(ready())).toEqual([]);
  });

  it('names the summary and the unnamed tier', () => {
    expect(stillNeeded(emptyProgramme('MUR'))).toEqual(['a summary', 'a name for tier 1']);
  });

  it('refuses a zero price, words and a fraction of a place', () => {
    expect(parsePrice('0')).toBe('invalid');
    expect(parsePrice('ten')).toBe('invalid');
    expect(parsePrice('')).toBeNull();
    expect(parseCapacity('2.5')).toBe('invalid');
    expect(parseCapacity('0')).toBe('invalid');
    expect(parseCapacity(' ')).toBeNull();

    const draft = ready();
    draft.tiers[0] = { ...draft.tiers[0], price: '0', capacity: 'many' };
    expect(stillNeeded(draft)).toEqual([
      'a price above zero for “Standard”, or no price for a free tier',
      'a whole number of places for “Standard”, or none for no limit',
    ]);
  });
});

describe('an edit keeps what the server already has', () => {
  it('sends each tier back with its id, so its members stay on it', () => {
    const draft = draftFromProgramme(programme([tier()]), 'MUR');
    const [sent] = toSaveRequest(ORG, draft).tiers;

    expect(sent.tierId).toBe('tier-standard');
    expect(sent.priceAmount).toBe(250);
    expect(sent.currency).toBe('MUR');
    expect(sent.capacity).toBe(40);
    expect(sent.isRecommended).toBe(true);
  });

  it('keeps a benefit id while its title is kept, and lends it only once', () => {
    const draft = draftFromProgramme(programme([tier()]), 'MUR');
    draft.tiers[0] = { ...draft.tiers[0], benefits: 'newsletter\nNewsletter\nA hall discount' };

    expect(toSaveRequest(ORG, draft).tiers[0].benefits).toEqual([
      { id: 'benefit-newsletter', title: 'newsletter', description: 'Monthly', icon: 'mail-outline', isActive: true },
      { title: 'Newsletter', isActive: true },
      { title: 'A hall discount', isActive: true },
    ]);
  });

  it("uses the tier's own currency, not the organiser's", () => {
    const draft = draftFromProgramme(
      programme([tier({ price: { amount: 12, currency: 'GBP', minorUnits: 1200, exponent: 2 } })]),
      'MUR'
    );

    expect(draft.tiers[0].currency).toBe('GBP');
    expect(toSaveRequest(ORG, draft).tiers[0].currency).toBe('GBP');
  });

  it('shows the tiers in their saved order', () => {
    const draft = draftFromProgramme(
      programme([tier({ tierId: 'b', name: 'Family', sortOrder: 1 }), tier({ tierId: 'a', sortOrder: 0 })]),
      'MUR'
    );

    expect(draft.tiers.map((kept) => kept.tierId)).toEqual(['a', 'b']);
  });

  it('sends requirements back as they came', () => {
    const rule = {
      id: 'rule-verified',
      label: 'A verified account',
      description: null,
      kind: 'Verification' as const,
      isMet: false,
      actionRoute: '/verification',
    };
    const draft = draftFromProgramme(programme([tier({ requirements: [rule] })]), 'MUR');

    expect(toSaveRequest(ORG, draft).tiers[0].requirements).toEqual([
      { id: 'rule-verified', label: 'A verified account', description: null, kind: 'Verification', actionRoute: '/verification' },
    ]);
    expect(tiersWithAgeRules(draft)).toEqual([]);
  });

  it('will not save a tier with an age rule, whose age it cannot send back', () => {
    const age = { id: 'rule-age', label: 'Over 18', description: null, kind: 'Age' as const, isMet: true };
    const draft = draftFromProgramme(programme([tier({ requirements: [age] })]), 'MUR');

    expect(tiersWithAgeRules(draft)).toEqual(['“Standard”']);
  });

  it('will not remove a tier that has members, or the only tier', () => {
    const draft = draftFromProgramme(
      programme([tier(), tier({ tierId: 'empty', name: 'Student', filledCount: 0, sortOrder: 1 })]),
      'MUR'
    );

    expect(canRemoveTier(draft, 0)).toBe(false);
    expect(canRemoveTier(draft, 1)).toBe(true);
    expect(canRemoveTier(ready(), 0)).toBe(false);
  });

  it('recommends one tier at a time', () => {
    const draft = draftFromProgramme(
      programme([tier(), tier({ tierId: 'student', name: 'Student', isRecommended: false, sortOrder: 1 })]),
      'MUR'
    );

    const switched = withRecommended(draft, 1, true);
    expect(switched.tiers.map((kept) => kept.isRecommended)).toEqual([false, true]);
    expect(withRecommended(switched, 1, false).tiers.map((kept) => kept.isRecommended)).toEqual([false, false]);
  });
});

describe('the way in', () => {
  const read = (file: string) =>
    withoutComments(fs.readFileSync(path.join(__dirname, '..', '..', 'app', file), 'utf8'));

  it('is on the organisation dashboard, for those who may manage tiers, with the organisation id', () => {
    const dashboard = read('community-life/dashboard/[id].tsx');

    expect(dashboard).toContain('route: `/community-life/membership/setup?organizationId=${id}`');
    expect(dashboard).toMatch(/key: 'membership',[\s\S]*?allowed: capabilities\.canManageTiers/);
  });

  it('reads the organisation id the dashboard supplies, and saves through the hook', () => {
    const screen = read('community-life/membership/setup.tsx');

    expect(screen).toContain('useLocalSearchParams<{ organizationId?: string }>()');
    expect(screen).toContain('useSaveMembershipProgramme()');
    expect(screen).toContain("error?.kind === 'notFound'");
  });
});
