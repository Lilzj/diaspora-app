/**
 * Export and deletion name the part of Diaspora holding each data set in the member's words, not
 * the backend's module names (VI-069).
 */
import { moduleLabel } from '@/lib/privacy/module-labels';

describe('moduleLabel', () => {
  it('names the modules the audit found on screen in words', () => {
    expect(moduleLabel('CommunityProgramme')).toBe('Community programmes');
    expect(moduleLabel('Identity')).toBe('Your account');
    expect(moduleLabel('Financial')).toBe('Wallet and payments');
  });

  it('still speaks words for a module it does not know', () => {
    expect(moduleLabel('ReputationLedger')).toBe('Reputation ledger');
    expect(moduleLabel('SMSGateway')).toBe('Sms gateway');
    expect(moduleLabel('data_retention')).toBe('Data retention');
  });

  it('never returns a code name with its capitals run together', () => {
    for (const name of ['CommunityLife', 'NotificationsV2', 'UserMediaAssets']) {
      expect(moduleLabel(name)).not.toMatch(/[a-z][A-Z]/);
    }
  });
});
