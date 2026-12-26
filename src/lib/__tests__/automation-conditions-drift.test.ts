/**
 * Every condition the builder offers can be met — 26 Dec 2026.
 *
 * The server answers a condition from the values its consumer puts beside the event. One that the consumer leaves out
 * is never met, and nobody is told: the automation is saved, reads as on, and stays silent. The builder offered 30
 * of those, among them the community of an event and the kind of lead. Others had a value, and were asked for in words
 * that it never is: "reviewing" for `UnderReview`, or an area by name where the server has only its id.
 *
 * So this reads the consumers. It goes by what is put there and not by the name alone: an answer to an invitation is
 * filed under `eventType` too, and that is no kind of event.
 */
import { askableCondition, categoryKindOf } from '../automation/category-choices';
import { conditionDefinition } from '../automation/conditions';
import { TRIGGER_CATALOG, triggersForOwner } from '../automation/triggers';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const { readFileSync, readdirSync }: {
  readFileSync: (path: string, encoding: string) => string;
  readdirSync: (path: string) => string[];
} = require('fs');
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

const OFFERED = TRIGGER_CATALOG.filter(({ key, allowedOwners }) =>
  allowedOwners.some((owner) => triggersForOwner(owner).some((trigger) => trigger.key === key))
);
const LISTED = { choices: [{ value: 'a-key', label: 'A name' }], isUnavailable: false };

/** Each condition as the builder asks it, for each trigger that can be chosen. */
const asked = () =>
  OFFERED.flatMap(({ key, supportedConditions }) =>
    supportedConditions.flatMap((condition) => {
      const definition = askableCondition(conditionDefinition(condition), { key, parameters: {} }, LISTED);
      return definition ? [{ trigger: key, condition, definition }] : [];
    })
  );
const choicesOf = (trigger: string, condition: string) =>
  asked()
    .find((entry) => entry.trigger === trigger && entry.condition === condition)
    ?.definition.choices?.map(({ value }) => value)
    .sort();

