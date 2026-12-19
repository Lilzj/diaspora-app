/**
 * The convert screen says what the server said, about the number in the field
 * — 22 Oct 2026 (step 2, S2-5).
 *
 * It kept a reason table of its own keyed on a code the server never sends,
 * asserted " · no fee", labelled "Use all N" while filling in a capped number,
 * left a failed preview's error beside the next quote (and a stale quote beside
 * the next error), and let a slow answer for an earlier number replace the
 * answer for the current one.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { dateWords } from '@/lib/domain/date-words';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import type { Money } from '@/types/financial';
import type { RewardConversionPolicy, RewardConversionPreview } from '@/types/financial-gaps';

const mockPolicy = jest.fn();
const mockBalance = jest.fn();
const mockPreview = jest.fn();
const mockShowAlert = jest.fn();
const mockCreate = jest.fn();

jest.mock('@/hooks/financial-gaps', () => ({
  useConversionPolicy: () => ({ data: mockPolicy() }),
  useRewardBalance: () => ({ data: mockBalance() }),
  usePreviewConversion: () => ({ mutateAsync: mockPreview, isPending: false }),
  useCreateConversion: () => ({ mutateAsync: mockCreate, isPending: false }),
}));

jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: mockShowAlert, showToast: jest.fn() }),
}));

// eslint-disable-next-line import/first
import ConvertRewardsScreen from '../wallet/rewards/convert';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function gbp(minorUnits: number): Money {
  return { amount: minorUnits / 100, currency: 'GBP', minorUnits, exponent: 2, symbol: '£' };
}

function policy(overrides: Partial<RewardConversionPolicy> = {}): RewardConversionPolicy {
  return {
    isEligible: true,
    ineligibleReason: null,
    ineligibleCode: null,
    pointsPerMinorUnit: 2,
    pointsPerMajorUnit: 200,
    currency: 'GBP',
    exponent: 2,
    symbol: '£',
    minimumPoints: 10,
    maximumPoints: 1_000,
    holdDays: 14,
    availablePoints: 1_000,
    ...overrides,
  };
}

function quote(points: number, credit: number, pointsUsed = points): RewardConversionPreview {
  return {
    points,
    pointsUsed,
    grossValue: gbp(credit),
    fee: gbp(0),
    netValue: gbp(credit),
    isValid: true,
    refusalCode: null,
    refusalMessage: null,
  };
}

function refusal(points: number, message: string): RewardConversionPreview {
  return { ...quote(points, 0), isValid: false, refusalCode: 'financial.rewards.below_minimum', refusalMessage: message };
}

const PREVIEW_FAILED = new FinancialError({
  kind: 'network',
  message: 'We could not work out the value.',
  isRetryable: true,
  isTerminal: false,
  isIndeterminate: false,
});

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <ConvertRewardsScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Types a number and lets the 400 ms debounce and the preview answer run. */
async function enter(text: string) {
  fireEvent.changeText(screen.getByLabelText('Number of points to convert'), text);
  await act(async () => {
    jest.advanceTimersByTime(400);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockPolicy.mockReturnValue(policy());
  mockBalance.mockReturnValue({ available: 1_000, lifetimeEarned: 1_000, lifetimeConverted: 0, lifetimeSpent: 0 });
  mockPreview.mockReset();
  mockShowAlert.mockReset();
  mockCreate.mockReset();
});

afterEach(() => {
  jest.useRealTimers();
});

/** D-7 — 25 Oct 2026. Converted credit is held, and the receipt says until when. */
describe('the receipt', () => {
  async function convertAndConfirm(conversion: Record<string, unknown>) {
    mockPreview.mockResolvedValue(quote(500, 250));
    mockCreate.mockResolvedValue({
      conversionId: 'conversion-1',
      points: 500,
      grossValue: gbp(250),
      fee: gbp(0),
      netValue: gbp(250),
      transactionId: 'transaction',
      receiptReference: 'conversion-1',
      createdAt: '2026-10-22T10:00:00Z',
      completedAt: '2026-10-22T10:00:00Z',
      ...conversion,
    });

    renderScreen();
    await enter('500');

    fireEvent.press(screen.getByLabelText(/^Convert, /));
    const confirm = mockShowAlert.mock.calls[0][0].buttons[1];
    await act(async () => {
      await confirm.onPress();
    });
  }

  it('says when held credit can be spent or withdrawn', async () => {
    await convertAndConfirm({ status: 'Holding', availableAt: '2026-11-05T10:00:00Z' });

    const when = dateWords('2026-11-05T10:00:00Z');
    expect(
      screen.getByLabelText(`Converted. The credit is in your wallet and can be spent or withdrawn from ${when}.`)
    ).toBeTruthy();
  });

  it('says the credit is in the wallet when nothing holds it', async () => {
    await convertAndConfirm({ status: 'Completed', availableAt: null });

    expect(screen.getByLabelText('Converted. The credit is in your wallet.')).toBeTruthy();
  });
});

describe('when the member cannot convert', () => {
  it('shows the server’s reason, whatever it is', () => {
    mockPolicy.mockReturnValue(
      policy({
        isEligible: false,
        ineligibleReason: 'You need at least 500 points to convert. You have 320.',
        ineligibleCode: 'financial.rewards.below_minimum',
      })
    );

    renderScreen();

    expect(screen.getByText('You cannot convert points right now')).toBeTruthy();
    expect(screen.getByText('You need at least 500 points to convert. You have 320.')).toBeTruthy();
  });

  it('puts words to a bare code from the one shared map, never the code', () => {
    mockPolicy.mockReturnValue(
      policy({ isEligible: false, ineligibleReason: 'financial.rewards.daily_limit_reached' })
    );

    renderScreen();

    expect(screen.getByText('You have converted as much as you can today.')).toBeTruthy();
    expect(screen.queryByText(/financial\.rewards/)).toBeNull();
  });

  // RWD-14, CS-4a: a hold is the one refusal a member can ask about.
  it('offers a held member a review of their own hold', () => {
    useAuthStore.setState({ user: { userId: 'member-1' } as never });
    mockPolicy.mockReturnValue(
      policy({
        isEligible: false,
        ineligibleReason: 'Conversion is paused on your account. You can ask us to review it.',
        ineligibleCode: 'financial.rewards.not_eligible',
      })
    );

    renderScreen();
    fireEvent.press(screen.getByLabelText('Ask for a review'));

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/profile/appeals',
      params: { type: 'RewardHold', targetId: 'member-1' },
    });
  });

  it('offers no review for a refusal that is not a hold', () => {
    mockPolicy.mockReturnValue(
      policy({ isEligible: false, ineligibleCode: 'financial.rewards.below_minimum' })
    );

    renderScreen();

    expect(screen.queryByLabelText('Ask for a review')).toBeNull();
  });
});

