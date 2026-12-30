// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Automation surfaces (Frontend Phase 18, §57 · §62)
//
// Component tests for the two properties that are only observable in a
// rendered tree:
//
//   **§62: never colour alone.** Every badge renders a *word*, and every
//   accessibility label is a sentence rather than an abbreviation. A test that
//   asserted on colour would be asserting on the thing §62 says not to rely on;
//   these assert on the text, which is what a member who cannot distinguish
//   amber from green actually reads.
//
//   **§57: a simulated record can never look real.** The marker is rendered by
//   the same component that renders the status, so a screen cannot draw one
//   without the other. That is a property of the component tree and is checked
//   here rather than by reading the source.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ThemeProvider } from '@/design-system';
import {
  AudienceCard,
  AutomationErrorNotice,
  AutomationGapNotice,
  AutomationRow,
  AutomationStatusBadge,
  DependencyList,
  isLimitedSupport,
  RunStatusBadge,
  SimulationMarker,
  SupportBadge,
  TriggerPicker,
} from '@/components/automation';
import { AUTOMATION_GAPS } from '@/config/automation-gaps';
import { TRIGGER_CATALOG } from '@/lib/automation/triggers';
import { NotificationProvider } from '@/providers/notification-provider';
import {
  AUTOMATION_RUN_PRESENTATION,
  AUTOMATION_STATUS_PRESENTATION,
  type AutomationAudience,
  type AutomationDefinition,
  type AutomationDependency,
  type AutomationOwnerKind,
  type AutomationRunStatus,
  type AutomationStatus,
} from '@/types/automation';

function renderWithTheme(node: React.ReactElement) {
  return render(<ThemeProvider>{node}</ThemeProvider>);
}

// ═════════════════════════════════════════════════════════════════════════════

describe('§62 · status is carried by words, not by colour', () => {
  const statuses: AutomationStatus[] = [
    'DRAFT',
    'ACTIVE',
    'PAUSED',
    'DISABLED',
    'EXPIRED',
    'NEEDS_ATTENTION',
  ];

  for (const status of statuses) {
    it(`${status} renders its label and its full accessibility sentence`, () => {
      renderWithTheme(<AutomationStatusBadge status={status} isSimulated={false} />);

      const presentation = AUTOMATION_STATUS_PRESENTATION[status];

      // The visible word.
      expect(screen.getByText(presentation.label)).toBeTruthy();
      // The spoken sentence — longer than the word, because a screen reader
      // user gets the meaning rather than the abbreviation.
      expect(screen.getByLabelText(presentation.accessibilityLabel)).toBeTruthy();
    });
  }

  const runStatuses: AutomationRunStatus[] = [
    'RUNNING',
    'COMPLETED',
    'PARTIALLY_COMPLETED',
    'FAILED',
    'SKIPPED',
    'CANCELLED',
    'TIMED_OUT',
  ];

  for (const status of runStatuses) {
    it(`run status ${status} renders its label and sentence`, () => {
      renderWithTheme(<RunStatusBadge status={status} isSimulated={false} />);

      const presentation = AUTOMATION_RUN_PRESENTATION[status];
      expect(screen.getByText(presentation.label)).toBeTruthy();
      expect(screen.getByLabelText(presentation.accessibilityLabel)).toBeTruthy();
    });
  }

  it('every status presentation has a label, a description and a spoken sentence', () => {
    for (const presentation of Object.values(AUTOMATION_STATUS_PRESENTATION)) {
      expect(presentation.label.length).toBeGreaterThan(0);
      expect(presentation.description.length).toBeGreaterThan(0);
      // The spoken form must carry more than the badge, or it adds nothing.
      expect(presentation.accessibilityLabel.length).toBeGreaterThanOrEqual(
        presentation.label.length
      );
    }
  });

  it('SKIPPED never reads as a failure', () => {
    // §36: a skipped run is the system working — the trigger fired and a
    // condition said no. Wording it as a failure teaches members to distrust
    // the feature.
    const presentation = AUTOMATION_RUN_PRESENTATION.SKIPPED;

    expect(presentation.tone).not.toBe('negative');
    expect(presentation.description).not.toMatch(/fail|error|wrong/i);
  });
});

// ═════════════════════════════════════════════════════════════════════════════

