/**
 * VI-053: the Plans screen said which currency a plan is charged in under every
 * plan, in warning amber, and tagged every feature a plan adds "New" in amber. The
 * currency is now said once, above the plans, and a plan says at most once what
 * it adds. The member here holds a MUR wallet, and the plans are priced in GBP.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/design-system';
import { PricingProvider } from '@/providers/pricing-provider';
import { PlanCard, PlansCurrencyNote } from '../PlanCard';
import { fromMinorUnits } from '@/lib/domain/money';
import { SUBSCRIPTION_AUDIENCES, type PlanView } from '@/types/monetization';
import type { SubscriptionPlan } from '@/types/financial';

jest.mock('@/hooks/financial', () => ({
  ...jest.requireActual('@/hooks/financial'),
  usePrimaryWallet: () => ({
    wallet: { currency: 'MUR' },
    wallets: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: () => undefined,
  }),
  useFinancialCapabilities: () => ({ data: { currencyConversionEnabled: false }, isLoading: false }),
}));

const gbp = (minor: number) => fromMinorUnits(minor, 'GBP', 2, '£');
const mur = (minor: number) => fromMinorUnits(minor, 'MUR', 2, 'Rs');
/** The feature list is hidden from a screen reader, so absences are checked with it included. */
const hidden = { includeHiddenElements: true };

function plan(overrides: Partial<SubscriptionPlan> = {}): SubscriptionPlan {
  return {
    planId: 'plan-1',
    code: 'premium',
    name: 'Premium',
    description: 'More listings, richer analytics.',
    tier: 'Premium',
    interval: 'Monthly',
    price: gbp(799),
    isFree: false,
    trialDays: 0,
    audienceType: 'Member',
    countryCode: null,
    entitlements: [
      { key: 'listings.concurrent', value: '25' },
      { key: 'analytics.advanced', value: null },
    ],
    sortOrder: 20,
    ...overrides,
  };
}

function view(overrides: Partial<PlanView> = {}): PlanView {
  return {
    plan: plan(),
    audience: SUBSCRIPTION_AUDIENCES.member,
    isCurrent: false,
    canStartTrial: false,
    relativeToCurrent: null,
    gainedEntitlements: [],
    lostEntitlements: [],
    ...overrides,
  };
}

function renderWithPricing(node: React.ReactElement) {
  return render(
    <ThemeProvider>
      <PricingProvider>{node}</PricingProvider>
    </ThemeProvider>
  );
}

describe('the currency the plans are charged in', () => {
  it('is said once, above the plans, and not under each one', () => {
    renderWithPricing(
      <>
        <PlansCurrencyNote plans={[plan({ code: 'free', price: gbp(0), isFree: true }), plan()]} />
        <PlanCard view={view({ plan: plan({ code: 'free', price: gbp(0), isFree: true }) })} isSelected={false} onSelect={() => undefined} />
        <PlanCard view={view()} isSelected={false} onSelect={() => undefined} />
      </>
    );

    expect(
      screen.getAllByText(
        'Plans are charged in GBP. Diaspora does not convert currencies, so your MUR wallet cannot pay for them.',
        hidden
      )
    ).toHaveLength(1);
    expect(screen.queryByText(/cannot pay for this/, hidden)).toBeNull();
  });

  it('is not said when the plans are in the member\'s own currency', () => {
    renderWithPricing(<PlansCurrencyNote plans={[plan({ price: mur(39900) })]} />);

    expect(screen.queryByText(/charged in/, hidden)).toBeNull();
  });
});

describe('what a plan adds', () => {
  it('is counted once, in a neutral pill, and named for a screen reader', () => {
    renderWithPricing(
      <PlanCard
        view={view({
          relativeToCurrent: 'upgrade',
          gainedEntitlements: [
            { key: 'listings.concurrent', value: '25' },
            { key: 'analytics.advanced', value: null },
          ],
        })}
        isSelected={false}
        onSelect={() => undefined}
      />
    );

    expect(screen.getAllByText('Adds 2 features')).toHaveLength(1);
    expect(screen.queryByText('New', hidden)).toBeNull();
    expect(screen.getByLabelText(/Adds Live listings, Advanced analytics to your plan/)).toBeTruthy();
  });

  it('is not claimed when the member has no plan to add to', () => {
    renderWithPricing(<PlanCard view={view()} isSelected={false} onSelect={() => undefined} />);

    expect(screen.queryByText(/^Adds /, hidden)).toBeNull();
    expect(screen.queryByText('New', hidden)).toBeNull();
  });

  it('gives the current plan and a lower tier their own pill, not a count', () => {
    const gains = { gainedEntitlements: [{ key: 'analytics.advanced', value: null }] };

    const current = renderWithPricing(
      <PlanCard view={view({ ...gains, isCurrent: true })} isSelected={false} onSelect={() => undefined} />
    );
    expect(screen.getByText('Current')).toBeTruthy();
    expect(screen.queryByText(/^Adds /, hidden)).toBeNull();
    current.unmount();

    renderWithPricing(
      <PlanCard view={view({ ...gains, relativeToCurrent: 'downgrade' })} isSelected={false} onSelect={() => undefined} />
    );
    expect(screen.getByText('Lower tier')).toBeTruthy();
    expect(screen.queryByText(/^Adds /, hidden)).toBeNull();
  });
});
