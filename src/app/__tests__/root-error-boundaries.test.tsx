/**
 * The root layout installs both error boundaries, and no route group opts out.
 *
 * How the two behave is held in `components/layout/__tests__/ErrorFallback.test.tsx`,
 * through Expo Router. This holds the wiring: the real root layout exports them,
 * so a refactor that drops an export (the app had no boundary at all until
 * 20 Dec 2026, and one failing screen blanked it) fails here.
 */
import fs from 'fs';
import path from 'path';
import { AppErrorFallback, ScreenErrorFallback } from '@/components/layout/ErrorFallback';

jest.mock('../../../global.css', () => ({}));
jest.mock('@/mocks', () => ({ initMocks: jest.fn() }));
jest.mock('@/providers/app-provider', () => ({
  AppProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/legal/AgreementGate', () => ({
  AgreementGate: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/explore/TourProvider', () => ({
  TourProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/StartupLocationPrompt', () => ({ StartupLocationPrompt: () => null }));
jest.mock('@/components/VerificationDecisionNotice', () => ({ VerificationDecisionNotice: () => null }));
jest.mock('@/components/StartupNotificationPrompt', () => ({ StartupNotificationPrompt: () => null }));
jest.mock('@/components/RealtimeAlerts', () => ({ RealtimeAlerts: () => null }));
jest.mock('@/hooks/presence', () => ({ PresenceReporter: () => null }));
jest.mock('@/lib/api/telemetry-api', () => ({ startTelemetryDelivery: jest.fn(() => () => undefined) }));

// eslint-disable-next-line import/first
import * as rootLayout from '../_layout';

const APP_DIR = path.join(__dirname, '..');

function layoutsBelowRoot(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : layoutsBelowRoot(full);
    return entry.name === '_layout.tsx' && dir !== APP_DIR ? [full] : [];
  });
}

describe('the root layout', () => {
  it('gives every screen its own boundary', () => {
    expect(rootLayout.unstable_settings.screenErrorBoundary).toBe(ScreenErrorFallback);
  });

  it('catches whatever no screen boundary catches', () => {
    expect(rootLayout.ErrorBoundary).toBe(AppErrorFallback);
  });
});

describe('the nested layouts', () => {
  const layouts = layoutsBelowRoot(APP_DIR);

  it('are all found', () => {
    // 16 on 20 Dec 2026. A walk that found none would pass the next test vacuously.
    expect(layouts.length).toBeGreaterThanOrEqual(16);
  });

  it('leave the screen boundary in place', () => {
    // `screenErrorBoundary: null` in a nested layout takes the boundary away from
    // every screen in its group. A group that needs a different fallback should
    // set one, and say why, rather than none.
    const optingOut = layouts
      .filter((file) => /screenErrorBoundary/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(APP_DIR, file));
    expect(optingOut).toEqual([]);
  });
});
