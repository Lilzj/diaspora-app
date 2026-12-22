/**
 * The development automations answer the Center's tabs as the server does — 22 Dec 2026.
 *
 * The handler asked for the tab by a state's name, the data knew it by the tab's,
 * and neither noticed: every tab held every automation. Had they met, "Needs
 * attention" would have held the finished ones and left out the ones the platform
 * stopped, which the server leaves DISABLED.
 */
import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import {
  createAutomationSimulated,
  listAutomationsFor,
  resetAutomationState,
  setStatusSimulated,
} from '../automation-gap-data';
import { setupAutomationMocks } from '../handlers/automation';

const client = axios.create({ validateStatus: () => true });
const mock = new MockAdapter(client);

beforeAll(() => setupAutomationMocks(mock));
beforeEach(() => resetAutomationState());
afterAll(() => mock.restore());

const list = async (ownerKind: string, status?: string) =>
  (await client.get('/automations', { params: { ownerKind, status } })).data.data;

const namesIn = async (ownerKind: string, status?: string): Promise<string[]> =>
  (await list(ownerKind, status)).items.map((item: { name: string }) => item.name).sort();

/** The one the platform has switched off, in the creator's list. */
const stopped = () => listAutomationsFor('creator', null, null, null).find((item) => item.attentionReason !== null)!;

it('holds what the platform stopped under "Needs attention", until somebody turns it on', async () => {
  const { id, name, status } = stopped();
  expect(status).toBe('DISABLED');
  expect(await namesIn('creator', 'attention')).toEqual([name]);

  // Pausing it settles nothing: the reason still holds.
  setStatusSimulated(id, 'PAUSED');
  expect(await namesIn('creator', 'attention')).toEqual([name]);

  setStatusSimulated(id, 'ACTIVE');
  expect(await namesIn('creator', 'attention')).toEqual([]);
});

it('leaves out a finished one, which has a reason and nothing to put right', async () => {
  const { id, name } = stopped();
  setStatusSimulated(id, 'EXPIRED');

  expect(await namesIn('creator', 'attention')).toEqual([]);
  expect(await namesIn('creator')).toContain(name);
});

it('leaves out one its owner switched off, and holds one state in every other tab', async () => {
  for (const status of ['ACTIVE', 'PAUSED', 'DISABLED', 'DRAFT'] as const) {
    setStatusSimulated(createAutomationSimulated({ name: `Left ${status}` }).id, status);
  }
  const everything = listAutomationsFor('user', null, null, null);

  expect(await namesIn('user', 'attention')).toEqual([]);
  for (const [tab, status] of [['active', 'ACTIVE'], ['paused', 'PAUSED'], ['draft', 'DRAFT']] as const) {
    const names = await namesIn('user', tab);
    expect(names).toEqual(everything.filter((item) => item.status === status).map((item) => item.name).sort());
    expect(names).toContain(`Left ${status}`);
  }
  expect(await namesIn('user', 'all')).toHaveLength(everything.length);
});

it('counts none of them, and turns no finished one on', async () => {
  const { id } = stopped();
  setStatusSimulated(id, 'EXPIRED');

  expect((await list('creator')).totalCount).toBeNull();

  const refused = await client.patch(`/automations/${id}/status`, { status: 'ACTIVE' });
  expect(refused.status).toBe(409);
  expect(refused.data.code).toBe('automation.invalid_status_transition');
  expect(refused.data.detail).toBe('An automation that is expired cannot be moved to active.');
  expect((await client.patch(`/automations/${id}/status`, { status: 'DISABLED' })).status).toBe(200);
});
