/**
 * A provider's hours on the phone's clock (19 Dec 2026).
 *
 * The server's `displayText` is always the 24-hour clock ("09:00 – 18:00"), so the
 * device pass found it under Business hours on a phone set to 12-hour. The screen now
 * draws each of the day's `windows` through `timeWords`, and keeps the server's text
 * only when the windows are missing or a time does not read.
 */
import { providerHoursWords, type ProviderOperatingHours } from '../api/providers-api';

function day(over: Partial<ProviderOperatingHours> = {}): ProviderOperatingHours {
  return {
    dayOfWeek: 'Monday',
    isClosed: false,
    isSpecified: true,
    windows: [{ windowId: 'w1', opensAt: '09:00', closesAt: '18:00', crossesMidnight: false }],
    displayText: '09:00 – 18:00',
    ...over,
  };
}

const SPLIT = [
  { windowId: 'a', opensAt: '09:00', closesAt: '12:30', label: 'Morning', crossesMidnight: false },
  { windowId: 'b', opensAt: '20:00', closesAt: '02:00', crossesMidnight: true },
];

describe('providerHoursWords', () => {
  it('draws every window, earliest first, on the 24-hour clock Jest reads', () => {
    expect(providerHoursWords(day())).toBe('09:00 – 18:00');
    expect(providerHoursWords(day({ windows: SPLIT }))).toBe('09:00 – 12:30, 20:00 – 02:00');
  });

  it('follows a phone set to the 12-hour clock', () => {
    jest.isolateModules(() => {
      jest.doMock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: false }] }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const api = require('../api/providers-api') as typeof import('../api/providers-api');
      expect(api.providerHoursWords(day())).toBe('9:00 am – 6:00 pm');
      expect(api.providerHoursWords(day({ windows: SPLIT }))).toBe('9:00 am – 12:30 pm, 8:00 pm – 2:00 am');
    });
  });

  it('says Closed for a day the provider closes, whatever the windows hold', () => {
    expect(providerHoursWords(day({ isClosed: true, windows: [], displayText: 'Closed' }))).toBe('Closed');
  });

  it("keeps the server's text when the windows are missing or a time does not read", () => {
    expect(providerHoursWords(day({ windows: undefined }))).toBe('09:00 – 18:00');
    expect(providerHoursWords(day({ windows: [], displayText: '' }))).toBe('');
    const unreadable = [{ windowId: 'x', opensAt: '9am', closesAt: '18:00', crossesMidnight: false }];
    expect(providerHoursWords(day({ windows: unreadable }))).toBe('09:00 – 18:00');
  });
});
