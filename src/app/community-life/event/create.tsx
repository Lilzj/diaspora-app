import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, KeyboardAvoidingView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FeatureGate } from '@/components/FeatureGate';
import { SearchableSelect } from '@/components/forms/SearchableSelect';
import { coordinatesOf } from '@/lib/platform/place-coordinates';
import type { EventFormState } from '@/types/community-life';
import { useCommunityLifeCatalogue } from '@/hooks/community-life-catalogue';
import { useAuthStore } from '@/store/auth';
import { useLocationStore, getActiveLocation } from '@/store/location';
import { toEventCategoryKey } from '@/lib/domain/community-life-catalogue';
import { ImagePickerInput } from '@/components/ImagePickerInput';
import { PhoneInputWithCode } from '@/components/PhoneInputWithCode';
import { useNotification } from '@/providers/notification-provider';
import { palettes } from '@/design-system';
import { defaultScheduleDate } from '@/utils/calendar-date';
import { createEventSeries, type CreateEventSeriesRequest } from '@/lib/api/community-life-api';
import { saveAsSeries, seriesCreated, seriesNotCreated, type NotSaved } from '@/lib/community/form-draft-words';
import { isDraftGone, removeEventDraft, type EventDraft } from '@/lib/community/form-drafts';
import { entryCostProblem, entryCostToSend, entryCostWords, FREE_ENTRY } from '@/lib/community/entry-cost';
import { clock, minutesLong, minutesOf, timesProblem, toInstants } from '@/lib/community/event-times';
import { useEventDraft } from '@/hooks/community-life';
import { backOr, openCreatedButton } from '@/lib/platform/navigation';
import { EventCommunityCard, useEventCommunity } from '@/components/community-directory/EventCommunityCard';
import { WizardHeader } from '@/components/forms/WizardHeader';
import { WizardFooter } from '@/components/forms/WizardFooter';
import { FilterChips } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Toggle } from '@/components/Toggle';
import { EntryCostField } from '@/components/community/EntryCostField';
import { EventTimezoneCard, EventWhenFields } from '@/components/community/EventWhenFields';
import { EventAddressFields, EventTownFields } from '@/components/community/EventWhereFields';
import {
  eventCommunityRefusal,
  isEventCommunityForbidden,
} from '@/lib/community/event-posting';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';
import { dateRangeWords, timeWords } from '@/lib/domain/date-words';

/** The six steps, by the name each one is headed with. */
const STEPS = ['Category', 'Details', 'Date & time', 'Location', 'Contact & pricing', 'Preview & publish'] as const;

// Event categories are the server's since 13 Oct 2026 (`useCommunityLifeCatalogue`).
// The form's own 29 labels were folded onto the server's 18 keys, so a member who
// picked "Birthday" or "Comedy Show" saw that and was filed under something else.

/**
 * The form's words for how often, in the platform's.
 *
 * "Annual" is this screen's; `RecurrenceFrequency.Yearly` is the platform's.
 */
const RECURRENCE_FREQUENCIES: Record<string, string> = {
  Weekly: 'Weekly',
  Monthly: 'Monthly',
  Annual: 'Yearly',
};

const LABEL = 'text-xs font-bold text-content-muted uppercase tracking-wider mb-2';

