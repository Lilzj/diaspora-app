// ─────────────────────────────────────────────────────────────────────────────
// The draft behind an open form
//
// `POST /organizations` and `POST /events` make something new every time, and refuse a second one
// of the same name. Both forms stay open after "Save draft", so whoever went on filling one in was
// refused at the end. Since 25 Dec 2026 a form keeps hold of the draft it has saved, and every
// later press changes that one.
//
// An organisation's page cannot take over instead: its edit screen changes neither its place nor
// what it asks of members. An event's can move the event since 26 Dec 2026.
// ─────────────────────────────────────────────────────────────────────────────

import {
  attachEventMedia,
  attachOrganizationMedia,
  createEvent,
  createOrganization,
  deleteEvent,
  detachEventMedia,
  detachOrganizationMedia,
  fetchMyDraftEvents,
  fetchOrganizationWire,
  relocateEvent,
  rescheduleEvent,
  toWriteError,
  updateEvent,
  updateOrganization,
  type CreateEventRequest,
  type CreateOrganizationRequest,
  type MediaAttachmentRequest,
} from '@/lib/api/community-life-api';
import { fetchMyOrganizations } from '@/lib/api/community-programme-api';

/** One request that changes a draft: the fields it carries, and how it is sent. */
interface Part<Form> {
  fields: readonly (keyof Form)[];
  send: (id: string, form: Form, saved: Form) => Promise<unknown>;
}

export interface DraftKind<Form> {
  /** Makes the draft, and answers which one it is. */
  create: (form: Form) => Promise<string>;
  /** The draft that was made of this form, if there is one: for when nothing answered `create`. */
  find: (form: Form) => Promise<string | null>;
  parts: readonly Part<Form>[];
}

const isSame =
  <Form>(form: Form, saved: Form) =>
  (field: keyof Form) =>
    JSON.stringify(form[field]) === JSON.stringify(saved[field]);

const pick = <Form, Field extends keyof Form>(form: Form, fields: readonly Field[]) =>
  Object.fromEntries(fields.map((field) => [field, form[field]])) as Pick<Form, Field>;

/**
 * Those of these fields that were changed. The server leaves alone what it is not sent, so a text
 * that was emptied goes as ''.
 */
function changesIn<Form, Field extends keyof Form>(fields: readonly Field[], form: Form, saved: Form) {
  return Object.fromEntries(
    fields
      .filter((field) => !isSame(form, saved)(field))
      .map((field) => [field, form[field] ?? (typeof saved[field] === 'string' ? '' : undefined)])
  ) as Partial<Pick<Form, Field>>;
}

/** The logo and the cover. A new one takes the place of the old, so only one that is gone is detached. */
async function changePhotos(
  photos: MediaAttachmentRequest[] = [],
  saved: MediaAttachmentRequest[] = [],
  attach: (mediaId: string, role: string) => Promise<unknown>,
  detach: (mediaId: string) => Promise<unknown>
) {
  for (const { mediaId, role } of saved) {
    if (!photos.some((photo) => photo.role === role)) await detach(mediaId);
  }
  for (const { mediaId, role = 'Cover' } of photos) {
    if (!saved.some((photo) => photo.mediaId === mediaId)) await attach(mediaId, role);
  }
}

/**
 * The draft of one open form: `save` makes it the first time, and changes it from then on.
 *
 * Every request that changes one is safe to repeat, so a press that failed can be pressed again.
 */
export function openDraft<Form extends object>({ create, find, parts }: DraftKind<Form>) {
  let draft: { id: string; saved: Form } | null = null;
  /** What was sent to be made when no answer came, and what was thrown then. It may have been made. */
  let unanswered: { sent: Form; cause: unknown } | null = null;

  return {
    /** Which draft it is, and what it holds. Null until something is saved. */
    current: () => draft,

    async save(form: Form): Promise<string> {
      if (unanswered) {
        const { sent, cause } = unanswered;
        const id = await find(sent).catch(() => {
          // Still nobody can say.
          throw cause;
        });
        if (id) draft = { id, saved: sent };
        unanswered = null;
      }

      if (!draft) {
        try {
          const id = await create(form);
          if (id) draft = { id, saved: form };
          return id;
        } catch (cause) {
          if (toWriteError(cause).isIndeterminate) unanswered = { sent: form, cause };
          throw cause;
        }
      }

      try {
        for (const { fields, send } of parts) {
          if (fields.every(isSame(form, draft.saved))) continue;
          await send(draft.id, form, draft.saved);
          // One part at a time, so that after a press which failed half-way the next sends the rest.
          draft = { ...draft, saved: { ...draft.saved, ...pick(form, fields) } };
        }
        return draft.id;
      } catch (cause) {
        if (isDraftGone(cause)) draft = null;
        throw cause;
      }
    },
  };
}

