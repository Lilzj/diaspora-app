// ─────────────────────────────────────────────────────────────────────────────
// Owner edits for events and organisations (14 Oct 2026)
//
// What the edit screens send, pinned at the wire:
//
//   * a PATCH carries **only the fields that changed** — the routes are partial,
//     and a field sent back unchanged is still a write;
//   * a changed contact channel sends **every** channel, because the server
//     replaces the contact whole (`ApplyContent`), and a partial one would erase
//     the email the member did not touch;
//   * an event is changed against the revision that was read. One PATCH checks it
//     at each step and raises it between them, so the words, the category and the
//     number of places go in requests of their own;
//   * clearing the places goes to the capacity route as null — the PATCH cannot
//     say "no limit";
//   * photos detach and attach on their own paths, once per reference.
// ─────────────────────────────────────────────────────────────────────────────

import MockAdapter from 'axios-mock-adapter';

import { apiClient } from '../transport/apiClient';
import {
  editErrorMessage,
  organizationEditFormFrom,
  organizationEditProblem,
  planPhotoChanges,
  refusalReason,
  saveOrganizationEdits,
  updateEvent,
} from '../api/community-life-api';
import {
  changesTo,
  eventEditFormFrom,
  eventEditMissing,
  eventEditProblem,
  sendChanges,
  type EventEditForm,
} from '../api/event-edit';
import type { EventWire } from '../api/event-wire';
import type { OrganizationWire } from '@/types/community-life';

const EVENT_ID = '0b6d2f4e-4f1c-4d1a-9a55-2b7c1e0f9a01';
const ORG_ID = '7c1e0f9a-2b7c-4d1a-9a55-0b6d2f4e4f1c';
const COVER = '11111111-1111-4111-8111-111111111111';
const GALLERY = '22222222-2222-4222-8222-222222222222';
const NEW_PHOTO = '33333333-3333-4333-8333-333333333333';

const envelope = <T,>(data: T) => ({ data, meta: {} });

const eventWire = (over: Partial<EventWire> = {}): EventWire => ({
  eventId: EVENT_ID,
  title: 'Diwali night',
  summary: 'Lamps, food and music',
  description: 'All welcome.',
  categoryKey: 'cultural',
  capacity: { maximum: 80, goingCount: 3, interestedCount: 0, waitlistCount: 0, isFull: false },
  isFree: true,
  contact: {
    phone: '+230 5555 0000',
    whatsApp: null,
    email: 'host@example.org',
    website: null,
    contactName: 'Priya',
  },
  media: [
    { mediaId: COVER, role: 'Cover', order: 0 },
    { mediaId: GALLERY, role: 'Gallery', order: 0 },
  ],
  status: 'Published',
  revision: 4,
  ...over,
});

const orgWire = (over: Partial<OrganizationWire> = {}): OrganizationWire => ({
  organizationId: ORG_ID,
  name: 'Mauritian Association of Leeds',
  summary: 'Bringing Mauritians in Leeds together',
  description: 'Founded 1998.',
  mission: 'Community first',
  organizationTypeKey: 'association',
  contact: { phone: null, whatsApp: null, email: 'hello@example.org', website: null, contactName: 'Desk' },
  socialLinks: { facebook: 'https://facebook.com/mal', instagram: null },
  media: [{ mediaId: COVER, role: 'Cover', order: 0 }],
  revision: 2,
  ...over,
});

const noPhotos = { removed: [], added: [] };

