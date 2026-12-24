/**
 * What a landlord is told when a new home is saved and not published (24 Dec 2026).
 *
 * "Publish it from your listings" named a list that nothing led to, and that list had no button for it either. The
 * home's own page has one, so the message leads there.
 */
import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useHousingPublish } from '@/components/screens/housing-create/useHousingPublish';
import { createAndPublishListing } from '@/lib/api/housing-listings-api';

const mockShowAlert = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: mockShowAlert, showToast: jest.fn() }),
}));
jest.mock('@/lib/api/housing-listings-api', () => ({ createAndPublishListing: jest.fn() }));
jest.mock('@/lib/platform/device-drafts', () => ({ clearDeviceDraft: jest.fn() }));

const HOME = '01a13a4e-b829-79a1-9800-8fe91eed58d1';

/** A filled-in form, as the wizard's steps hold it between them. */
const form = {
  countryCode: 'MU',
  landlordDisplayName: 'Zoe',
  setIsSubmitting: jest.fn(),
  title: 'Two rooms in Rose Hill',
  summary: 'Quiet and bright.',
  description: 'Two rooms on the first floor.',
  bedrooms: '2',
  bathrooms: '1',
  furnished: '',
  houseRulesText: '',
  selectedLifestyleMatches: {},
  cityName: 'Rose Hill',
  addressLine: '',
  landmark: '',
  coordinates: null,
  rent: '9500',
  currency: 'MUR',
  deposit: '',
  billsIncluded: false,
  internetIncluded: false,
  parkingAvailable: false,
  leaseDuration: '',
  coverPhoto: null,
  galleryPhotos: [],
  contactPhone: '',
  contactEmail: '',
  publishContact: false,
  heldContact: null,
  amenityKeys: [],
  listingType: 'Rent',
  propertyType: 'apartment',
  accommodationTypes: [{ key: 'apartment' }],
  furnishingOptions: [],
  leaseOptions: [],
} as never;

it.each(['incomplete', 'refused', 'unknown'] as const)('leads to the home when the publication was %s', async (reason) => {
  (createAndPublishListing as jest.Mock).mockResolvedValue({ kind: 'draft-only', listingId: HOME, reason });
  const { result } = renderHook(() => useHousingPublish(form, form, form, form, form, form, form, form, form));

  await act(async () => void (await result.current.handlePublish()));

  const alert = mockShowAlert.mock.calls.at(-1)?.[0] as {
    title: string;
    message: string;
    buttons?: { text: string; onPress?: () => void }[];
  };
  expect(alert.title).toBe('Saved as a draft — not yet visible');
  expect(alert.message).not.toMatch(/your listings/);

  alert.buttons?.find((button) => button.text === 'Open its page')?.onPress?.();
  expect(router.replace).toHaveBeenLastCalledWith({ pathname: '/housing/[id]', params: { id: HOME } });
});