/** A name or a title as the server keeps it, with one space between its words. */
const asKept = (text = '') => text.trim().replace(/\s+/g, ' ');

const ORGANISATION = [
  'name',
  'summary',
  'description',
  'mission',
  'organizationTypeKey',
  'countryCode',
  'regionName',
  'cityName',
  'latitude',
  'longitude',
  'contact',
  'socialLinks',
  'services',
  'membershipPolicy',
  'membershipRequirements',
] as const;

/** What the form that registers an organisation sends. A field it is given has to be listed above. */
export type OrganizationDraft = Pick<CreateOrganizationRequest, (typeof ORGANISATION)[number] | 'media'>;

export const ORGANIZATION_DRAFT: DraftKind<OrganizationDraft> = {
  create: async (form) => (await createOrganization(form)).organizationId,

  async find({ name, summary }) {
    const theirs = (await fetchMyOrganizations()).filter(
      (one) => one.role === 'Owner' && one.name === asKept(name)
    );
    for (const { organizationId } of theirs) {
      const one = await fetchOrganizationWire(organizationId);
      if (one.status === 'Draft' && one.summary === summary) return organizationId;
    }
    return null;
  },

  parts: [
    {
      fields: ORGANISATION,
      send(id, form, saved) {
        const changes = changesIn(ORGANISATION, form, saved);
        // Half a pair of coordinates is refused.
        const isMoved = 'latitude' in changes || 'longitude' in changes;
        return updateOrganization(id, isMoved ? { ...changes, ...pick(form, ['latitude', 'longitude']) } : changes);
      },
    },
    {
      fields: ['media'],
      send: (id, form, saved) =>
        changePhotos(
          form.media,
          saved.media,
          (mediaId, role) => attachOrganizationMedia(id, mediaId, role),
          (mediaId) => detachOrganizationMedia(id, mediaId)
        ),
    },
  ],
};

const SCHEDULE = ['startsAt', 'endsAt', 'timeZoneId'] as const;
const CONTENT = [
  'title',
  'summary',
  'description',
  'categoryKey',
  'hostName',
  'isFree',
  'entryPrice',
  'entryCurrency',
  'contact',
] as const;
const PLACE = ['countryCode', 'regionName', 'cityName', 'venue'] as const;

/**
 * What the form that creates an event sends. A field it is given has to be listed above, or it is
 * settled by the first save, as the community is: no route changes that.
 */
export type EventDraft = Pick<
  CreateEventRequest,
  (typeof SCHEDULE | typeof CONTENT | typeof PLACE)[number] | 'media' | 'communityId'
>;

export const EVENT_DRAFT: DraftKind<EventDraft> = {
  create: async (form) => (await createEvent(form)).id,

  async find({ title, summary, startsAt }) {
    const made = (await fetchMyDraftEvents()).find(
      (one) =>
        one.title === asKept(title) &&
        one.summary === summary &&
        Date.parse(one.startsAt ?? '') === Date.parse(startsAt)
    );
    return made?.eventId ?? null;
  },

  parts: [
    { fields: SCHEDULE, send: (id, form) => rescheduleEvent(id, pick(form, SCHEDULE)) },
    { fields: CONTENT, send: (id, form, saved) => updateEvent(id, changesIn(CONTENT, form, saved)) },
    { fields: PLACE, send: (id, form) => relocateEvent(id, pick(form, PLACE)) },
    {
      fields: ['media'],
      send: (id, form, saved) =>
        changePhotos(
          form.media,
          saved.media,
          (mediaId, role) => attachEventMedia(id, mediaId, role),
          (mediaId) => detachEventMedia(id, mediaId)
        ),
    },
  ],
};

/** By its code: the server answers 404 to a kind of event or organisation it no longer has, too. */
const GONE = ['community-life.organization.not-found', 'community-life.event.not-found'];

/** Whether the draft was removed since, on its page or on another phone. */
export const isDraftGone = (cause: unknown): boolean => GONE.includes(toWriteError(cause).code ?? '');

/** Removes the one-time event that a series takes the place of. False when it may still be there. */
export async function removeEventDraft(eventId: string): Promise<boolean> {
  try {
    await deleteEvent(eventId);
    return true;
  } catch (cause) {
    return isDraftGone(cause);
  }
}