describe('community life owner edits', () => {
  let mock: MockAdapter;

  beforeEach(() => {
    mock = new MockAdapter(apiClient);
    mock.onPatch(/.*/).reply(200, envelope(eventWire()));
    mock.onPut(/.*/).reply(200, envelope(eventWire()));
    mock.onPost(/.*/).reply(200, envelope(eventWire()));
    mock.onDelete(/.*/).reply(200, envelope(eventWire()));
  });

  afterEach(() => {
    mock.restore();
  });

  describe('event', () => {
    /** Saves the form with only this changed, and answers what came of it. */
    function save(over: Partial<EventEditForm>, photos: { removed?: string[]; added?: string[] } = {}) {
      const wire = eventWire();
      const { removed = [], added = [] } = photos;
      const changes = changesTo(wire, EVENT_ID, { ...eventEditFormFrom(wire), ...over }, {
        removed,
        added: added.map((mediaId) => ({ mediaId, localUri: `file://${mediaId}` })),
      });
      return sendChanges(changes, wire);
    }

    it('PATCHes only the title when only the title changed', async () => {
      await save({ title: 'Diwali night 2026' });

      expect(mock.history.patch).toHaveLength(1);
      expect(mock.history.patch[0].url).toBe(`/community-life/events/${EVENT_ID}`);
      expect(JSON.parse(mock.history.patch[0].data)).toEqual({ title: 'Diwali night 2026', baseRevision: 4 });
      expect(mock.history.put).toHaveLength(0);
      expect(mock.history.post).toHaveLength(0);
      expect(mock.history.delete).toHaveLength(0);
    });

    it('sends the words, the category and the places by themselves, in the wire spelling', async () => {
      await save({ categoryKey: 'music', capacity: '120', cost: { isFree: false, price: '500', currency: 'MUR' } });

      expect(mock.history.patch.map(({ data }) => JSON.parse(data))).toEqual([
        { isFree: false, entryPrice: 500, entryCurrency: 'MUR', baseRevision: 4 },
        { categoryKey: 'music', baseRevision: 4 },
      ]);
      expect(mock.history.put.map(({ data }) => JSON.parse(data))).toEqual([{ capacity: 120, baseRevision: 4 }]);
    });

    it('sends the whole contact, the hidden contact name included, when one channel changes', async () => {
      await save({ contact: { ...eventEditFormFrom(eventWire()).contact, phone: '+230 5555 1111' } });

      expect(JSON.parse(mock.history.patch[0].data)).toEqual({
        baseRevision: 4,
        contact: {
          phone: '+230 5555 1111',
          whatsApp: null,
          email: 'host@example.org',
          website: null,
          contactName: 'Priya',
        },
      });
    });

    it('clears the place limit through the capacity route as null, not the PATCH', async () => {
      await save({ capacity: '' });

      expect(mock.history.patch).toHaveLength(0);
      expect(mock.history.put).toHaveLength(1);
      expect(mock.history.put[0].url).toBe(`/community-life/events/${EVENT_ID}/capacity`);
      expect(JSON.parse(mock.history.put[0].data).capacity).toBeNull();
    });

    it('sends nothing for an untouched form', async () => {
      expect(await save({})).toMatchObject({ saved: [], left: [] });
      expect(mock.history.patch).toHaveLength(0);
      expect(mock.history.put).toHaveLength(0);
    });

    it('detaches removed photos and attaches new ones on the media paths', async () => {
      await save({}, { removed: [GALLERY], added: [NEW_PHOTO] });

      expect(mock.history.patch).toHaveLength(0);
      expect(mock.history.delete.map((r) => r.url)).toEqual([
        `/community-life/events/${EVENT_ID}/media/${GALLERY}`,
      ]);
      expect(mock.history.post).toHaveLength(1);
      expect(mock.history.post[0].url).toBe(`/community-life/events/${EVENT_ID}/media`);
      expect(JSON.parse(mock.history.post[0].data)).toEqual({ mediaId: NEW_PHOTO, role: 'Gallery' });
    });

    it('stops at a PATCH that is refused, and says why and what is left', async () => {
      mock.onPatch(/.*/).reply(400, { title: 'Invalid', detail: 'The title is too long.' });

      const { cause, ...sent } = await save({ title: 'Changed' }, { added: [NEW_PHOTO] });

      expect(sent).toMatchObject({ saved: [], left: ['title', 'photos'], isUnanswered: false });
      expect(editErrorMessage(cause)).toBe('The title is too long.');
      // Photos wait for the fields: nothing attached after a refused PATCH.
      expect(mock.history.post).toHaveLength(0);
    });

    it.each([
      [
        'the module’s own reason, and no general hint after it',
        {
          code: 'community-life.revision.conflict',
          detail: 'Somebody else changed this while you were editing. Reload and try again.',
        },
        'Somebody else changed this while you were editing. Reload and try again.',
        'Somebody else changed this while you were editing. Reload and try again.',
      ],
      [
        'the app’s own words for a refusal the platform wrote',
        { code: 'Platform.Resource.ConcurrencyConflict', detail: 'The record was modified by another request.' },
        'This has already been handled. Refresh to see where it stands.',
        null,
      ],
    ])('gives %s', async (_case, problem, sentence, reason) => {
      mock.onPatch(/.*/).reply(409, problem);

      const failure = await updateEvent(EVENT_ID, { title: 'Changed' }).catch((cause: unknown) => cause);

      expect(editErrorMessage(failure)).toBe(sentence);
      expect(refusalReason(failure)).toBe(reason);
      // The words are all that changed: what callers decide on is still there.
      expect(failure).toMatchObject({ kind: 'conflict', httpStatus: 409, code: problem.code, isTerminal: true });
    });

    it('names the missing required fields and refuses a bad capacity before saving', () => {
      const form = eventEditFormFrom(eventWire());
      expect(eventEditMissing({ ...form, title: ' ', summary: '' }, [])).toEqual(['Title', 'Summary']);
      expect(eventEditProblem({ ...form, capacity: '0' }, ['capacity'])).toMatch(/whole number/);
      expect(eventEditProblem({ ...form, capacity: '' }, ['capacity'])).toBeNull();
    });
  });

  describe('organisation', () => {
    it('PATCHes only the changed name and mission', async () => {
      const wire = orgWire();
      const form = { ...organizationEditFormFrom(wire), name: 'MAL', mission: 'People first' };

      await saveOrganizationEdits(ORG_ID, wire, form, noPhotos);

      expect(mock.history.patch).toHaveLength(1);
      expect(mock.history.patch[0].url).toBe(`/community-life/organizations/${ORG_ID}`);
      expect(JSON.parse(mock.history.patch[0].data)).toEqual({ name: 'MAL', mission: 'People first' });
    });

    it('sends every social link when one changes, so the others are not erased', async () => {
      const wire = orgWire();
      const form = { ...organizationEditFormFrom(wire), instagram: 'https://instagram.com/mal' };

      await saveOrganizationEdits(ORG_ID, wire, form, noPhotos);

      expect(JSON.parse(mock.history.patch[0].data)).toEqual({
        socialLinks: {
          facebook: 'https://facebook.com/mal',
          instagram: 'https://instagram.com/mal',
          twitter: null,
          youTube: null,
          linkedIn: null,
          tikTok: null,
        },
      });
    });

    it('sends the type as organizationTypeKey', async () => {
      const wire = orgWire();
      const form = { ...organizationEditFormFrom(wire), organizationTypeKey: 'charity' };
      await saveOrganizationEdits(ORG_ID, wire, form, noPhotos);
      expect(JSON.parse(mock.history.patch[0].data)).toEqual({ organizationTypeKey: 'charity' });
    });

    it('replaces a removed cover with the first new photo, on the organisation media paths', async () => {
      const wire = orgWire();
      await saveOrganizationEdits(ORG_ID, wire, organizationEditFormFrom(wire), {
        removed: [COVER],
        added: [NEW_PHOTO, GALLERY],
      });

      expect(mock.history.delete.map((r) => r.url)).toEqual([
        `/community-life/organizations/${ORG_ID}/media/${COVER}`,
      ]);
      expect(mock.history.post.map((r) => r.url)).toEqual([
        `/community-life/organizations/${ORG_ID}/media`,
        `/community-life/organizations/${ORG_ID}/media`,
      ]);
      expect(mock.history.post.map((r) => JSON.parse(r.data))).toEqual([
        { mediaId: NEW_PHOTO, role: 'Cover' },
        { mediaId: GALLERY, role: 'Gallery' },
      ]);
    });

    it('refuses a social link that is not an http(s) address, naming it', () => {
      const form = { ...organizationEditFormFrom(orgWire()), tikTok: '@mal' };
      expect(organizationEditProblem(form)).toBe('The TikTok link must start with https://');
    });
  });

  it('detaches a photo once per reference it has', () => {
    const plan = planPhotoChanges(
      [
        { mediaId: COVER, role: 'Cover' },
        { mediaId: COVER, role: 'Gallery' },
      ],
      [COVER],
      []
    );
    expect(plan.detach).toEqual([COVER, COVER]);
  });
});
