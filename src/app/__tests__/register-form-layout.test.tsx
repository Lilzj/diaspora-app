/**
 * Registration's lines sit under the fields they are about (visual audit
 * VI-034, Wave 3j, 14 Dec 2026).
 *
 * Two lines sat under the referral code, the last field: the server's verdict
 * on the password, and "You will use this to sign in if you ever lose access to
 * your phone number", which was about the email and was no longer true (signing
 * in has been by email and password alone since 5 Oct 2026). The verdict is now
 * the password field's own error, and the email says what it is for. The
 * checklist's run into the next label is spacing, and was checked on a device.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { checkPassword } from '@/lib/api/auth-api';

import RegisterScreen from '../(auth)/register';

jest.mock('@/lib/api/auth-api', () => ({ checkPassword: jest.fn() }));
jest.mock('@/lib/platform/registration-draft', () => ({ setRegistrationDraft: jest.fn() }));
jest.mock('@/lib/api/legal-api', () => ({ fetchLegalDocuments: jest.fn(() => Promise.resolve([])) }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const VERDICT = 'Choose a password that is not built on a common word.';

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient();
});
afterEach(() => client.clear());

function showForm() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={client}>
          <RegisterScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** The part of the rendered tree these helpers read. */
interface Rendered {
  type: string;
  children: (Rendered | string)[] | null;
}

/** The words of a rendered `Text`, nested ones included. */
function words(node: Rendered): string {
  return (node.children ?? []).map((child) => (typeof child === 'string' ? child : words(child))).join('');
}

/** Every `Text` on screen, top to bottom. */
function textsInOrder(node: Rendered | Rendered[] | null): string[] {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap(textsInOrder);
  if (node.type === 'Text') return [words(node)];
  return (node.children ?? []).flatMap((child) => (typeof child === 'string' ? [] : textsInOrder(child)));
}

/** Asserts `expected` appear in this order on screen. */
function expectInOrder(expected: string[]) {
  const texts = textsInOrder(screen.toJSON());
  const at = expected.map((text) => texts.indexOf(text));
  expect(at.every((index) => index >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
}

describe('the registration form', () => {
  it('says under the email that it is how the member signs in', () => {
    showForm();

    expectInOrder(['Email address', 'You will sign in with this email and your password.', 'Password']);
    expect(screen.queryByText(/lose access to your phone number/)).toBeNull();
  });

  it('puts the server’s word on the password under the password, not under the referral code', async () => {
    (checkPassword as jest.Mock).mockResolvedValue({ accepted: false, message: VERDICT });
    showForm();

    fireEvent.changeText(screen.getByLabelText('Full name'), 'Test Member');
    fireEvent.changeText(screen.getByLabelText('Email address'), 'member@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'Kestrel-Harbour-42!');
    fireEvent.press(screen.getByText('Next: choose origin'));

    expect(await screen.findByText(VERDICT)).toBeTruthy();
    expectInOrder(['Password', VERDICT, 'Referral code (optional)']);
  });
});
