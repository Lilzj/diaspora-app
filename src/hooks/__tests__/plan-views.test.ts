/**
 * VI-053: a member with no plan saw every feature of every plan, Free's own
 * included, tagged "New". `PlanView.gainedEntitlements` is documented as empty
 * when there is no current plan, but it was measured against nothing, so it held
 * everything. `planView` keeps to the type's word.
 */
import { planView } from '@/hooks/monetization/plans';
import { fromMinorUnits } from '@/lib/domain/money';
import type { Subscription, SubscriptionPlan } from '@/types/financial';

const gbp = (minor: number) => fromMinorUnits(minor, 'GBP', 2, '£');

function plan(code: string, price: number, keys: string[]): SubscriptionPlan {
  return {
    planId: `plan-${code}`,
    code,
    name: code,
    description: '',
    tier: 'Premium',
    interval: 'Monthly',
    price: gbp(price),
    isFree: price === 0,
    trialDays: 14,
    audienceType: 'Member',
    countryCode: null,
    entitlements: keys.map((key) => ({ key, value: null })),
    sortOrder: price,
  };
}

const free = plan('free', 0, ['guides.publish']);
const premium = plan('premium', 799, ['guides.publish', 'analytics.advanced']);
const pro = plan('pro', 1999, ['guides.publish', 'analytics.advanced', 'support.priority']);

describe('a plan as the member sees it', () => {
  it('gains and loses nothing when the member has no plan', () => {
    for (const each of [free, premium, pro]) {
      const view = planView(each, null, null);

      expect(view.gainedEntitlements).toEqual([]);
      expect(view.lostEntitlements).toEqual([]);
      expect(view.isCurrent).toBe(false);
    }
  });

  it('gains what a plan has that the current one lacks, and loses the reverse', () => {
    const subscription = { planCode: 'premium' } as Subscription;

    expect(planView(pro, subscription, premium).gainedEntitlements.map((entry) => entry.key)).toEqual([
      'support.priority',
    ]);
    expect(planView(free, subscription, premium).lostEntitlements.map((entry) => entry.key)).toEqual([
      'analytics.advanced',
    ]);
    expect(planView(premium, subscription, premium).isCurrent).toBe(true);
  });
});
