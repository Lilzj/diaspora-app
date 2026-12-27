/**
 * What the app says Diaspora can run is what the server runs — 26 Dec 2026.
 *
 * The server's own answer decides wherever it has come. Until then, and for good if it never does, the builder, its
 * lists and the gallery go by the `support` in `triggers.ts`, `conditions.ts` and `actions.ts`. Nobody had kept that
 * up: 61 of the 84 parts were "Coming", and the server ran all but two of them.
 *
 * What it can run is in its source and nowhere else. No setting changes it, so the two can be compared.
 */
import { ACTION_CATALOG } from '../automation/actions';
import { CONDITION_CATALOG } from '../automation/conditions';
import { TRIGGER_CATALOG } from '../automation/triggers';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const { readFileSync, readdirSync }: {
  readFileSync: (path: string, encoding: string) => string;
  readdirSync: (path: string, options: { recursive: true }) => string[];
} = require('fs');
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

type Entry = Record<string, string>;

describeAgainstBackend('what the app says Diaspora can run', () => {
  const root = BACKEND_SOURCE_ROOT as string;
  let files: string[];
  beforeAll(() => {
    files = readdirSync(root, { recursive: true });
  });

  /** The files of that name, without their comments. */
  const read = (name: RegExp) =>
    files
      .filter((file) => name.test(file))
      .map((file) => readFileSync(join(root, file), 'utf8').replace(/\r/g, '').replace(/\/\/.*$/gm, ''))
      .join('\n');

  /** The entries of one table of the catalogue, each value under the name that its record gives it. */
  function entriesOf(table: string, record: string): Entry[] {
    const source = read(/\bAutomationCatalog\.cs$/);
    const names = (new RegExp(`record ${record}\\(([^)]*)\\)`).exec(source)?.[1] ?? '')
      .split(',')
      .map((parameter) => parameter.trim().split(/\s+/)[1]);
    const written = new RegExp(` ${table} =[^{]*\\{([\\s\\S]*?)\\}\\.ToFrozenDictionary`).exec(source)?.[1] ?? '';
    // A comma in a text or in a list does not begin the next value.
    const plain = written
      .replace(/"[^"]*"/g, (text) => text.replace(/[(),[\]]/g, ' '))
      .replace(/\[[^\]]*\]/g, (list) => list.replace(/,/g, ' '));

    return [...plain.matchAll(/new\(([^)]*)\)/g)].map(([, values]) =>
      Object.fromEntries(values.split(',').map((value, index) => [names[index], value.trim().replace(/^"|"$/g, '')]))
    );
  }

  /** The app's word on each part, beside what the server does. */
  function compared(parts: { key: string; support: string }[], entries: Entry[], runs: (entry: Entry) => boolean) {
    const running = new Set(entries.filter(runs).map(({ Key }) => Key));
    const say = (key: string, works: boolean) => `${key} ${works ? 'works' : 'does not'}`;
    return {
      app: parts.map(({ key, support }) => say(key, support === 'CONNECTED')),
      server: parts.map(({ key }) => say(key, running.has(key))),
    };
  }

  it('is right about the triggers', () => {
    const triggers = entriesOf('Triggers', 'TriggerCatalogEntry');
    const { app, server } = compared(TRIGGER_CATALOG, triggers, ({ IsAvailable }) => IsAvailable === 'true');
    expect(app).toEqual(server);
  });

  it('is right about the conditions, with those that another module answers', () => {
    const answers = read(/Automation(ConditionSource|Authority)\.cs$/).matchAll(/ Answers \{ get; \} =\s*\[([^\]]+)\]/g);
    const elsewhere = [...answers]
      .flatMap(([, list]) => [...list.matchAll(/AutomationConditionKeys\.(\w+)/g)])
      .map(([, name]) => name.charAt(0).toLowerCase() + name.slice(1));

    // As the server's `AutomationConditionAvailability` has it.
    const conditions = entriesOf('Conditions', 'ConditionCatalogEntry');
    const { app, server } = compared(CONDITION_CATALOG, conditions, ({ Key, ExternalSource, IsServerEvaluable }) =>
      ExternalSource ? elsewhere.includes(Key) : IsServerEvaluable === 'true'
    );
    expect(app).toEqual(server);
  });

  it('is right about the actions, and that a run leaves out those that are for the phone to do', () => {
    // A run asks the writer, whatever the catalogue says, and leaves these out while there is only this one.
    const writers = [...read(/Calendar\w*\.cs$/).matchAll(/class (\w+)[^{]*\bIAutomationCalendarWriter\b/g)];
    const writesCalendars = writers.some(([, name]) => name !== 'NotConfiguredCalendarWriter');

    const actions = entriesOf('Actions', 'ActionCatalogEntry');
    const { app, server } = compared(ACTION_CATALOG, actions, ({ Key, IsAvailable, Executor }) =>
      Key.startsWith('calendar.') ? writesCalendars : IsAvailable === 'true' && !Executor.endsWith('.Client')
    );
    expect(app).toEqual(server);
    expect(ACTION_CATALOG.filter(({ leftOut }) => leftOut).map(({ key }) => key)).toEqual(
      ACTION_CATALOG.filter(({ support }) => support !== 'CONNECTED').map(({ key }) => key)
    );
  });

  it('is right about reminders, which count back from the date that the server sends along', () => {
    const consumers = read(/\bAutomation[\\/]Application[\\/]Consumers[\\/]\w+\.cs$/);
    const dated = new Set<string>();

    // `Context(trigger, …, date, …)`, each argument in the place that the declaration gives it.
    const declared = /TriggerContext Context\(([^)]*)\)/.exec(consumers)?.[1].split(',') ?? [];
    const place = declared.findIndex((parameter) => /\bsubjectMoment\b/.test(parameter));
    for (const call of consumers.matchAll(/\bContext\(\s*"([\w.]+)",/g)) {
      const date = argumentsFrom(consumers.slice(call.index + 'Context('.length))[place];
      if (date && date !== 'null') dated.add(call[1]);
    }
    for (const [, key] of consumers.matchAll(/TriggerKey = "([\w.]+)"[^;]*?\bSubjectMoment = /g)) dated.add(key);
    // These are set off some time ahead of the date, by the scheduler.
    const [, ahead] = /SubjectHorizonTriggers =[^{]*\{([^}]*)\}/.exec(read(/\bAutomationCatalog\.cs$/)) ?? [];
    for (const [, key] of (ahead ?? '').matchAll(/"([\w.]+)"/g)) dated.add(key);

    // With a cancelled event the server cancels its reminders, so one that is set then never comes.
    dated.delete('event.cancelled');

    const reminder = ACTION_CATALOG.find(({ key }) => key === 'reminder.schedule')!;
    const own = TRIGGER_CATALOG.filter(({ allowedOwners }) => allowedOwners.some((owner) => reminder.allowedOwners.includes(owner)));
    const say = (key: string, isOffered: boolean) => `${key} ${isOffered ? 'has a date' : 'has none'}`;
    expect(own.map(({ key, supportedActions }) => say(key, supportedActions.includes(reminder.key)))).toEqual(
      own.map(({ key }) => say(key, dated.has(key)))
    );
  });
});

/** The arguments of a call, from its opening bracket on. */
function argumentsFrom(source: string): string[] {
  const found = [''];
  let depth = 0;
  // What a text says is no part of the code around it.
  for (const character of source.replace(/"(?:\\.|[^"\\])*"/g, '""')) {
    if (')]}'.includes(character) && depth-- === 0) break;
    if ('([{'.includes(character)) depth += 1;
    if (character === ',' && depth === 0) found.push('');
    else found[found.length - 1] += character;
  }
  return found.map((argument) => argument.trim());
}