describe('the rate and the limits', () => {
  it('prices one whole unit by the currency’s own exponent', () => {
    mockPolicy.mockReturnValue(
      policy({ currency: 'JPY', exponent: 0, symbol: '¥', pointsPerMinorUnit: 2, pointsPerMajorUnit: 2 })
    );

    renderScreen();

    expect(screen.getByText('2 points = 1 JPY')).toBeTruthy();
    expect(screen.queryByText('200 points = 1 JPY')).toBeNull();
  });

  it('makes no claim about a fee', () => {
    renderScreen();

    expect(screen.queryByText(/fee/i)).toBeNull();
  });

  it('offers the most the member can convert, and says so, when that is below the balance', () => {
    mockPolicy.mockReturnValue(policy({ maximumPoints: 400 }));

    renderScreen();

    fireEvent.press(screen.getByText('Use the most you can (400)'));

    expect(screen.getByLabelText('Number of points to convert').props.value).toBe('400');
    expect(screen.queryByText(/Use all/)).toBeNull();
  });

  it('says "use all" when nothing caps it', () => {
    renderScreen();

    expect(screen.getByText('Use all 1,000')).toBeTruthy();
  });

  /** Q3: points still vesting cannot be converted, so they are not offered. */
  it('counts only vested points', () => {
    mockBalance.mockReturnValue({ available: 600, pending: 400, lifetimeEarned: 1_000, lifetimeConverted: 0, lifetimeSpent: 0 });
    mockPolicy.mockReturnValue(policy({ availablePoints: 600 }));

    renderScreen();

    expect(screen.getByText('Use all 600')).toBeTruthy();
    expect(screen.queryByText('Use all 1,000')).toBeNull();
  });
});

/**
 * The points it takes — 23 Oct 2026. The server takes the fewest points that
 * buy the credit, so 1,001 points at two a penny takes 1,000 and leaves one;
 * the confirmation said all 1,001 would go.
 */
