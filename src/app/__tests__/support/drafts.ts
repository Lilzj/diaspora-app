/**
 * A server for the forms that register an organisation and create an event. It keeps what it is
 * sent, so a test can look at what there is in the end, and refuses what the real one refuses.
 *
 * Its rules are the backend's, from the handlers of Community Life that create and change the two:
 *
 * - a name or a title is kept with one space between its words;
 * - nobody has two organisations of one name, or two events of one title that start on one day;
 * - an event needs an address or a landmark;
 * - a change leaves alone what it does not name, and `''` empties a field;
 * - the contact and the links are replaced whole, and so are the date and the place;
 * - there is one logo and one cover, and a new one takes the place of the old.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type MockAdapter from 'axios-mock-adapter';
import { belonging, MY_ORGANISATIONS, refusal } from './community-life';

type Fields = Record<string, unknown>;
type Answer = [status: number, body?: unknown];
type Kind = 'organizations' | 'events';

/** An organisation or an event, as the server holds it. A blank field is not there at all. */
type Held = Fields & { id: string; status: string };

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isBlank = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (typeof value === 'object' && Object.keys(value).length === 0);

const withoutBlanks = (fields: Fields): Fields =>
  Object.fromEntries(
    Object.entries(fields)
      .map(([name, value]) => [name, isFields(value) ? withoutBlanks(value) : value] as const)
      .filter(([, value]) => !isBlank(value))
  );

/** What is sent, as it is kept. */
const asKept = (fields: Fields): Fields =>
  withoutBlanks(
    Object.fromEntries(
      Object.entries(fields).map(([field, value]) => [
        field,
        (field === 'name' || field === 'title') && typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
      ])
    )
  );

const hasPlace = ({ venue }: Fields) => isFields(venue) && Boolean(venue.addressLine1 || venue.landmark);

const NOT_FOUND: Record<Kind, Answer> = {
  organizations: [
    404,
    refusal('community-life.organization.not-found', 'That organization does not exist, or you cannot see it.'),
  ],
  events: [404, refusal('community-life.event.not-found', 'That event does not exist, or you cannot see it.')],
};

const NOWHERE: Answer = [
  400,
  refusal('community-life.venue.required', 'An event people attend in person needs somewhere to be.'),
];

/** The request is lost on the way there: nothing is done, and no answer comes. */
export const NEVER_ARRIVED = 'never arrived';

/** The answer is lost on the way back: the server did as it was asked, and nobody hears of it. */
export const ANSWER_LOST = 'answer lost';

/** What a request gets in place of its own answer. With a promise, its own once that is over. */
type Instead = Answer | typeof NEVER_ARRIVED | typeof ANSWER_LOST | Promise<unknown>;

const noAnswer = (config: AxiosRequestConfig) =>
  new AxiosError('Network Error', AxiosError.ERR_NETWORK, config as InternalAxiosRequestConfig);