describe('§57 · a simulated record cannot be drawn without its marker', () => {
  it('the status badge renders the marker when the record is simulated', () => {
    renderWithTheme(<AutomationStatusBadge status="ACTIVE" isSimulated />);

    expect(screen.getByText('Active')).toBeTruthy();
    // Drawn by the same component that draws the word, so a screen cannot
    // render one without the other.
    expect(screen.getByTestId('automation-simulation-marker')).toBeTruthy();
    expect(screen.getByText('Simulated')).toBeTruthy();
  });

  it('the status badge omits the marker when the record is real', () => {
    renderWithTheme(<AutomationStatusBadge status="ACTIVE" isSimulated={false} />);

    expect(screen.queryByTestId('automation-simulation-marker')).toBeNull();
  });

  it('a run badge behaves the same way', () => {
    renderWithTheme(<RunStatusBadge status="COMPLETED" isSimulated />);

    expect(screen.getByTestId('automation-simulation-marker')).toBeTruthy();
  });

  it('the marker says in words that it did not really happen', () => {
    renderWithTheme(<SimulationMarker subject="This run" />);

    expect(
      screen.getByLabelText('This run is simulated. It did not really happen.')
    ).toBeTruthy();
  });
});

// ═════════════════════════════════════════════════════════════════════════════

describe('§70 · support status is a separate, visible answer', () => {
  it('renders a word for each support level', () => {
    for (const support of ['CONNECTED', 'PARTIAL', 'DEVELOPMENT', 'BACKEND_GAP'] as const) {
      const { unmount } = renderWithTheme(<SupportBadge support={support} />);
      expect(screen.getByTestId(`automation-support-${support}`)).toBeTruthy();
      unmount();
    }
  });

  it('a backend gap does not read as the member’s fault', () => {
    renderWithTheme(<SupportBadge support="BACKEND_GAP" />);

    // §77: a backend gap must not be disguised as a frontend defect, and the
    // member-facing half of that is the wording.
    const badge = screen.getByTestId('automation-support-BACKEND_GAP');
    expect(badge.props.accessibilityLabel).toMatch(/Your setup is saved/);
    expect(badge.props.accessibilityLabel).not.toMatch(/error|fail|invalid/i);
  });
});

describe('§70 · a saved automation is there already, so nothing of it is “coming”', () => {
  it.each([
    ['PARTIAL', 'Partly works', 'Diaspora does some of this and leaves out the rest.'],
    ['BACKEND_GAP', 'Does nothing', 'Diaspora cannot do any of this.'],
  ] as const)('says of %s what comes of it: %s', (support, word, explained) => {
    renderWithTheme(<SupportBadge support={support} saved />);

    expect(screen.getByText(word)).toBeTruthy();
    expect(screen.getByLabelText(`${word}. ${explained}`)).toBeTruthy();
  });
});

describe('§70 · in a list, only a part that does not fully work is marked (visual audit, Wave 3f)', () => {
  // The builder drew "Works now" on every trigger and every action, seven green
  // tags down one screen: a tag on every row distinguishes nothing.
  it('counts every level but a full one as limited', () => {
    expect(isLimitedSupport('CONNECTED')).toBe(false);
    for (const support of ['PARTIAL', 'DEVELOPMENT', 'BACKEND_GAP'] as const) {
      expect(isLimitedSupport(support)).toBe(true);
    }
  });

  it('the trigger picker marks the exceptions, not the rule', () => {
    const [first, second, third, fourth] = TRIGGER_CATALOG;
    renderWithTheme(
      <TriggerPicker
        triggers={[
          { ...first, support: 'CONNECTED' },
          { ...second, support: 'CONNECTED' },
          { ...third, support: 'BACKEND_GAP' },
          { ...fourth, support: 'CONNECTED' },
        ]}
        selectedKey={null}
        onSelect={() => undefined}
      />
    );

    expect(screen.queryByTestId('automation-support-CONNECTED')).toBeNull();
    expect(screen.queryByText('Works now')).toBeNull();
    // The one that does not fully work is still marked, inside its own option.
    expect(screen.getAllByTestId('automation-support-BACKEND_GAP')).toHaveLength(1);
    expect(
      screen.getByTestId(`automation-trigger-option-${third.key}`).findByProps({
        testID: 'automation-support-BACKEND_GAP',
      })
    ).toBeTruthy();
  });
});