describeAgainstBackend('a condition the builder offers', () => {
  const root = BACKEND_SOURCE_ROOT as string;
  const read = (...file: string[]) => readFileSync(join(root, ...file), 'utf8').replace(/\r/g, '');
  const automation = (...file: string[]) => read('Diaspora.Modules.Automation', ...file);
  const names = (source: string, pattern: RegExp) => [...source.matchAll(pattern)].map(([, name]) => name);

  /** What each trigger carries: the key of each value, and the expressions it is taken from. */
  function carried(): Map<string, Map<string, string[]>> {
    const found = new Map<string, Map<string, string[]>>();
    const add = (trigger: string, key: string, from: string) => {
      const values = found.get(trigger) ?? new Map<string, string[]>();
      found.set(trigger, values.set(key, [...(values.get(key) ?? []), from]));
    };

    const folder = ['Application', 'Consumers'];
    const classes = readdirSync(join(root, 'Diaspora.Modules.Automation', ...folder))
      .filter((file) => file.endsWith('.cs'))
      // Without the comments: a semicolon in one would end a statement early.
      .flatMap((file) => automation(...folder, file).replace(/\/\/.*$/gm, '').split(/\n(?=(?:public|internal) [\w ]*class )/));

    for (const source of classes) {
      for (const literal of source.matchAll(/"([a-zA-Z]+\.[a-zA-Z]+)"/g)) {
        // The values are named in the statement that names the trigger, and filled between there and their declaration.
        const rest = source.slice(literal.index);
        const named = names(rest.slice(0, rest.indexOf(';')), /\b(\w*[vV]alues)\b(?!\()/g);
        for (const name of named) {
          const before = source.slice(0, literal.index);
          const declared = before.lastIndexOf(`var ${name} =`);
          if (declared === -1) continue;
          for (const [, owner, key, from] of before.slice(declared).matchAll(/\b(\w+)\["(\w+)"\] =([^;]+);/g)) {
            if (owner === name) add(literal[1], key, from.trim());
          }
        }
      }
    }

    // What a search finds is handed over field by field, and the consumers fill the fields.
    const search = automation('Application', 'Services', 'SavedSearchTriggers.cs');
    const fields = classes.flatMap((source) => [...source.matchAll(/\bfields\["(\w+)"\] =([^;]+);/g)]);
    for (const trigger of ['savedSearch.newMatch', 'savedSearch.availabilityChanged']) {
      expect(search).toContain(`"${trigger}"`);
      for (const [, key, field] of search.matchAll(/\bTake\("(\w+)", "(\w+)"\)/g)) {
        for (const [, name, from] of fields) if (name === field) add(trigger, key, from.trim());
      }
    }

    return found;
  }

  /** What another module is asked for when the automation runs, whatever set it off. */
  const askedElsewhere = () =>
    names(
      /Answers \{ get; \} =\s*\[([^\]]+)\]/.exec(
        read('Diaspora.Modules.Analytics', 'Extensibility', 'Automation', 'AnalyticsAutomationConditionSource.cs')
      )?.[1] ?? '',
      /AutomationConditionKeys\.(\w+)/g
    ).map((name) => name.charAt(0).toLowerCase() + name.slice(1));

  /** Whether a value taken from there is what the builder asks for under that name. */
  function fits(key: string, from: string): boolean {
    switch (key) {
      case 'category':
      case 'eventType':
        return /category|accommodationType/i.test(from);
      // The app has no list that gives the id of an area or of a community.
      case 'neighbourhood':
        return /\bAreaNames\b/.test(from);
      case 'community':
        return false;
      case 'urgency':
      case 'paymentKind':
      case 'listingStatus':
        return !/^"[^"]*"$/.test(from);
      default:
        return true;
    }
  }

  it('reads what the server really carries', () => {
    const values = carried();
    const keysOf = (trigger: string) => [...(values.get(trigger)?.keys() ?? [])].sort();

    expect(keysOf('event.startingSoon')).toEqual(['category', 'city', 'country']);
    expect(keysOf('event.created')).toEqual(
      ['category', 'city', 'country', 'dayOfWeek', 'eventType', 'neighbourhood', 'timeOfDay']
    );
    expect(keysOf('community.eventCreated')).toContain('community');
    expect(values.get('event.rsvpConfirmed')?.get('eventType')).toEqual(['integrationEvent.Status']);
    expect(keysOf('savedSearch.newMatch')).toEqual(['category', 'country', 'neighbourhood', 'priceAbove', 'priceBelow']);
    expect(keysOf('job.closingSoon')).toEqual(['category', 'country']);
    expect(keysOf('provider.leadReceived')).toEqual([]);
    expect(askedElsewhere()).toEqual(['metricAbove', 'metricBelow']);
  });

  it('is answered by what sets the automation off', () => {
    const values = carried();
    const elsewhere = askedElsewhere();
    const silent = asked()
      .filter(({ trigger, condition }) => {
        const from = values.get(trigger)?.get(condition) ?? [];
        return !elsewhere.includes(condition) && !from.some((expression) => fits(condition, expression));
      })
      .map(({ trigger, condition }) => `${trigger}: ${condition}`);

    expect(asked().length).toBeGreaterThan(20);
    expect(silent).toEqual([]);
  });

  it('is compared in a way the server takes, and that can come out true', () => {
    const catalogue = automation('Domain', 'Catalog', 'AutomationCatalog.cs');
    const listed = (text: string) => names(text, /"(\w+)"/g);
    const operatorsOf = (key: string) => {
      const [, inline, name] =
        new RegExp(`new\\("${key}", "\\w+", "\\w+",\\s*(?:\\[([^\\]]+)\\]|(\\w+)),`).exec(catalogue) ?? [];
      return listed(inline ?? new RegExp(`\\b${name} =[^\\[{]*[\\[{]([^\\]}]+)`).exec(catalogue)?.[1] ?? '');
    };
    expect(operatorsOf('country')).toEqual(expect.arrayContaining(['equals', 'notEquals']));

    const wrong = asked().flatMap(({ trigger, condition, definition }) =>
      definition.operators
        .filter(
          (operator) =>
            !operatorsOf(condition).includes(operator) ||
            // More and less are for numbers. A word is neither, so it is never met.
            (['greaterThan', 'lessThan', 'within'].includes(operator) &&
              !['number', 'money'].includes(definition.valueKind))
        )
        .map((operator) => `${trigger}: ${condition} ${operator}`)
    );
    expect(wrong).toEqual([]);
  });

  it('has a list of kinds wherever it asks for one, and never a box to type in', () => {
    const boxes = asked()
      .filter(({ definition }) => ['category', 'community', 'dayOfWeek'].includes(definition.valueKind))
      .map(({ trigger, condition }) => `${trigger}: ${condition}`);
    const listless = asked()
      .filter(({ trigger, condition }) => conditionDefinition(condition)?.valueKind === 'category' && !trigger.startsWith('savedSearch.'))
      .filter(({ trigger }) => categoryKindOf({ key: trigger, parameters: {} }) === null)
      .map(({ trigger }) => trigger);

    expect(boxes).toEqual([]);
    expect(listless).toEqual([]);
  });

  describe('that has set answers has the ones the server gives', () => {
    const enumOf = (source: string, name: string) =>
      names(new RegExp(`enum ${name}\\s*\\{([^}]*)\\}`).exec(source)?.[1] ?? '', /^\s*(\w+)\s*=/gm);
    /** The states something can move to: those on the right of the table of moves. */
    const reached = (source: string, name: string) => [
      ...new Set([...source.matchAll(/\] =\s*\[([^\]]*)\]/g)].flatMap(([, to]) => names(to, new RegExp(`${name}\\.(\\w+)`, 'g')))),
    ].sort();

    it('for an application for a job', () => {
      const moves = read('Diaspora.Modules.Jobs', 'Domain', 'Policies', 'ApplicationStatusTransitions.cs');
      expect(reached(moves, 'ApplicationStatus')).toContain('UnderReview');
      expect(choicesOf('job.applicationStatusChanged', 'applicationStatus')).toEqual(reached(moves, 'ApplicationStatus'));
    });

    it('for an application for a home', () => {
      const moves = read('Diaspora.Modules.Housing', 'Domain', 'Policies', 'HousingReservationStatusTransitions.cs');
      expect(reached(moves, 'HousingReservationStatus')).toContain('LeaseSigned');
      expect(choicesOf('housing.applicationStatusChanged', 'applicationStatus')).toEqual(
        reached(moves, 'HousingReservationStatus')
      );
    });

    it('for how urgent an update is', () => {
      const levels = enumOf(read('Diaspora.Modules.Community', 'Domain', 'Enums', 'UrgencyLevel.cs'), 'UrgencyLevel');
      expect(levels).toContain('Emergency');
      expect(choicesOf('community.updatePublished', 'urgency')).toEqual(levels.map((level) => level.toLowerCase()).sort());
    });

    it('for what a payment was for', () => {
      const file = readdirSync(join(root, 'Diaspora.Modules.Financial', 'Domain', 'Enums')).find((name) =>
        read('Diaspora.Modules.Financial', 'Domain', 'Enums', name).includes('enum MonetizationSubjectType')
      ) as string;
      const kinds = enumOf(read('Diaspora.Modules.Financial', 'Domain', 'Enums', file), 'MonetizationSubjectType');
      const unnamed = carried().get('payment.completed')?.get('paymentKind')?.[0];

      expect(unnamed).toBe('integrationEvent.SubjectType ?? "payment"');
      expect(kinds).toEqual(expect.arrayContaining(['Member', 'MarketplaceListing']));
      expect([...kinds, 'payment']).toEqual(expect.arrayContaining(choicesOf('payment.completed', 'paymentKind') ?? ['none']));
    });
  });
});
