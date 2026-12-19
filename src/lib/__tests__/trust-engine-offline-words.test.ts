/**
 * The device's own trust checks, in the server's words.
 *
 * `TrustEngine.getFeatureUnlockRequirements` is the first paint of
 * `useCapabilityGate` and its answer when the server cannot be asked, and
 * `evaluateAction` is the instant check beside the server's. Both speak for the
 * server, so both say what it says: `TrustRequirement`'s names and
 * `EligibilityEvaluator`'s rows, in sentence case since backend #131
 * (19 Dec 2026). The app's case guards read drawn text; these words are data,
 * so they are pinned here.
 *
 * The rows were a fixed list filtered by their own words until #200 put the
 * words in sentence case and three of the filters stopped matching. A row is
 * there when its requirement is, as the server builds them.
 */
import { GOVERNANCE_CONFIG, TrustEngine } from '@/lib/domain/trustEngine';
import { useAuthStore } from '@/store/auth';

import { isTitleCase } from './support/sentence-case';

type Feature = 'GUIDE_PUBLISHING' | 'JOB_POSTING' | 'HOUSING_POSTING' | 'MARKETPLACE_SELLING';
type Thresholds = (typeof GOVERNANCE_CONFIG)[Feature];

/** One feature's thresholds raised for one reading, as a deployment that asks for more would. */
function withThresholds<T>(feature: Feature, change: Partial<Thresholds>, read: () => T): T {
  const saved = { ...GOVERNANCE_CONFIG[feature] };
  Object.assign(GOVERNANCE_CONFIG[feature], change);
  try {
    return read();
  } finally {
    Object.assign(GOVERNANCE_CONFIG[feature], saved);
  }
}

function housingRows() {
  return TrustEngine.getFeatureUnlockRequirements('GB').find((feature) => feature.featureId === 'housing')
    ?.requirements;
}

/** Everything the server asks of a feature at once. */
const ASKS_EVERYTHING: Partial<Thresholds> = {
  REQUIRE_PHONE: true,
  REQUIRE_IDENTITY: true,
  REQUIRE_COUNTRY: true,
  MIN_REPUTATION: 50,
  MIN_RESIDENCE_YEARS: 2,
};