// ═════════════════════════════════════════════════════════════════════════════

describe('§55 · the gap notice blames nobody, and keeps its code off the screen', () => {
  it('renders, without the gap id', () => {
    // Fixture note: this asserts the notice *renders*, so it needs a gap that is
    // still open. The one it used was marked `backendStatus: 'connected'` once the
    // capability shipped, at which point the notice correctly renders nothing.
    renderWithTheme(<AutomationGapNotice gapKey="eventTriggers" />);

    expect(screen.getByTestId('automation-gap-notice-eventTriggers')).toBeTruthy();
    expect(screen.getByText('Not available yet')).toBeTruthy();
    // VI-069: the code is the register's, not a member's.
    expect(screen.queryByText(AUTOMATION_GAPS.eventTriggers.id)).toBeNull();
  });

  it('says there is nothing for the member to fix', () => {
    renderWithTheme(<AutomationGapNotice gapKey="eventTriggers" />);

    expect(screen.getByText(/nothing for you to fix/)).toBeTruthy();
  });

  it('renders nothing for another phase’s gap key', () => {
    // Every phase's notice looks its key up in its *own* register. Passing
    // Phase 16's key here must render nothing rather than an empty box — which
    // is what stops one phase's gap being closed and another's notice silently
    // disappearing.
    renderWithTheme(<AutomationGapNotice gapKey="oauthExchange" />);

    expect(screen.queryByTestId('automation-gap-notice-oauthExchange')).toBeNull();
  });

  it('renders nothing for an unknown key', () => {
    renderWithTheme(<AutomationGapNotice gapKey="notARealKey" />);

    expect(screen.queryByTestId('automation-gap-notice-notARealKey')).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════

describe('§55 · §62 · the dependency list distinguishes its four states in words', () => {
  const dependencies: AutomationDependency[] = [
    {
      kind: 'trigger',
      label: 'A new job is posted',
      state: 'met',
      detail: 'Ready to use.',
      actionLabel: null,
      actionRoute: null,
      gapId: null,
      blocksActivation: false,
    },
    {
      kind: 'integration',
      label: 'Calendar',
      state: 'missing',
      detail: 'Connect a calendar so events can be added to it.',
      actionLabel: 'Connect a calendar',
      actionRoute: '/settings/integrations/calendar',
      gapId: null,
      blocksActivation: false,
    },
    {
      kind: 'action',
      label: 'Tell the community',
      state: 'gap',
      detail: 'Diaspora cannot do this automatically yet.',
      actionLabel: null,
      actionRoute: null,
      gapId: 'FRONTEND-PHASE18-GAP-024',
      blocksActivation: false,
    },
    {
      kind: 'action',
      label: 'Update it in my calendar',
      state: 'leftOut',
      detail: 'Diaspora cannot write to your calendar by itself, so this is left out.',
      actionLabel: null,
      actionRoute: null,
      gapId: null,
      blocksActivation: false,
    },
  ];

  it('announces each state as a word before the label', () => {
    renderWithTheme(<DependencyList dependencies={dependencies} />);

    // §62: the list has to be comprehensible without the icons, which are the
    // only visual difference between the four states.
    expect(screen.getByLabelText(/^Ready\. A new job is posted/)).toBeTruthy();
    expect(screen.getByLabelText(/^Needs your attention\. Calendar/)).toBeTruthy();
    expect(screen.getByLabelText(/^Coming later\. Tell the community/)).toBeTruthy();
    expect(screen.getByLabelText(/^Left out\. Update it in my calendar/)).toBeTruthy();
  });

  it('offers a route only where the member can act', () => {
    renderWithTheme(<DependencyList dependencies={dependencies} onNavigate={() => {}} />);

    expect(screen.getByRole('button', { name: 'Connect a calendar' })).toBeTruthy();
    // Neutral with a ListRow's chevron since Wave 3f, not an amber text arrow.
    expect(screen.queryByText(/→/)).toBeNull();
    // A gap gets no button, because there is nothing the member can do. §77.
    expect(screen.queryByRole('button', { name: /Tell the community/ })).toBeNull();
  });

  // iOS does not look inside an element that is one itself. The row was one, with its button in it.
  it.each<[string, Partial<AutomationDependency>]>([
    ['opens a page', { actionRoute: '/settings/integrations/calendar' }],
    ['opens the phone’s settings', { actionKey: 'phone.locationSwitch' }],
    ['acts in place', { actionKey: 'presence.switchOn' }],
  ])('reads the words as one, and leaves a button that %s outside them', (_what, action) => {
    const row = { ...dependencies[1], actionRoute: null, actionLabel: 'Do it', ...action };
    renderWithTheme(
      <QueryClientProvider client={new QueryClient()}>
        <NotificationProvider>
          <DependencyList dependencies={[row]} onNavigate={() => {}} />
        </NotificationProvider>
      </QueryClientProvider>
    );

    const words = screen.getByLabelText(`Needs your attention. Calendar. ${row.detail}`);
    expect(words).toHaveProp('accessible', true);
    expect(within(words).getByText('Calendar')).toBeTruthy();
    expect(within(words).getByText(row.detail)).toBeTruthy();

    const around: unknown[] = [];
    for (let at = screen.getByRole('button', { name: 'Do it' }).parent; at; at = at.parent) {
      if (typeof at.type === 'string') around.push(at.props.accessible);
    }
    expect(around).not.toContain(true);
  });

  it('keeps a gap id off the screen', () => {
    renderWithTheme(<DependencyList dependencies={dependencies} />);

    expect(screen.getByText('Tell the community')).toBeTruthy();
    // VI-069: codes belong in logs and the register, never on a member's screen.
    expect(screen.queryByText('FRONTEND-PHASE18-GAP-024')).toBeNull();
  });

  it('can hide the dependencies that are already fine', () => {
    renderWithTheme(<DependencyList dependencies={dependencies} onlyProblems />);

    expect(screen.queryByLabelText(/^Ready\./)).toBeNull();
    expect(screen.getByLabelText(/^Needs your attention\./)).toBeTruthy();
  });

  it('renders nothing when there is nothing to report', () => {
    renderWithTheme(<DependencyList dependencies={[]} />);

    expect(screen.queryByTestId('automation-dependency-list')).toBeNull();
  });
});

describe('§34 · who an automation reaches is said in the server’s words, or not at all', () => {
  const answer = (over: Partial<AutomationAudience>): AutomationAudience => ({
    kind: 'community',
    estimatedRecipients: 1200,
    provenance: 'server',
    description: 'About 1,200 members.',
    serverSideFilters: ['Notification preferences'],
    ...over,
  });

  // Below ten people the server sends its sentence and keeps the number to itself.
  it.each([
    ['a large one', answer({})],
    ['a small one', answer({ estimatedRecipients: null, description: 'Fewer than 10 people. Fewer than ten members.' })],
  ])('gives %s as the server worded it, seen and heard', (_, audience) => {
    renderWithTheme(<AudienceCard audience={audience} />);

    expect(screen.getByText(audience.description)).toBeTruthy();
    expect(screen.getByLabelText(`This reaches ${audience.description}`)).toBeTruthy();
    expect(screen.getByText(/Notification preferences/)).toBeTruthy();
    expect(screen.queryByText(/not known|cannot work out/i)).toBeNull();
  });

  it.each([
    ['has not answered', null],
    ['cannot say', answer({ estimatedRecipients: null, provenance: 'unavailable', description: 'This community could not be found.' })],
  ])('says it is not known yet where the server %s, seen and heard', (_, audience) => {
    renderWithTheme(<AudienceCard audience={audience} />);

    expect(screen.getByText('Not known yet')).toBeTruthy();
    expect(screen.getByLabelText(/^Who this reaches is not known yet\. .* turned these notifications off\.$/)).toBeTruthy();
    expect(screen.queryByText(/Only you|could not be found/)).toBeNull();
  });
});

describe('§6 · a row in the list says why the platform stopped an automation', () => {
  const LOST = 'Whoever turned this on no longer has permission to run it.';
  const FINISHED = 'This automation reached the end date you set.';
  // The row is one element with one label, so what is drawn inside it is hidden from a reader.
  const drawn = { includeHiddenElements: true };

  const row = (ownerKind: AutomationOwnerKind, over: Partial<AutomationDefinition> = {}) => {
    const automation = {
      id: 'a1',
      name: 'Welcome new members',
      status: 'DISABLED',
      scope: { ownerKind },
      trigger: { key: 'community.memberJoined', parameters: {} },
      conditions: [],
      actions: [{ id: 's1', key: 'notify.community', parameters: {} }],
      schedule: null,
      support: 'CONNECTED',
      lastRunStatus: 'FAILED',
      attentionReason: LOST,
      isSimulated: false,
      ...over,
    } as unknown as AutomationDefinition;

    renderWithTheme(<AutomationRow automation={automation} onPress={jest.fn()} />);
    return screen.getByTestId('automation-row-a1').props.accessibilityLabel;
  };

  it('in the server’s words on a group’s, heard with one full stop after them', () => {
    expect(row('community')).toBe(
      `Welcome new members. Switched off. Someone joins the community. ${LOST} Last run: Failed`
    );
    expect(screen.getByText(LOST, drawn)).toBeTruthy();
  });

  it('in words about the reader on their own, seen and heard', () => {
    const yours = 'You do not have permission to run it at the moment.';

    expect(row('user', { isSimulated: true })).toBe(
      `Welcome new members. Switched off. Someone joins the community. ${yours} Last run: Failed. Simulated`
    );
    expect(screen.getByText(yours, drawn)).toBeTruthy();
    expect(screen.queryByText(LOST, drawn)).toBeNull();
  });

  it.each([
    ['DISABLED', LOST, 'bg-error-default/10'],
    ['EXPIRED', FINISHED, 'bg-info-default/10'],
  ] as const)('draws %s in the colour of what happened: finishing is not a fault', (status, reason, fill) => {
    row('community', { status, attentionReason: reason });

    let node = screen.getByText(reason, drawn);
    while (!/rounded-md/.test(String(node.props.className ?? ''))) node = node.parent!;
    expect(String(node.props.className)).toContain(fill);
  });

  it.each([
    ['PARTIAL', 'Partly works'],
    ['BACKEND_GAP', 'Does nothing'],
  ] as const)('says of one that is %s what is drawn on it, to a screen reader too', (support, word) => {
    expect(row('community', { status: 'ACTIVE', attentionReason: null, lastRunStatus: null, support })).toBe(
      `Welcome new members. Active. ${word}. Someone joins the community`
    );
    expect(screen.getByText(word, drawn)).toBeTruthy();
  });

  // The server may not have it yet that it leaves a step out, and never says so of a reminder without a date.
  it.each([
    ['a step that is left out', ['notify.self', 'calendar.updateEvent'], 'Partly works'],
    ['a reminder where there is no date', ['notify.self', 'reminder.schedule'], 'Partly works'],
    ['nothing else', ['calendar.updateEvent', 'reminder.schedule'], 'Does nothing'],
  ])('goes by the steps of one with %s, whatever the server calls it', (_, keys, word) => {
    const over: Partial<AutomationDefinition> = {
      status: 'ACTIVE',
      attentionReason: null,
      lastRunStatus: null,
      support: 'CONNECTED',
      trigger: { key: 'savedSearch.newMatch', parameters: {} },
      actions: keys.map((key) => ({ id: key, key, parameters: {} })),
    };

    expect(row('user', over)).toBe(
      `Welcome new members. Active. ${word}. Something new matches what I am looking for`
    );
    expect(screen.getByText(word, drawn)).toBeTruthy();
  });

  it('says nothing more of one that was not stopped', () => {
    expect(row('community', { status: 'ACTIVE', attentionReason: null, lastRunStatus: null })).toBe(
      'Welcome new members. Active. Someone joins the community'
    );
  });
});

describe('§77 · an error notice says who can fix it, and a failed load is an error', () => {
  const surface = () => {
    let node = screen.getByTestId('automation-error-notice');
    while (node && !/rounded-/.test(String(node.props.className ?? ''))) node = node.parent!;
    return String(node.props.className);
  };

  it('draws a platform gap as a feature not built yet, with no retry', () => {
    renderWithTheme(<AutomationErrorNotice message="This capability does not exist on the platform yet." blame="platform" onRetry={jest.fn()} />);

    expect(surface()).toContain('bg-surface-muted');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('draws a load the platform failed as an error when the screen says so', () => {
    renderWithTheme(<AutomationErrorNotice message="Your automations could not be loaded" blame="platform" tone="error" />);

    expect(surface()).toContain('bg-error-default/10');
  });
});