describe('the points a conversion takes', () => {
  it('says how many points it takes, and that the rest stay, before and at confirmation', async () => {
    mockPreview.mockResolvedValue(quote(1_001, 500, 1_000));

    renderScreen();
    await enter('1001');

    expect(
      screen.getByText(
        'Uses 1,000 points. The other point is worth less than the smallest amount of credit, so it stays with you.'
      )
    ).toBeTruthy();

    fireEvent.press(screen.getByLabelText(/^Convert, /));

    const message: string = mockShowAlert.mock.calls[0][0].message;
    expect(message).toMatch(/^1,000 points become .+ of Diaspora credit\. The other point is worth less/);
    expect(message).not.toContain('1,001');
  });

  it('says nothing about points left over when it takes them all', async () => {
    mockPreview.mockResolvedValue(quote(1_000, 500));

    renderScreen();
    await enter('1000');

    expect(screen.getByText('Uses 1,000 points.')).toBeTruthy();

    fireEvent.press(screen.getByLabelText(/^Convert, /));

    expect(mockShowAlert.mock.calls[0][0].message).not.toContain('stays with you');
  });
});

/**
 * D-7 — 31 Oct 2026. A conversion cannot be undone, and only the receipt said
 * the credit was held, by when the points had already gone.
 */
describe('the hold', () => {
  async function confirmation() {
    mockPreview.mockResolvedValue(quote(500, 250));

    renderScreen();
    await enter('500');

    fireEvent.press(screen.getByLabelText(/^Convert, /));

    return mockShowAlert.mock.calls[0][0].message as string;
  }

  it('says how long credit is held, on the screen and at confirmation', async () => {
    const message = await confirmation();

    expect(screen.getByText('The credit can be spent or withdrawn 14 days after you convert.')).toBeTruthy();
    expect(message).toContain('The credit can be spent or withdrawn 14 days after you convert.');
  });

  it('reads the hold out with the rate', () => {
    renderScreen();

    expect(screen.getByLabelText(/14 days after you convert\.$/)).toBeTruthy();
  });

  it('counts one day as one day', async () => {
    mockPolicy.mockReturnValue(policy({ holdDays: 1 }));

    expect(await confirmation()).toContain('withdrawn 1 day after you convert.');
  });

  it.each([
    ['there is none', 0],
    ['the server does not state one', null],
  ])('says nothing about a hold when %s', async (_, holdDays) => {
    mockPolicy.mockReturnValue(policy({ holdDays }));

    const message = await confirmation();

    expect(screen.queryByText(/spent or withdrawn/)).toBeNull();
    expect(message).not.toContain('spent or withdrawn');
  });
});

describe('the preview describes the number in the field', () => {
  it('drops an earlier failure once a preview succeeds', async () => {
    mockPreview.mockRejectedValueOnce(PREVIEW_FAILED).mockResolvedValueOnce(quote(500, 250));

    renderScreen();

    await enter('100');
    expect(screen.getByText('We could not work out the value.')).toBeTruthy();

    await enter('500');
    expect(screen.getByText('You would receive')).toBeTruthy();
    expect(screen.queryByText('We could not work out the value.')).toBeNull();
  });

  it('drops an earlier quote once a preview fails', async () => {
    mockPreview.mockResolvedValueOnce(quote(500, 250)).mockRejectedValueOnce(PREVIEW_FAILED);

    renderScreen();

    await enter('500');
    expect(screen.getByText('You would receive')).toBeTruthy();

    await enter('600');
    expect(screen.queryByText('You would receive')).toBeNull();
    expect(screen.getByText('We could not work out the value.')).toBeTruthy();
  });

  it('ignores a slow answer for a number the member has since changed', async () => {
    let answerFirst: (value: RewardConversionPreview) => void = () => undefined;
    let answerSecond: (value: RewardConversionPreview) => void = () => undefined;

    mockPreview
      .mockImplementationOnce(() => new Promise((resolve) => { answerFirst = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { answerSecond = resolve; }));

    renderScreen();

    await enter('5');
    await enter('1000');

    await act(async () => {
      answerSecond(quote(1_000, 500));
    });
    await act(async () => {
      answerFirst(refusal(5, 'The smallest conversion is 10 points.'));
    });

    expect(screen.getByText('You would receive')).toBeTruthy();
    expect(screen.queryByText('The smallest conversion is 10 points.')).toBeNull();
  });

  it('clears the quote and the error when the field is emptied', async () => {
    mockPreview.mockResolvedValueOnce(quote(500, 250));

    renderScreen();

    await enter('500');
    expect(screen.getByText('You would receive')).toBeTruthy();

    await enter('');
    expect(screen.queryByText('You would receive')).toBeNull();
  });
});