beforeEach(() => {
  // A verified member in Britain with nothing else verified, no points and no years.
  useAuthStore.setState({
    user: { userId: 'member', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
});

describe('the feature checklist', () => {
  it('names each feature as the server does', () => {
    const names = Object.fromEntries(
      TrustEngine.getFeatureUnlockRequirements('GB').map((feature) => [feature.featureId, feature.name])
    );

    // `TrustRequirement.cs`.
    expect(names).toEqual({
      guides: 'Guide publishing',
      jobs: 'Job posting',
      housing: 'Housing listing',
      marketplace: 'Marketplace directory selling',
    });
  });

  it('lists nothing a feature does not ask for, as the server lists nothing', () => {
    // 14–15 Sep 2026: a verified account is enough for all four, and the
    // server's lists are empty. The device listed four rows for each.
    const features = TrustEngine.getFeatureUnlockRequirements('GB');

    expect(
      Object.fromEntries(features.map((feature) => [feature.featureId, feature.requirements]))
    ).toEqual({ guides: [], jobs: [], housing: [], marketplace: [] });
    expect(features.every((feature) => feature.isUnlocked)).toBe(true);
  });

  it.each<[Partial<Thresholds>, string]>([
    [{ REQUIRE_PHONE: true }, 'Verified phone number'],
    [{ REQUIRE_COUNTRY: true }, 'Verified residency in GB'],
    [{ MIN_REPUTATION: 10 }, 'Country reputation points (requires 10)'],
    [{ MIN_RESIDENCE_YEARS: 1 }, 'Residence duration (requires 1 year)'],
  ])('lists only the row a feature asks for: %j', (change, row) => {
    const rows = withThresholds('HOUSING_POSTING', change, housingRows);

    expect(rows?.map((item) => item.description)).toEqual([row]);
  });

  it("builds the server's rows, in its order and its words", () => {
    const rows = withThresholds('HOUSING_POSTING', ASKS_EVERYTHING, housingRows);

    // `EligibilityEvaluator` also lists "Government ID verification"; the
    // device reads that requirement against Diaspora verification instead.
    expect(rows).toEqual([
      { description: 'Verified phone number', isMet: false, currentProgress: 'Pending binding' },
      { description: 'Verified residency in GB', isMet: false, currentProgress: 'Unverified' },
      { description: 'Country reputation points (requires 50)', isMet: false, currentProgress: '0 / 50 pts' },
      { description: 'Residence duration (requires 2 years)', isMet: false, currentProgress: '0 / 2 yrs' },
    ]);
  });

  it('counts the years against the requirement, as it counts the points', () => {
    const rows = withThresholds('HOUSING_POSTING', { MIN_RESIDENCE_YEARS: 1 }, housingRows);

    expect(rows).toEqual([
      { description: 'Residence duration (requires 1 year)', isMet: false, currentProgress: '0 / 1 yr' },
    ]);
  });
});

describe('the instant check', () => {
  it('names each unmet requirement as the server does', () => {
    const guide = withThresholds('GUIDE_PUBLISHING', ASKS_EVERYTHING, () =>
      TrustEngine.evaluateAction('PublishGuide', 'GB')
    );
    const job = withThresholds('JOB_POSTING', ASKS_EVERYTHING, () => TrustEngine.evaluateAction('CreateJob', 'GB'));
    const home = withThresholds('HOUSING_POSTING', ASKS_EVERYTHING, () =>
      TrustEngine.evaluateAction('PostHousing', 'GB')
    );

    const named = (answer: { unmetRequirements?: string[] }) =>
      answer.unmetRequirements?.filter((item) => !item.startsWith('Requires '));

    expect(named(guide)).toEqual(['Phone verification', 'Diaspora verification', 'Country residency verification']);
    expect(named(job)).toEqual(['Phone verification', 'Diaspora verification', 'Country residency verification']);
    // Housing has no identity check, and alone called the country check "Country Verification".
    expect(named(home)).toEqual(['Phone verification', 'Country residency verification']);
  });

  it('asks a member without community access for Diaspora verification', () => {
    useAuthStore.setState({ user: null });

    const answer = TrustEngine.evaluateAction('PublishGuide', 'GB');

    expect(answer.unmetRequirements).toEqual(['Diaspora verification']);
    expect(answer.reason).toBe(
      'Community access is restricted. Please complete Diaspora verification to unlock this action.'
    );
  });
});

it('writes every name, row and unmet requirement in sentence case', () => {
  // Each feature in turn asking for everything: four readings of four features.
  const checklist = (['GUIDE_PUBLISHING', 'JOB_POSTING', 'HOUSING_POSTING', 'MARKETPLACE_SELLING'] as const).flatMap(
    (feature) => withThresholds(feature, ASKS_EVERYTHING, () => TrustEngine.getFeatureUnlockRequirements('GB'))
  );
  const unmet = (
    [
      ['GUIDE_PUBLISHING', 'PublishGuide'],
      ['JOB_POSTING', 'CreateJob'],
      ['HOUSING_POSTING', 'PostHousing'],
    ] as const
  ).flatMap(
    ([feature, action]) =>
      withThresholds(feature, ASKS_EVERYTHING, () => TrustEngine.evaluateAction(action, 'GB')).unmetRequirements ?? []
  );

  const words = [
    ...checklist.map((feature) => feature.name),
    ...checklist.flatMap((feature) => feature.requirements.map((row) => row.description)),
    ...checklist.flatMap((feature) => feature.requirements.map((row) => row.currentProgress)),
    ...unmet,
  ];

  // 16 names; 4 rows for each feature that asked, each with its progress (32);
  // 5 unmet for a guide, 4 for a job, 3 for a home. A sweep that read nothing
  // would find nothing wrong.
  expect(words).toHaveLength(16 + 32 + 12);
  expect(words.filter(isTitleCase)).toEqual([]);
});
