/**
 * The app knows the server's reason for switching an automation off — 22 Dec 2026.
 *
 * `attentionReason` arrives as a sentence with no code beside it, and
 * `lib/automation/authority.ts` has to recognise one of them: that whoever the
 * automation runs as lost the permission. It is the one with something to do
 * about it, and on a member's own automation it is about the reader. A sentence
 * the app does not recognise is drawn as the server wrote it, with no next step,
 * so a reworded one would lose the step and nothing would look broken.
 *
 * The server has reworded it once already (Lilzj/diaspora-backend#143). This
 * reads the sentences from its source, and fails when it switches an automation
 * off for a reason the app does not know: a reworded one, or a new one. Either
 * way somebody has to decide what the app says.
 *
 * A refusal does come with a code, and the app knows three of them: those that
 * leave the automation good enough to keep as a draft. They are read from the
 * source as well, and so is the order in which the server answers a save.
 */
import axios from 'axios';
import { noAutomationAccess, type AutomationDefinition, type AutomationOwnerKind } from '@/types/automation';
import { describeStop } from '../automation/authority';
import { refusesOnlyTurningOn, toAutomationError } from '../automation/errors';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const readFileSync: (path: string, encoding: string) => string = require('fs').readFileSync;
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

/** Where a run that finds the role gone switches the automation off. */
const SWITCHED_OFF = {
  file: ['Application', 'Engine', 'AutomationEngine.cs'],
  call: /await FlagAsync\(\s*\w+,\s*("[^"]*"|[^,]+?)\s*,/g,
};

/** Where an automation finishes: every call, and not the declaration. */
const FINISHED = {
  file: ['Domain', 'Automations', 'AutomationDefinition.cs'],
  call: /(?<!void )\bExpire\(\s*("[^"]*"|[^,]+?)\s*,/g,
};

/**
 * Every reason those calls give. C# passes a sentence, or the name of a constant
 * that holds one. Anything else comes back as written, for the test to refuse: a
 * reason this skipped would be one nobody checked.
 */
function reasonsGiven({ file, call }: typeof SWITCHED_OFF): string[] {
  const source = readFileSync(join(BACKEND_SOURCE_ROOT as string, 'Diaspora.Modules.Automation', ...file), 'utf8');

  const reasons = [...source.matchAll(call)].map(([, argument]) => {
    if (argument.startsWith('"')) return argument.slice(1, -1);
    if (!/^\w+$/.test(argument)) return argument;
    return new RegExp(`const\\s+string\\s+${argument}\\s*=\\s*"([^"]*)"\\s*;`).exec(source)?.[1] ?? argument;
  });
  return [...new Set(reasons)];
}

const stop = (ownerKind: AutomationOwnerKind, status: AutomationDefinition['status'], attentionReason: string) =>
  describeStop(
    { status, attentionReason, scope: { ownerKind }, trigger: { key: '' }, actions: [] } as unknown as AutomationDefinition,
    noAutomationAccess()
  );

describeAgainstBackend('why the server stops an automation', () => {
  it('switches one off only for reasons the app knows what to do about', () => {
    const reasons = reasonsGiven(SWITCHED_OFF);
    expect(reasons.length).toBeGreaterThan(0);

    for (const reason of reasons) {
      expect(stop('community', 'DISABLED', reason)).toEqual({
        title: 'This automation was switched off',
        detail: `${reason} To start it again, turn it on. It will then run under you.`,
        tone: 'warning',
      });
      expect(stop('user', 'DISABLED', reason)?.detail).toBe(
        'You do not have permission to run it at the moment. Once you do, turn it on again.'
      );
    }
  });

  it('finishes one for reasons the app adds nothing to', () => {
    const reasons = reasonsGiven(FINISHED);
    expect(reasons.length).toBeGreaterThan(0);

    for (const reason of reasons) {
      // A sentence, and not the name of something this could not follow.
      expect(reason).toMatch(/^[A-Z].+ .+\.$/);
      expect(stop('community', 'EXPIRED', reason)).toEqual({ title: reason, detail: null, tone: 'info' });
    }
  });
});

describeAgainstBackend('why the server will not turn one on', () => {
  const refusedFor = (name: string) => {
    const file = join(BACKEND_SOURCE_ROOT as string, 'Diaspora.Modules.Automation', 'AutomationErrorCodes.cs');
    const code = new RegExp(`const\\s+string\\s+${name}\\s*=\\s*"([^"]+)"`).exec(readFileSync(file, 'utf8'))?.[1];

    return toAutomationError(
      new axios.AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400,
        data: { code },
        statusText: '',
        headers: {},
        config: {} as never,
      })
    );
  };

  it('gives the code the app knows the limit by', () => {
    expect(refusedFor('TooManyActive').recoveryHint).toBe('Pause one to turn this on.');
  });

  it.each(['TooManyActive', 'TriggerUnavailable', 'ActionUnavailable'])(
    'gives the code by which the app offers a draft instead, for %s',
    (name) => {
      expect(refusesOnlyTurningOn(refusedFor(name))).toBe(true);
    }
  );
});

/** What `lib/automation/builder-save.ts` relies on to say "Nothing was saved" and "you will not get a second one". */
describeAgainstBackend('what the server does with a save', () => {
  const read = (...file: string[]) =>
    readFileSync(join(BACKEND_SOURCE_ROOT as string, 'Diaspora.Modules.Automation', ...file), 'utf8');

  it('looks for the earlier one first, and refuses before it keeps anything', () => {
    const [, handler] = read('Application', 'Registry', 'AutomationRegistryHandlers.cs').split(
      'class CreateAutomationCommandHandler'
    );
    const steps = [
      'FindByIdempotencyKeyAsync',
      'AuthorizeScopeAsync',
      '_validator.Validate',
      'AutomationErrors.TooManyActive',
      '_automations.Add',
    ].map((step) => handler.indexOf(step));

    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((one, other) => one - other));
  });

  it('gives a refusal of its own a code that says so', () => {
    const codes = [...read('AutomationErrorCodes.cs').matchAll(/const\s+string\s+\w+\s*=\s*"([^"]+)"/g)];

    expect(codes.length).toBeGreaterThan(20);
    for (const [, code] of codes) expect(code).toMatch(/^automation\./);
  });
});
