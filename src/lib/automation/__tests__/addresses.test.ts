/**
 * Whom an automation is for survives the way from one screen to the next —
 * 23 Dec 2026. That the screens use these is `automation-says-who-it-is-for.test.tsx`.
 */
import { builderAddress, ownerKindFrom, readyMadeAddress } from '../addresses';

const LAGOS = '01a05770-33f2-7600-8000-0000000000b1';

describe('the scope an address names', () => {
  it.each([
    'user',
    'creator',
    'community',
    'organization',
    'provider',
    'employer',
    'landlord',
    'seller',
  ] as const)('is %s when the address was made for it', (kind) => {
    const { searchParams } = new URL(readyMadeAddress(kind), 'https://app.example');

    expect(ownerKindFrom(searchParams.get('scope') ?? undefined)).toBe(kind);
  });

  it.each([undefined, '', 'platform', 'Organization', 'anybody'])('is the member’s own for %p', (scope) => {
    expect(ownerKindFrom(scope)).toBe('user');
  });
});

describe('the builder’s address', () => {
  it.each(['organization', 'community'] as const)('says which %s, by its id', (ownerKind) => {
    expect(builderAddress({ ownerKind, ownerId: LAGOS })).toBe(`/automation/create?scope=${ownerKind}&group=${LAGOS}`);
  });

  it('names no group when there is none to name', () => {
    expect(builderAddress({ ownerKind: 'organization', ownerId: '' })).toBe('/automation/create?scope=organization');
  });

  it.each(['user', 'creator', 'seller'] as const)('leaves the member’s own id out of it, as %s', (ownerKind) => {
    expect(builderAddress({ ownerKind, ownerId: LAGOS })).toBe(`/automation/create?scope=${ownerKind}`);
  });

  it('takes the template with it, where it starts from one', () => {
    expect(builderAddress({ ownerKind: 'user', ownerId: 'me' }, 'event-reminder')).toBe(
      '/automation/create?scope=user&template=event-reminder'
    );
    expect(builderAddress({ ownerKind: 'user', ownerId: 'me' }, null)).toBe('/automation/create?scope=user');
  });
});
