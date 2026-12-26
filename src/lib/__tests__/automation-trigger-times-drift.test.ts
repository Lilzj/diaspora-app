/**
 * When a trigger runs is the server's to say, and the builder goes by it — 24 Dec 2026.
 *
 * The builder asks for a time only where the member sets it, and leaves out the reminders that would have passed
 * by the time a trigger runs. It goes by two lists of its own, in `lib/automation/triggers.ts`. This compares them
 * with the server's catalogue.
 */
import { TRIGGER_CATALOG, runsADayBefore, runsOnTheirClock } from '../automation/triggers';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const readFileSync: (path: string, encoding: string) => string = require('fs').readFileSync;
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

describeAgainstBackend('when the server runs a trigger', () => {
  const read = (...file: string[]) =>
    readFileSync(join(BACKEND_SOURCE_ROOT as string, 'Diaspora.Modules.Automation', ...file), 'utf8');
  const catalogue = () => read('Domain', 'Catalog', 'AutomationCatalog.cs');

  const keysOf = (source: string, pattern: RegExp) => [...source.matchAll(pattern)].map(([, key]) => key).sort();
  const ours = (runs: (key: string) => boolean) => TRIGGER_CATALOG.map(({ key }) => key).filter(runs).sort();

  const dayBefore = () => keysOf(/ SubjectHorizonTriggers =[^{]*\{([^}]*)\}/.exec(catalogue())?.[1] ?? '', /"([\w.]+)"/g);
  const timed = () => keysOf(catalogue(), /new\("([\w.]+)", "\w+", AutomationTriggerDelivery\.Schedule\b/g);

  it('is a day before for the ones the app says so of', () => {
    expect(dayBefore()).toContain('event.startingSoon');
    expect(ours(runsADayBefore)).toEqual(dayBefore());
    expect(read('Options', 'AutomationOptions.cs')).toMatch(/int SubjectHorizonLeadHours \{ get; set; \} = 24;/);
  });

  it('is at a time the member sets for the ones the builder asks about', () => {
    expect(timed()).toEqual(expect.arrayContaining(dayBefore()));
    expect(ours(runsOnTheirClock)).toEqual(timed().filter((key) => !dayBefore().includes(key)));
  });
});