export function serveDrafts(mock: MockAdapter) {
  const held: Record<Kind, Held[]> = { organizations: [], events: [] };
  const series: Fields[] = [];
  /** Every request that would change something, in order: "POST events/event-1/schedule". */
  const requests: string[] = [];
  const instead: { request: string; answer: Instead }[] = [];

  const told = (kind: Kind, one: Held): Fields => ({
    ...one,
    [kind === 'events' ? 'eventId' : 'organizationId']: one.id,
  });

  const read = (path: string, params: Fields = {}): Answer => {
    if (path === MY_ORGANISATIONS) {
      // A draft is on it as well, and says that it is one.
      const theirs = held.organizations.map(({ id, name, status }) => belonging(id, String(name), 'Owner', status));
      return [200, { data: theirs }];
    }
    if (path === 'events/mine') {
      const items = held.events.filter(({ status }) => status === params.status).map((one) => told('events', one));
      return [200, { data: { items, nextCursor: null, hasMore: false } }];
    }
    const one = held.organizations.find(({ id }) => path === `organizations/${id}`);
    return one ? [200, { data: told('organizations', one) }] : [404, {}];
  };

  const hold = (kind: Kind, { media, ...fields }: Fields): Answer => {
    const photos = Object.fromEntries(
      ((media ?? []) as { mediaId: string; role: string }[]).map(({ mediaId, role }) => [role, mediaId])
    );
    const id = `${kind === 'events' ? 'event' : 'org'}-${requests.length}`;
    const one = { ...asKept({ ...fields, photos }), id, status: 'Draft' };
    held[kind].push(one);
    return [201, { data: told(kind, one) }];
  };

  const create = (kind: Kind, sent: Fields): Answer => {
    const { name: itsName, title } = asKept(sent);
    if (kind === 'organizations') {
      return held.organizations.some(({ name }) => name === itsName)
        ? [409, refusal('community-life.organization.duplicate', 'You already run an organization with that name.')]
        : hold(kind, sent);
    }
    if (!hasPlace(sent)) return NOWHERE;
    const day = (event: Fields) => String(event.startsAt).slice(0, 10);
    return held.events.some((event) => event.title === title && day(event) === day(sent))
      ? [409, refusal('community-life.event.duplicate', 'You have already created that event.')]
      : hold(kind, sent);
  };

  const change = (kind: Kind, id: string, fields: Fields): Answer => {
    const at = held[kind].findIndex((one) => one.id === id);
    const { status } = held[kind][at];
    held[kind][at] = { ...asKept({ ...held[kind][at], ...fields }), id, status };
    return [200, { data: told(kind, held[kind][at]) }];
  };

  const answer = (method: string, path: string, sent: Fields): Answer => {
    if (path === 'events/series') {
      if (!hasPlace(sent)) return NOWHERE;
      series.push(withoutBlanks(sent));
      return [201, { data: { seriesId: `series-${series.length}`, recurrence: { description: 'Every week on Thursday' } } }];
    }

    const [kind, id, part, mediaId] = path.split('/') as [Kind, string?, string?, string?];
    if (!id) return create(kind, sent);

    const one = held[kind].find((other) => other.id === id);
    if (!one) return NOT_FOUND[kind];

    if (part === 'media') {
      const photos = Object.entries((one.photos ?? {}) as Record<string, string>);
      return change(kind, id, {
        photos:
          method === 'DELETE'
            ? Object.fromEntries(photos.filter(([, picture]) => picture !== mediaId))
            : Object.fromEntries([...photos, [String(sent.role), String(sent.mediaId)]]),
      });
    }
    if (part === 'schedule') {
      const { startsAt, endsAt, timeZoneId = one.timeZoneId } = sent;
      return change(kind, id, { startsAt, endsAt, timeZoneId });
    }
    if (part === 'location') {
      if (!hasPlace(sent)) return NOWHERE;
      const { countryCode, regionName, cityName, venue } = sent;
      return change(kind, id, { countryCode, regionName, cityName, venue });
    }
    if (method === 'DELETE') {
      held[kind].splice(held[kind].indexOf(one), 1);
      return [200, { data: null, meta: {} }];
    }
    return change(kind, id, sent);
  };

  mock.onAny(/^\/(community-life\/(organizations|events)|communities\/organizations\/me$)/).reply(async (config) => {
    const method = String(config.method).toUpperCase();
    const path = String(config.url).replace('/community-life/', '');
    if (method !== 'GET') requests.push(`${method} ${path}`);

    const at = instead.findIndex(({ request }) => request === `${method} ${path}`);
    const other = at < 0 ? undefined : instead.splice(at, 1)[0].answer;
    if (other === NEVER_ARRIVED) throw noAnswer(config);
    if (Array.isArray(other)) return other;
    if (other instanceof Promise) await other;

    const answered =
      method === 'GET'
        ? read(path, config.params as Fields)
        : answer(method, path, config.data ? (JSON.parse(config.data) as Fields) : {});
    if (other === ANSWER_LOST) throw noAnswer(config);
    return answered;
  });

  return {
    organisations: held.organizations,
    events: held.events,
    series,
    requests,
    /** Answers the next such request this way, once. */
    next(request: string, answer: Instead) {
      instead.push({ request, answer });
    },
  };
}

// ── Filling in a form of six steps ───────────────────────────────────────────

export const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
export const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
export const turnOn = (name: string) => fireEvent(screen.getByRole('switch', { name }), 'valueChange', true);

/** Goes on, or back, until something with this label is on the step. */
export function goTo(label: string, by: 'Continue' | 'Back' = 'Continue') {
  while (!screen.queryByLabelText(label)) press(by);
}

/** Goes on to the last step and presses its button. */
export function finish() {
  while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');
  press('Publish');
}

/** Waits for the app to say this, and closes it with a tap beside it, which is none of its answers. */
export async function readAndClose(title: string) {
  await screen.findByText(title);
  fireEvent.press(screen.getByTestId('overlay-backdrop', { includeHiddenElements: true }));
  await waitFor(() => expect(screen.queryByText(title)).not.toBeOnTheScreen());
}

export async function saveDraft() {
  press('Save draft');
  await readAndClose('Draft saved');
}
