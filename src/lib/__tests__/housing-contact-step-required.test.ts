// ─────────────────────────────────────────────────────────────────────────────
// The home wizard asks for a way to reach the landlord only when it will be shown
//
// Watched on a device, 16 Dec 2026: a first-time landlord who chose "Diaspora
// messages only" — "your number and email stay private" — was stopped on the
// contact step by "Still needed: Phone number". The number would have been
// shown to nobody, and the server opens a landlord profile with no contact at
// all (`LandlordContact.Create` takes none). The marketplace wizard asks for a
// number only when calls are offered; this one now asks the same way.
// ─────────────────────────────────────────────────────────────────────────────

// Imported under another name: it is a plain function despite its `use` prefix,
// and calling it here is not a hook call.
import { useListingProgress as listingProgress } from '@/components/screens/housing-create/useListingProgress';

const CONTACT_STEP = 4;

function stillNeededOnContactStep(contact: {
  contactPhone: string;
  contactEmail: string;
  publishContact: boolean;
}): string[] {
  const args = [
    { countryCode: 'MU' },
    { currentStep: CONTACT_STEP },
    { title: 'A home', summary: 'One line', description: 'More' },
    { cityName: 'Beau Bassin-Rose Hill', addressLine: 'Royal Road' },
    { rent: '100' },
    { coverPhoto: null },
    contact,
    { propertyType: 'apartment' },
  ] as unknown as Parameters<typeof listingProgress>;

  return listingProgress(...args).stillNeeded;
}

describe('the contact step of the home wizard', () => {
  it('needs nothing when members reach the landlord in the app only', () => {
    expect(stillNeededOnContactStep({ contactPhone: '', contactEmail: '', publishContact: false })).toEqual([]);
  });

  it('needs a phone number or an email when the landlord chose to show one', () => {
    expect(stillNeededOnContactStep({ contactPhone: '', contactEmail: '', publishContact: true })).toEqual([
      'Phone number or email',
    ]);
  });

  it('takes either one', () => {
    expect(
      stillNeededOnContactStep({ contactPhone: '', contactEmail: 'host@example.org', publishContact: true })
    ).toEqual([]);
    expect(
      stillNeededOnContactStep({ contactPhone: '+230 5 123 4567', contactEmail: '', publishContact: true })
    ).toEqual([]);
  });

  it('does not count spaces as a way to reach somebody', () => {
    expect(stillNeededOnContactStep({ contactPhone: '   ', contactEmail: ' ', publishContact: true })).toEqual([
      'Phone number or email',
    ]);
  });
});
