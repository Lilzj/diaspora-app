/**
 * How long before a reminder comes is asked once, and only times that can still come are offered — 24 Dec 2026.
 *
 * "Remind me about events I am going to" asked for it in two places, and the server used neither answer: every
 * notice went out a day before. The server counts back by what the reminder step itself says
 * (`AutomationActionDispatcher.ScheduleReminderAsync`), so that is where the one question writes.
 */
import type { AutomationDraft, AutomationScope } from '@/types/automation';
import { withActionToggled } from '../builder-draft';
import { describeReminder, questionsFor } from '../reminder-time';
import { TEMPLATE_CATALOG, applyTemplateField, draftFromTemplate, templateById } from '../templates';
import { triggerDefinition } from '../triggers';
import { validateDraft } from '../validation';

const REMINDER = 'reminder.schedule';
const TEMPLATE = templateById('event-reminder')!;
const MINE = { ownerKind: 'user', ownerId: 'me', communityIds: [] } as unknown as AutomationScope;

const started = () => draftFromTemplate(TEMPLATE, MINE);
/** One that the member builds themselves, with a reminder ticked. */
const built = (trigger: string): AutomationDraft =>
  withActionToggled(
    { ...started(), templateId: null, trigger: { key: trigger, parameters: {} }, actions: [] },
    REMINDER
  );
const minutes = (draft: AutomationDraft) => draft.actions.map(({ parameters }) => parameters.offsetMinutes);
const offered = (draft: AutomationDraft) => questionsFor(draft, undefined).then[0].choices?.map(({ label }) => label);

describe('where it is asked', () => {
  it('is at the top for the template, and nowhere else', () => {
    const { first, then } = questionsFor(started(), TEMPLATE);

    expect(first).toEqual(TEMPLATE.fields);
    expect(then).toEqual([]);
    expect(minutes(started())).toEqual(['60']);
    expect(minutes(applyTemplateField(started(), first[0], '180'))).toEqual(['180']);
  });

  it('is under the actions for one that the member ticked', () => {
    const draft = built('event.created');
    const { first, then } = questionsFor(draft, undefined);

    expect(first).toEqual([]);
    expect(then).toHaveLength(1);
    expect(minutes(draft)).toEqual(['60']);
    expect(minutes(applyTemplateField(draft, then[0], '180'))).toEqual(['180']);
  });

  it('still changes the reminder when the template’s own was taken out and ticked again', () => {
    const without = withActionToggled(started(), REMINDER);
    expect(questionsFor(without, TEMPLATE)).toEqual({ first: [], then: [] });

    const again = withActionToggled(without, REMINDER);
    const { first, then } = questionsFor(again, TEMPLATE);

    expect(first).toEqual([]);
    expect(minutes(applyTemplateField(again, then[0], '180'))).toEqual(['180']);
  });

  it('leaves the questions of every other template where they were', () => {
    for (const template of TEMPLATE_CATALOG) {
      expect(questionsFor(draftFromTemplate(template, MINE), template)).toEqual({ first: template.fields, then: [] });
    }
  });
});

describe('what is offered', () => {
  it('leaves out the day before for somebody who is going, because Diaspora reminds them then anyway', () => {
    const times = ['When it starts', '1 hour before', '3 hours before', '1 week before'];

    expect(TEMPLATE.fields[0].choices?.map(({ label }) => label)).toEqual(times);
    expect(offered(built('event.rsvpConfirmed'))).toEqual(times);
    expect(TEMPLATE.fields[0].helpText).toMatch(/already reminds you a day before/);
  });

  it('leaves out what has passed when the trigger itself runs a day before', () => {
    for (const trigger of ['event.startingSoon', 'job.closingSoon']) {
      expect(offered(built(trigger))).toEqual(['When it starts', '1 hour before', '3 hours before']);
    }
  });

  it('is everything for any other', () => {
    expect(offered(built('event.created'))).toHaveLength(5);
  });
});

describe('what the words promise', () => {
  // The server asks nothing about the reader before it runs either of these. They had said "I am going to" and
  // "I saved", and that it runs "a set time before".
  it.each([
    ['event.startingSoon', 'Runs a day before any public event starts, whether you are going or not'],
    ['job.closingSoon', 'Runs a day before any job stops taking applications, whether you saved it or not'],
  ])('of %s is nothing about their own', (key, said) => {
    const { label, description } = triggerDefinition(key)!;

    expect(label).not.toMatch(/\bI\b/);
    expect(description).toContain(said);
  });

  it('of a reminder is for events they say they are going to from now on', () => {
    expect(TEMPLATE.description).toMatch(/^When you say you are going .* already answered are not included\.$/);
    expect(triggerDefinition('event.rsvpConfirmed')!.description).toMatch(/interested does not count/);
  });
});

it.each([
  [{ offsetMinutes: '180' }, 'Remind me 3 hours before it starts'],
  [{ offsetMinutes: '0' }, 'Remind me when it starts'],
  // The server sets one an hour before when nothing is said.
  [{}, 'Remind me 1 hour before it starts'],
])('says of a step with %j: %s', (parameters, words) => {
  expect(describeReminder({ key: REMINDER, parameters })).toBe(words);
});

/**
 * A daily schedule came along with every trigger that has a time in it. The server runs whatever has a schedule by
 * that schedule, so such an automation also ran every day at nine, about nothing.
 */
describe('a schedule', () => {
  it.each(TEMPLATE_CATALOG.map((template) => [template.id, template] as const))('is not part of %s', (_id, template) => {
    expect(draftFromTemplate(template, MINE).schedule).toBeNull();
  });

  it('is asked for only where the member says when it runs', () => {
    const wanting = ['event.startingSoon', 'job.closingSoon', 'subscription.expiring', 'creator.performanceThreshold'].filter(
      (key) => {
        expect(triggerDefinition(key)?.delivery).toBe('schedule');
        const draft = { ...built(key), schedule: null };
        return validateDraft(draft, new Date()).some(({ step }) => step === 'schedule');
      }
    );

    expect(wanting).toEqual(['creator.performanceThreshold']);
  });
});
