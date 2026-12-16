// ─────────────────────────────────────────────────────────────────────────────
// An automation the member runs themselves can be run (16 Dec 2026)
//
// "I run it myself" is the trigger the catalogue calls the one a member can rely
// on: "You open the automation and run it when you want to." Its page offered
// Test and Pause and nothing else. The server's run route existed, and the
// client's run function was written twice (certified-client and the gap
// adapter), and nothing called either. A member could build the automation,
// turn it on, and never once make it do anything.
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';
import MockAdapter from 'axios-mock-adapter';

import { apiClient } from '../transport/apiClient';
import { runAutomationManually } from '../automation/certified-client';
import { triggerDefinition } from '../automation/triggers';
import { withoutComments } from './support/source-text';

const AUTOMATION_ID = '01a27e60-0000-7000-8000-000000000001';

const read = (...parts: string[]) =>
  withoutComments(fs.readFileSync(path.join(__dirname, '..', '..', ...parts), 'utf8'));

describe('running an automation by hand', () => {
  let api: MockAdapter;

  beforeEach(() => {
    api = new MockAdapter(apiClient);
  });

  afterEach(() => {
    api.restore();
  });

  it('posts to the run route with the reason and the key', async () => {
    api.onPost(`/automations/${AUTOMATION_ID}/run`).reply(200, {
      data: { id: 'run-1', automationId: AUTOMATION_ID, status: 'SUCCEEDED' },
      meta: {},
    });

    const run = await runAutomationManually(AUTOMATION_ID, 'key-1');

    expect(api.history.post).toHaveLength(1);
    expect(api.history.post[0].url).toBe(`/automations/${AUTOMATION_ID}/run`);
    expect(JSON.parse(api.history.post[0].data)).toEqual({ reason: 'manual', idempotencyKey: 'key-1' });
    expect(run.id).toBe('run-1');
  });

  it('is offered for the trigger that is run by hand', () => {
    expect(triggerDefinition('manual.run')?.delivery).toBe('manual');
  });
});

describe('the way to run it', () => {
  it('is a mutation the automation hooks hold, through the certified client', () => {
    const hooks = read('hooks', 'automation', 'automations.ts');

    expect(hooks).toContain('const runNow = useMutation(');
    expect(hooks).toContain('automationApi.runAutomationManually(automationId, idempotencyKey)');
    expect(hooks).toMatch(/return \{[^}]*\brunNow,/);
  });

  it('is on the automation page, only for a manual automation that is on, and opens the run', () => {
    const screen = read('app', 'automation', '[id].tsx');

    expect(screen).toContain('label="Run it now"');
    expect(screen).toContain("automation.status === 'ACTIVE' && triggerDefinition(automation.trigger.key)?.delivery === 'manual'");
    expect(screen).toContain('mutations.runNow.mutateAsync(automation.id)');
    expect(screen).toContain('router.push(`/automation/run/${run.id}?automationId=${automation.id}` as never)');
  });
});