export default function CreateEventScreen() {
  const { showAlert } = useNotification();
  const gutter = useScreenGutter();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDraftSaving, setIsDraftSaving] = useState(false);
  const draft = useEventDraft();
  // Counts up when the photo is taken out of the form, because its field draws what was chosen in it.
  const [photoField, setPhotoField] = useState(0);

  // Wizard state
  const residenceCountry = useAuthStore((state) => state.user?.residenceCountry);
  const activeLocation = useLocationStore(getActiveLocation);

  const [formData, setFormData] = useState<EventFormState>({
    category: 'networking',
    title: '',
    summary: '',
    description: '',
    // Remediation Wave E. This was an Unsplash URL, so an event created without
    // a photograph shipped with a stock one that looked like a choice somebody
    // had made. It now holds a `mediaId` or nothing, and nothing renders as
    // nothing.
    coverImage: '',
    gallery: [],
    // ── DEFECT-012 ──────────────────────────────────────────────────────────
    //
    // This was the literal `'2026-07-15'`. A hardcoded date is a future date
    // exactly once — for as long as it takes the calendar to reach it — and
    // afterwards it is a date the platform refuses. `CreateEventCommand` checks
    // the end time against now and answers
    //
    //     400 — "That event would already be over."
    //
    // which the member met **at the final Publish tap, after six steps**, having
    // never touched the date field because it looked already filled in.
    //
    // Found by driving this screen on a device: the form offered 15 July and the
    // day was 20 August. A default has to be computed, or it is a countdown.
    date: defaultScheduleDate(),
    time: '18:00',
    endTime: '20:00',
    endDate: '',
    // IANA, not an abbreviation. `TimeZoneId` cannot parse 'BST', and 'BST' is
    // British Summer Time for half the year and Bangladesh Standard Time all of
    // it. `startsAt`/`endsAt` are computed in this zone.
    // ── The device's zone, not Europe/London ────────────────────────────────
    //
    // This was hardcoded to `Europe/London`, three lines above a comment
    // promising the place was "defaulted from the member's residence, editable,
    // never silently assumed". `countryCode` honoured that promise; the city,
    // the area and the zone did not: a member in Port Louis opened the form on
    // country MU, city London, area Peckham and British Summer Time, and
    // `startsAt`/`endsAt` were computed in that zone.
    timezone:
      (typeof Intl !== 'undefined' &&
        Intl.DateTimeFormat().resolvedOptions().timeZone) ||
      'UTC',
    // The member's verified country of residence, never asked (owner's rule,
    // 14 Oct 2026); filled by the effect below once the session is restored.
    countryCode: '',
    // Empty, because the app does not know. The effect below fills these from
    // the member's active discovery location when there is one.
    cityName: '',
    areaName: '',
    addressLine: '',
    landmark: '',
    organizerName: '',
    phone: '',
    whatsapp: '',
    website: '',
    email: '',
    cost: FREE_ENTRY,
    isRecurring: false,
    recurrencePattern: 'Weekly'
  });

  /**
   * Prefill the country from the member's residence, once.
   *
   * An effect rather than a `useState` initialiser because the session is
   * restored asynchronously — `store/auth.ts` reads the keystore on mount, so at
   * first render `user` is null and an initialiser would capture the empty
   * string permanently. Guarded on the field being untouched so it can never
   * overwrite a country the member chose themselves.
   */
  useEffect(() => {
    if (!residenceCountry) return;
    setFormData((prev) => (prev.countryCode ? prev : { ...prev, countryCode: residenceCountry }));
  }, [residenceCountry]);

  // The member's active discovery location is the best guess for where they are
  // holding an event, and it is a guess they made — either by choosing a place
  // or by letting the handset locate them. Only fills blanks, never overwrites.
  useEffect(() => {
    if (!activeLocation) return;
    setFormData((prev) => ({
      ...prev,
      cityName: prev.cityName || activeLocation.cityName,
      areaName: prev.areaName || activeLocation.neighborhood,
    }));
  }, [activeLocation]);

  // "Post in community" (21 Oct 2026). Set at creation only; a repeating series
  // has no such field and is not offered it.
  const posting = useEventCommunity(draft.saved, Boolean(formData.isRecurring));
  const postCommunity = posting.community;
  const communityIdToSend = formData.isRecurring ? undefined : (postCommunity?.id ?? undefined);

  const { eventCategories, eventCategoryName, isLoading: catalogueLoading, isUnavailable: catalogueUnavailable } = useCommunityLifeCatalogue();

  const updateField = <K extends keyof EventFormState>(key: K, value: EventFormState[K]) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };
  const updateFields = (fields: Partial<EventFormState>) => setFormData((prev) => ({ ...prev, ...fields }));

  const handleNext = () => {
    setStep(prev => prev + 1);
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(prev => prev - 1);
    } else {
      backOr();
    }
  };

  /**
   * The create payload, as `CreateEventRequest` actually declares it.
   *
   * ── This screen could not create an event ──────────────────────────────────
   *
   * `CreateEventRequest` declares six `required` members and this payload
   * supplied **one**. C# `required` means System.Text.Json refuses the body
   * before any handler runs, so every publish and every draft-save 400'd, and
   * the screen reported "Failed to publish event" — which read as a network
   * problem.
   *
   * Wave E edited this very function: it corrected `coverImage` → `media` and
   * left a comment about *"a property the server has no field for, discarded
   * silently"*. It fixed the one field it was looking at and did not read the
   * other five. The comment it left is about this class of defect.
   *
   * What changed, field by field:
   *
   *   `summary`      new required field on the form; not truncated from
   *                  `description`, which the DTO declares separately.
   *   `categoryKey`  the seeded catalogue key, via `toEventCategoryKey`. The
   *                  display string ('Naming Ceremony') matched a real key for
   *                  6 of 28 categories by accident; writes 404 on the rest.
   *   `startsAt`/    composed from date + time in the event's IANA zone. `date`,
   *   `endsAt`       `time`, `endTime` and an abbreviation are all gone.
   *   `countryCode`  new required field, defaulted from residence, editable.
   *   `cost`         free, or what one person pays here, or paid at the door.
   *   `venue`        `addressLine`/`landmark` nested where the DTO puts them.
   *   `contact`      phone/whatsapp/website/email likewise.
   *
   * **`status` is gone.** The DTO has no such member, and the route's own
   * summary says it *"lands as a private draft whatever this says"*. Sending it
   * asked for something the contract does not offer; publishing is a separate
   * act with its own permission and readiness checks.
   *
   * Returns null when the wall clock cannot be parsed, so the caller refuses
   * rather than posting a body the server will reject.
   */
  /**
   * The venue's coordinates (14 Oct 2026). The form has no venue pin of its
   * own, so it is the picked town's, when the town was picked from Google and
   * is still the one on the form; otherwise none, never half a pair.
   */
  const venueCoordinates = (): { latitude?: number; longitude?: number } => {
    if (!formData.cityName.trim()) return {};
    const pin = coordinatesOf(formData);
    return pin.latitude === null || pin.longitude === null
      ? {}
      : { latitude: pin.latitude, longitude: pin.longitude };
  };

  const buildPayload = (): EventDraft | null => {
    const instants = toInstants(formData);
    if (!instants) return null;

    return {
      title: formData.title.trim(),
      summary: formData.summary.trim(),
      description: formData.description.trim() || undefined,
      categoryKey: toEventCategoryKey(formData.category),
      startsAt: instants.startsAt,
      endsAt: instants.endsAt,
      timeZoneId: formData.timezone || undefined,
      countryCode: formData.countryCode.trim().toUpperCase(),
      cityName: formData.cityName.trim() || undefined,
      regionName: formData.areaName.trim() || undefined,
      hostName: formData.organizerName.trim() || undefined,
      ...entryCostToSend(formData.cost),
      venue: {
        addressLine1: formData.addressLine.trim() || undefined,
        landmark: formData.landmark?.trim() || undefined,
        ...venueCoordinates(),
      },
      contact: {
        phone: formData.phone?.trim() || undefined,
        // `whatsApp`, as `ContactDetailsRequest.cs` spells it — the org
        // register form already did. **This was not a defect**: minimal APIs
        // and controllers both run on `JsonSerializerDefaults.Web`, which
        // matches property names case-insensitively, so `whatsapp` bound
        // perfectly well. It is corrected because the contract says `WhatsApp`
        // and because the two Community Life forms disagreeing about it is how
        // somebody later concludes one of them is broken.
        whatsApp: formData.whatsapp?.trim() || undefined,
        website: formData.website?.trim() || undefined,
        email: formData.email?.trim() || undefined,
      },
      media: formData.coverImage ? [{ mediaId: formData.coverImage, role: 'Cover' }] : [],
      communityId: communityIdToSend,
    };
  };

  /**
   * The same event, as a repeating one.
   *
   * **The toggle collected a pattern and threw it away.** `CreateEventRequest`
   * has no recurrence fields, so a member who set up a weekly meetup got a
   * single event and nothing said otherwise. A series is its own route with its
   * own shape: a start date and time with a duration, because a series has no
   * one start.
   *
   * `endKind: 'Never'` matches what the form asks — it asks how often, not
   * until when — and the platform tops occurrences up to a rolling horizon,
   * so "never" is a real answer here rather than a missing one.
   */
  const buildSeriesPayload = (publish: boolean): CreateEventSeriesRequest | null => {
    // By the clock: the server keeps a time of day and a length, and works out each date itself.
    const starts = minutesOf(formData.time);
    const durationMinutes = minutesLong(formData);
    if (starts === null || durationMinutes === null) return null;

    return {
      title: formData.title.trim(),
      summary: formData.summary.trim(),
      description: formData.description.trim() || undefined,
      categoryKey: toEventCategoryKey(formData.category),
      startDate: formData.date,
      startTime: clock(starts),
      durationMinutes,
      timeZoneId: formData.timezone || undefined,
      recurrence: {
        frequency: RECURRENCE_FREQUENCIES[formData.recurrencePattern ?? 'Weekly'] ?? 'Weekly',
        interval: 1,
        endKind: 'Never',
      },
      countryCode: formData.countryCode.trim().toUpperCase(),
      cityName: formData.cityName.trim() || undefined,
      regionName: formData.areaName.trim() || undefined,
      venue: {
        addressLine1: formData.addressLine.trim() || undefined,
        landmark: formData.landmark?.trim() || undefined,
        ...venueCoordinates(),
      },
      contact: {
        phone: formData.phone?.trim() || undefined,
        whatsApp: formData.whatsapp?.trim() || undefined,
        email: formData.email?.trim() || undefined,
        website: formData.website?.trim() || undefined,
      },
      ...entryCostToSend(formData.cost),
      isFamilyFriendly: false,
      isChildFriendly: false,
      isStudentFocused: false,
      publish,
    };
  };

  /**
   * What the server needs before it will accept anything.
   *
   * Checked here rather than left to the 400, because a required field the form
   * never asked for produces an error the member cannot act on — which is what
   * this screen did for every submission it has ever made.
   */
  const missingRequired = (): string | null => {
    if (!formData.title.trim()) return 'Give the event a title.';
    if (!formData.summary.trim()) return 'Add a one-line summary — it is what people see in a list.';
    if (!formData.countryCode.trim()) return 'Your profile has no country of residence. Set it on your profile first.';
    return timesProblem(formData) ?? entryCostProblem(formData.cost);
  };

  /**
   * What each step will not go forward without, by the name above the field.
   *
   * <p>
   * <b>Two of these were never asked for until the last tap.</b> The steps
   * checked the title, the summary, the description and the address line, each
   * in a "Validation Error" alert after the member had already moved; the
   * country and the date were checked only in `missingRequired`, which runs at
   * Publish. So an organiser could fill in six steps, tap Publish, and be told
   * to choose a country they last saw two steps ago.
   * </p>
   * <p>
   * Step 1 is the event type, which is defaulted rather than blank, and steps 5
   * and 6 collect nothing the platform refuses a draft without. They declare
   * empty lists, which is a step somebody decided about rather than one nobody
   * looked at.
   * </p>
   */
  const requiredByStep: Record<number, { label: string; ok: boolean }[]> = {
    1: [],
    2: [
      { label: 'Event title', ok: formData.title.trim().length > 0 },
      { label: 'One-line summary', ok: formData.summary.trim().length > 0 },
      { label: 'Description', ok: formData.description.trim().length > 0 },
    ],
    3: [
      { label: 'Date', ok: formData.date.trim().length > 0 },
      { label: 'Start time', ok: formData.time.trim().length > 0 },
      { label: 'End time', ok: formData.endTime.trim().length > 0 },
    ],
    4: [
      { label: 'Country of residence (set it on your profile)', ok: formData.countryCode.trim().length > 0 },
      { label: 'Address line', ok: formData.addressLine.trim().length > 0 },
    ],
    5: [],
    6: [],
  };

  const stillNeeded = (requiredByStep[step] ?? [])
    .filter((field) => !field.ok)
    .map((field) => field.label);

  /**
   * What is wrong with a step whose fields are all filled in.
   *
   * The times and the price are the only ones: they are typed, so they can be
   * present and unreadable. At the last step this is `missingRequired`, which reads every
   * step at once — a member can walk back, empty the title and walk forward.
   */
  const valueProblem =
    stillNeeded.length > 0
      ? null
      : step === 3
        ? timesProblem(formData)
        : step === 5
          ? entryCostProblem(formData.cost)
          : step === 6
            ? missingRequired()
            : null;

  /** To its own page, where it is published. A draft that nothing leads to is lost. */
  const openIt = (eventId: string) =>
    openCreatedButton(eventId ? `/community-life/event/${eventId}` : null, '/community-life/events');

  /** Says why a press did not save. What was filled in stays, but for the photo of a draft that is gone. */
  const sayWhyNot = (err: unknown, otherwise: NotSaved) => {
    showAlert(
      isEventCommunityForbidden(err)
        ? { type: 'error', title: otherwise.title, message: eventCommunityRefusal(postCommunity?.name ?? null) }
        : draft.whyNotSaved(err, Boolean(formData.coverImage), otherwise)
    );
    if (!isDraftGone(err)) return;
    updateField('coverImage', '');
    setPhotoField((count) => count + 1);
  };

  /**
   * Makes the series, and goes to its page at once. There is no going on with it from here: the
   * server would take the same series twice, and would change neither its kind, its first date nor
   * its price.
   */
  const saveSeries = async (setIsBusy: (isBusy: boolean) => void) => {
    const series = buildSeriesPayload(false);
    if (!series) return;

    setIsBusy(true);
    try {
      const created = await createEventSeries(series);
      // It takes the place of the event that was saved before the form was told that it repeats.
      const isReplaced = draft.id === null || (await removeEventDraft(draft.id));

      openCreatedButton(created.id ? `/community-life/series/${created.id}` : null, '/community-life/events').onPress();
      showAlert(seriesCreated(created, isReplaced ? null : draft.id));
    } catch (err) {
      showAlert(seriesNotCreated(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveDraft = async () => {
    const missing = missingRequired();
    if (missing) {
      showAlert({ type: 'error', title: 'Not saved', message: missing });
      return;
    }

    if (formData.isRecurring) {
      if (step === STEPS.length) return saveSeries(setIsDraftSaving);
      showAlert(saveAsSeries(() => void saveSeries(setIsDraftSaving)));
      return;
    }

    const payload = buildPayload();
    if (!payload) return;

    setIsDraftSaving(true);
    try {
      const eventId = await draft.save(payload);
      showAlert({
        type: 'success',
        title: 'Draft saved',
        message:
          'Nobody else can see it yet. You can keep filling it in here, or change it later from its page.',
        buttons: [{ text: 'Keep filling in' }, openIt(eventId)],
      });
    } catch (err) {
      sayWhyNot(err, { title: 'Not saved', message: 'The draft could not be saved. Your details are still here.' });
    } finally {
      setIsDraftSaving(false);
    }
  };

  /**
   * Creates the event.
   *
   * **It does not publish it, and no longer says it does.** The route's own
   * summary: *"Lands as a private draft whatever this says. Publishing is a
   * separate act with its own permission, its own readiness checks and its own
   * spam pass."* The old handler sent `status: 'Published'` — a member the DTO
   * has no field for — and then navigated to a success screen, so a member was
   * told their event was live when the request had 400'd before any handler ran.
   *
   * The publish route is not called here because this wave did not verify its
   * contract. Saying "created as a draft" is the honest outcome, and naming the
   * next step is better than a success screen that overstates what happened.
   */
  const handlePublish = async () => {
    const missing = missingRequired();
    if (missing) {
      showAlert({ type: 'error', title: 'Not created', message: missing });
      return;
    }

    // **A repeating event is a different thing on the platform.** The
    // toggle used to collect a pattern that went nowhere; it now creates
    // the series the pattern describes.
    if (formData.isRecurring) return saveSeries(setIsSubmitting);

    const payload = buildPayload();
    if (!payload) return;

    setIsSubmitting(true);
    try {
      const eventId = await draft.save(payload);
      showAlert({
        type: 'success',
        title: 'Event created',
        message: postCommunity
          ? `Saved as a draft in ${postCommunity.name} — it is not visible to anyone yet. When you publish it from its page, it will appear in that community’s events.`
          : 'Saved as a draft — it is not visible to anyone yet. You can publish it from its page.',
        buttons: [openIt(eventId)],
      });
    } catch (err) {
      sayWhyNot(err, {
        title: 'Not created',
        message: 'The event could not be created. Your details are still here.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FeatureGate featureName="Events">
      <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-card">
      <WizardHeader
        name="Create event"
        steps={STEPS}
        // `step` counts from 1 on this screen.
        step={step - 1}
        onBack={handleBack}
        textAction={{
          label: 'Save draft',
          onPress: handleSaveDraft,
          isLoading: isDraftSaving,
          disabled: isDraftSaving || isSubmitting,
        }}
      />

      {isSubmitting ? (
        <View className="flex-1 justify-center items-center">
          <ActivityIndicator size="large" color={palettes.primary[500]} />
          <Text className="text-xs text-content-muted font-semibold mt-3">Publishing community event...</Text>
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding" className="flex-1">
          <ScrollView className="flex-1 py-6" contentContainerStyle={{ paddingHorizontal: gutter }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* STEP 1: CATEGORY */}
          {step === 1 && (
            <View>
              <Text className="text-lg font-bold text-content-primary tracking-tight mb-1">Select event type</Text>
              <Text className="text-xs text-content-muted font-semibold mb-5">Categorize your event so members can find it under specific filters.</Text>
              
              {/* The shared dropdown with search (14 Oct 2026). Server keys. */}
              <SearchableSelect
                label="Event type"
                placeholder="Select an event type..."
                searchPlaceholder="Search event types"
                options={eventCategories.map((cat) => ({ key: cat.key, label: cat.name }))}
                value={formData.category || null}
                onChange={(key) => updateField('category', key)}
                isLoading={catalogueLoading}
                unavailableMessage={
                  catalogueUnavailable ? 'Diaspora could not load the event types. Check your connection and try again.' : null
                }
                testID="event-category"
              />

              {/* The first save settles it, so it is asked before there is anything to save. */}
              {posting.canAsk ? <View className="mt-5"><EventCommunityCard posting={posting} /></View> : null}
            </View>
          )}

          {/* STEP 2: DETAILS */}
          {step === 2 && (
            <View className="gap-5">
              <View>
                <Text className="text-lg font-bold text-content-primary tracking-tight mb-1">About your event</Text>
                <Text className="text-xs text-content-muted font-semibold">Introduce your event with a title, description and cover image.</Text>
              </View>

              <View>
                <Text className={LABEL}>Event title</Text>
                <Input
                  placeholder="e.g. Independence Celebration Barbecue"
                  value={formData.title}
                  onChangeText={(val) => updateField('title', val)}
                  accessibilityLabel="Event title"
                />
              </View>

              {/* Required by the server, and genuinely distinct from the
                  description below: the DTO declares `Summary` required and
                  `Description` optional, so a list card can show the short form
                  without loading the long one.

                  Not derived by truncating the description — a sentence cut at
                  140 characters reads as a mistake, and the member is the only
                  one who knows what the short version should say. */}
              <View>
                <Text className={LABEL}>
                  One-line summary
                </Text>
                <Input
                  placeholder="e.g. Monthly networking for Nigerian professionals in South London"
                  value={formData.summary}
                  onChangeText={(val) => updateField('summary', val)}
                  accessibilityLabel="One-line summary"
                  maxLength={200}
                />
                <Text className="text-[11px] text-content-muted font-medium mt-1.5">
                  This is what people see in a list, before they open the event.
                </Text>
              </View>

              <View>
                <Text className={LABEL}>Description</Text>
                <Input
                  placeholder="Describe what will happen, agenda timeline, ticket details, or dietary info..."
                  value={formData.description}
                  onChangeText={(val) => updateField('description', val)}
                  accessibilityLabel="Description"
                  multiline
                  rows={5}
                />
              </View>

              <ImagePickerInput
                key={photoField}
                label="Cover image"
                value={formData.coverImage}
                onChangeImage={(uri) => updateField('coverImage', uri)}
              />
            </View>
          )}

          {/* STEP 3: DATE & TIME */}
          {step === 3 && (
            <View className="gap-5">
              <View>
                <Text className="text-lg font-bold text-content-primary tracking-tight mb-1">Timing details</Text>
                <Text className="text-xs text-content-muted font-semibold">Specify the date, timings and recurring settings.</Text>
              </View>

              <EventWhenFields when={formData} onChange={updateFields} labelClassName={LABEL} />

              {/* Recurring Event toggle with future-ready indicator */}
              <Card variant="inset" className="mt-2">
                <View className="flex-row justify-between items-center">
                  <View className="flex-1 mr-3">
                    <Text className="text-xs font-bold text-content-secondary">Repeats</Text>
                    <Text className="text-[11px] text-content-muted font-bold mt-0.5">
                      Creates a series. Every occurrence is generated for you.
                    </Text>
                  </View>
                  <Toggle
                    value={Boolean(formData.isRecurring)}
                    onValueChange={(next) => updateField('isRecurring', next)}
                    accessibilityLabel="Repeats"
                  />
                </View>

                {formData.isRecurring && (
                  <FilterChips
                    options={['Weekly', 'Monthly', 'Annual'].map((p) => ({ value: p, label: p }))}
                    value={formData.recurrencePattern ?? null}
                    onChange={(p) => updateField('recurrencePattern', p)}
                    size="sm"
                    scroll={false}
                    accessibilityLabel="How often it repeats"
                    className="border-t border-subtle mt-3 pt-3"
                  />
                )}
                {formData.isRecurring && (draft.id || formData.coverImage || postCommunity) ? (
                  <Text className="text-[11px] text-content-muted font-bold mt-3">
                    {[
                      draft.id && 'The series takes the place of the one-time event you saved.',
                      formData.coverImage &&
                        'A repeating event cannot have a cover image yet, so the one you chose will not be on it.',
                      postCommunity &&
                        `A repeating event cannot be posted in a community yet, so it will not be in ${postCommunity.name}.`,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  </Text>
                ) : null}
              </Card>
            </View>
          )}

          {/* STEP 4: LOCATION */}
          {step === 4 && (
            <View className="gap-5">
              <View>
                <Text className="text-lg font-bold text-content-primary tracking-tight mb-1">Event location</Text>
                <Text className="text-xs text-content-muted font-semibold">Where will the attendees gather?</Text>
              </View>

              {/* The country is the member's verified residence, never asked (14 Oct 2026). */}
              <EventTownFields place={formData} onChange={updateFields} labelClassName={LABEL} />

              <EventTimezoneCard
                timezone={formData.timezone}
                onChange={(timezone) => updateField('timezone', timezone)}
                countryCode={formData.countryCode}
                cityName={formData.cityName}
              />

              <EventAddressFields place={formData} onChange={updateFields} labelClassName={LABEL} />

              {/*
                **There was a second neighbourhood box here, and it went
                nowhere.** It collected free text that no payload carried, and
                it sat directly beneath "Area / Neighborhood" — which is
                sent, as `regionName`. So the field the organiser was most
                likely to fill in was the dead one.

                It cannot be connected as written either: the platform takes a
                `NeighborhoodAreaId`, a reference into the area catalogue, not
                a name somebody typed. Naming a boundary is a real feature and
                this was never the start of it.
              */}
            </View>
          )}

          {/* STEP 5: CONTACT & PRICING */}
          {step === 5 && (
            <View className="gap-5">
              <View>
                <Text className="text-lg font-bold text-content-primary tracking-tight mb-1">Pricing & contacts</Text>
                <Text className="text-xs text-content-muted font-semibold font-medium">Define entry costs and organizer coordinates.</Text>
              </View>

              <EntryCostField
                cost={formData.cost}
                onChange={(cost) => updateField('cost', cost)}
                labelClassName={LABEL}
              />

              <View>
                <PhoneInputWithCode
                  label="Phone"
                  value={formData.phone || ''}
                  onChangePhone={(val: string) => updateField('phone', val)}
                />
              </View>

              <View>
                <Text className={LABEL}>Email address</Text>
                <Input
                  placeholder="contact@organizer.org"
                  value={formData.email}
                  onChangeText={(val) => updateField('email', val)}
                  accessibilityLabel="Email address"
                />
              </View>
            </View>
          )}

          {/* STEP 6: PREVIEW & PUBLISH */}
          {step === 6 && (
            <View className="gap-5">
              <View>
                <Text className="text-lg font-bold text-content-primary tracking-tight mb-1">Preview & publish</Text>
                <Text className="text-xs text-content-muted font-semibold font-medium">Verify your event layout before sharing it with the diaspora.</Text>
              </View>

              <EventCommunityCard posting={posting} />

              {/* Card Preview Layout */}
              <Card className="overflow-hidden">
                <View className="h-32 bg-subtle rounded-2xl overflow-hidden justify-center items-center">
                  <Icon name="sparkles" size="md" tone="faint" />
                  <Text className="text-[11px] text-content-muted font-bold mt-1 uppercase">Image Preview Available</Text>
                </View>
                <View className="mt-3.5">
                  <Text className="text-[11px] font-bold text-content-muted uppercase">{eventCategoryName(formData.category)}</Text>
                  <Text className="text-base font-bold text-content-primary mt-1 leading-snug">{formData.title || 'Untitled event'}</Text>
                  {/* The review is what the member checks before publishing, so it shows what
                      will be saved: both days of a multi-day event, and a place even when the
                      optional area is blank (it was a bare 📍 for an event with a city only). */}
                  <View className="flex-row flex-wrap items-center gap-1 mt-1">
                    <Icon name="calendar-outline" size="xs" tone="muted" />
                    <Text className="text-xs text-content-muted font-bold">{dateRangeWords(formData.date, formData.endDate, { weekday: true }) || formData.date} ·</Text>
                    <Icon name="time-outline" size="xs" tone="muted" />
                    <Text className="text-xs text-content-muted font-bold">{timeWords(formData.time) || formData.time} – {timeWords(formData.endTime) || formData.endTime} ·</Text>
                    <Icon name="location-outline" size="xs" tone="muted" />
                    <Text className="text-xs text-content-muted font-bold">
                      {[formData.areaName, formData.cityName, formData.countryCode].map((part) => part.trim()).filter(Boolean).join(', ') || 'No place yet'}
                    </Text>
                  </View>
                  {/*
                    The preview is the last thing an organiser reads before
                    pressing Publish, and for a repeating event it showed one
                    date and said nothing about the rest — the single fact that
                    makes this a series rather than an event.

                    The sentence stays deliberately plain: the platform writes
                    the real one and only answers with it after the series
                    exists, so anything more specific here would be the client
                    composing recurrence semantics of its own.
                  */}
                  {formData.isRecurring ? (
                    <View className="flex-row items-center gap-1 mt-1">
                      <Icon name="repeat-outline" size="xs" tone="muted" />
                      <Text className="text-xs text-content-muted font-bold">Repeats {(formData.recurrencePattern ?? 'Weekly').toLowerCase()} from this date</Text>
                    </View>
                  ) : null}
                  <Text className="text-[11px] font-bold text-content-primary uppercase mt-2">{entryCostWords(entryCostToSend(formData.cost))}</Text>
                </View>
              </Card>
            </View>
          )}
         </ScrollView>
          <WizardFooter
            onBack={step > 1 ? handleBack : undefined}
            onNext={step === 6 ? () => void handlePublish() : handleNext}
            nextLabel={step === 6 ? 'Publish' : 'Continue'}
            stillNeeded={stillNeeded}
            problem={valueProblem}
            isLoading={isSubmitting}
            disabled={isDraftSaving}
          />
        </KeyboardAvoidingView>
      )}
      </SafeAreaView>
    </FeatureGate>
  );
}
