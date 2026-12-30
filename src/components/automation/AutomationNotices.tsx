// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Automation status and provenance markers (Frontend Phase 18)
//
// The visible half of §34, §55, §57 and §62. Everything an automation screen
// shows about *whether something is real* is rendered here, and these are the
// only sanctioned way to render it.
//
// Five components, each answering a different question, because one answering
// all five would be wrong four times:
//
//   `<AutomationGapNotice>`   this capability has no backend behind it
//   `<SimulationMarker>`      this record came from a development adapter
//   `<AutomationStatusBadge>` what state is this automation in, right now
//   `<SupportBadge>`          how much of this can the platform actually do
//   `<DependencyList>`        §55's check, rendered
//
// Deliberately **not** a wrapper around Phase 5's `<GapNotice>`, Phase 12's
// `<CommunityGapNotice>`, Phase 15's `<AnalyticsGapNotice>` or Phase 16's
// `<IntegrationGapNotice>`: each looks its gaps up in its own register, and
// passing another phase's key into any of them returns null and renders
// nothing. Same visual language, separate registers — which is what stops one
// phase's gap being closed and another phase's notice silently disappearing.
//
// ── §62, and the rule these enforce that a screen cannot opt out of ─────────
//
// **Never rely on colour alone.** Every badge below renders a *word*, and its
// `accessibilityLabel` is the full sentence rather than the abbreviation. A
// member using VoiceOver hears "Paused, nothing will run until you resume it"
// rather than "Paused" — and a member who cannot distinguish amber from green
// reads the same word everybody else does.
//
// ── §57, and why the marker is not optional ─────────────────────────────────
//
// `<AutomationStatusBadge>` takes the status *and* `isSimulated`, both
// required, and renders the simulation marker itself. A screen cannot render a
// badge that says "Active" without the caveat, because the component that
// draws the word also draws the caveat.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Notice, type NoticeAction, type NoticeTone } from '@/components/Notice';
import { StatusPill } from '@/components/StatusPill';
import { AUTOMATION_GAPS } from '@/config/automation-gaps';
import {
  AUTOMATION_RUN_PRESENTATION,
  AUTOMATION_STATUS_PRESENTATION,
  type AutomationDependency,
  type AutomationRunStatus,
  type AutomationStatePresentation,
  type AutomationStatus,
  type AutomationSupportStatus,
} from '@/types/automation';
import { Icon, type IconName, type IconTone } from '@/components/Icon';
import { openLocationSwitch, UseMyLocationButton } from './UseMyLocationButton';

// ═════════════════════════════════════════════════════════════════════════════
// GAP NOTICE — §55 · §77
// ═════════════════════════════════════════════════════════════════════════════

export interface AutomationGapNoticeProps {
  /** A key from `AUTOMATION_GAPS`. An unknown key renders nothing. */
  gapKey: string;
  compact?: boolean;
  /** Overrides the default sentence where a screen has a more specific one. */
  detail?: string;
}

/**
 * "This part of the platform does not exist yet."
 *
 * The wording is careful and §77 is why: a backend gap must not be disguised as
 * a frontend defect, and the member-facing consequence is that this must never
 * read as something they did wrong or something they can fix. Every sentence
 * ends by saying their setup is complete.
 */
export function AutomationGapNotice({ gapKey, compact = false, detail }: AutomationGapNoticeProps) {
  const gap = AUTOMATION_GAPS[gapKey];

  // An unknown key — another phase's, or a typo — renders nothing rather than
  // an empty box. Same behaviour as every other phase's notice.
  if (!gap) return null;

  // The capability shipped. The register keeps the entry as the historical
  // record; the member does not need to be told about a hole that is filled.
  if (gap.backendStatus === 'connected') return null;

  const body =
    detail ??
    `Diaspora cannot do this automatically yet. Your setup is saved and complete, and there is nothing for you to fix.`;

  // The gap's code stays in the register, never on a member's screen (VI-069).
  return (
    <Notice
      tone="unavailable"
      title="Not available yet"
      compact={compact}
      accessibilityLabel={`Not available yet. ${body}`}
      testID={`automation-gap-notice-${gapKey}`}
    >
      {body}
    </Notice>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SIMULATION MARKER — §57
// ═════════════════════════════════════════════════════════════════════════════

export interface SimulationMarkerProps {
  /** What was simulated. "This automation", "This run". */
  subject?: string;
  compact?: boolean;
}

/**
 * "Nothing here reached the real service."
 *
 * Rendered by `<AutomationStatusBadge>` automatically, and available on its own
 * for the surfaces that show simulated data without a status — a run detail, a
 * saved search list.
 *
 * A warning, like every "Simulated" marker in the app: it was drawn in blue.
 */
export function SimulationMarker({ subject = 'This', compact = false }: SimulationMarkerProps) {
  return (
    <StatusPill
      tone="warning"
      label="Simulated"
      icon="flask-outline"
      size={compact ? 'sm' : 'md'}
      accessibilityLabel={`${subject} is simulated. It did not really happen.`}
      testID="automation-simulation-marker"
    />
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// STATUS BADGES — §5 · §62
// ═════════════════════════════════════════════════════════════════════════════

// Every badge here is the shared `StatusPill` since Wave 2i (VI-064), its tone
// the presentation's and its colour `StatusPill`'s. This file's own tone map went.

export interface AutomationStatusBadgeProps {
  status: AutomationStatus;
  /** Required, not optional. §57 — see the file header. */
  isSimulated: boolean;
  compact?: boolean;
}

export function AutomationStatusBadge({
  status,
  isSimulated,
  compact = false,
}: AutomationStatusBadgeProps) {
  const presentation = AUTOMATION_STATUS_PRESENTATION[status];

  return (
    <View className="flex-row items-center">
      <StatusPill
        tone={presentation.tone}
        label={presentation.label}
        size={compact ? 'sm' : 'md'}
        // The full sentence, not the word. A screen reader user gets the
        // meaning; a sighted user gets the word plus the colour. §62.
        accessibilityLabel={presentation.accessibilityLabel}
        testID={`automation-status-${status}`}
      />

      {isSimulated ? (
        <View className="ml-1.5">
          <SimulationMarker compact subject="This automation" />
        </View>
      ) : null}
    </View>
  );
}

export interface RunStatusBadgeProps {
  status: AutomationRunStatus;
  isSimulated: boolean;
  compact?: boolean;
}

export function RunStatusBadge({ status, isSimulated, compact = false }: RunStatusBadgeProps) {
  const presentation = AUTOMATION_RUN_PRESENTATION[status];

  return (
    <View className="flex-row items-center">
      <StatusPill
        tone={presentation.tone}
        label={presentation.label}
        size={compact ? 'sm' : 'md'}
        accessibilityLabel={presentation.accessibilityLabel}
        testID={`automation-run-status-${status}`}
      />

      {isSimulated ? (
        <View className="ml-1.5">
          <SimulationMarker compact subject="This run" />
        </View>
      ) : null}
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SUPPORT BADGE — §70
// ═════════════════════════════════════════════════════════════════════════════

const SUPPORT_PRESENTATION: Record<
  AutomationSupportStatus,
  { label: string; description: string; tone: AutomationStatePresentation['tone'] }
> = {
  CONNECTED: {
    label: 'Works now',
    description: 'Everything this needs is ready.',
    tone: 'positive',
  },
  PARTIAL: {
    label: 'Partly works',
    description: 'Diaspora does some of this and leaves out the rest.',
    tone: 'warning',
  },
  // Partly working: it runs only while the app is open (`status-tone.ts`). It was drawn in blue.
  DEVELOPMENT: {
    label: 'On this device',
    description: 'This works while Diaspora is open, and cannot run in the background yet.',
    tone: 'warning',
  },
  BACKEND_GAP: {
    label: 'Coming',
    description: 'Diaspora cannot run this automatically yet. Your setup is saved.',
    tone: 'neutral',
  },
};

/** Of a saved automation. It is there already and nothing comes of it, so it is not "Coming". */
const DOES_NOTHING: (typeof SUPPORT_PRESENTATION)['BACKEND_GAP'] = {
  label: 'Does nothing',
  description: 'Diaspora cannot do any of this.',
  tone: 'warning',
};

/** The words of the badge below, for a row that is read out as one. */
export function supportInWords(support: AutomationSupportStatus, saved = false) {
  return saved && support === 'BACKEND_GAP' ? DOES_NOTHING : SUPPORT_PRESENTATION[support];
}

export interface SupportBadgeProps {
  support: AutomationSupportStatus;
  compact?: boolean;
  /** Whether it is about a saved automation, and not about a part or one still to be set up. */
  saved?: boolean;
}

/**
 * How much of an automation the platform can actually do.
 *
 * Separate from the status badge because they answer genuinely different
 * questions and a member needs both: an automation can be ACTIVE and
 * BACKEND_GAP at once, which a single badge would misrepresent.
 */
export function SupportBadge({ support, compact = false, saved = false }: SupportBadgeProps) {
  const presentation = supportInWords(support, saved);

  return (
    <StatusPill
      tone={presentation.tone}
      label={presentation.label}
      size={compact ? 'sm' : 'md'}
      accessibilityLabel={`${presentation.label}. ${presentation.description}`}
      testID={`automation-support-${support}`}
    />
  );
}

/**
 * Whether a part is marked in a list of parts: only when it does not fully work.
 *
 * The builder drew "Works now" on every trigger and every action, seven green
 * tags down one screen, and the template gallery and the hub's rows did the same:
 * a tag on every row distinguishes nothing (visual audit VI-066/068, S-249). In a
 * list, a part that fully works carries no badge, so the ones that do not stand
 * out. Where one automation is described on its own, as in the builder's preview,
 * its badge is always drawn.
 */
export function isLimitedSupport(support: AutomationSupportStatus): boolean {
  return support !== 'CONNECTED';
}

// ═════════════════════════════════════════════════════════════════════════════
// ERROR NOTICE — §38
// ═════════════════════════════════════════════════════════════════════════════

export interface AutomationErrorNoticeProps {
  message: string;
  hint?: string | null;
  /** Who can fix it. Drives the tone, and whether a retry is offered at all. */
  blame?: 'member' | 'platform' | 'transient';
  /**
   * Overrides the blame's tone where the screen knows more. `platform` usually means a capability
   * not built yet, so it is drawn as unavailable; a screen whose load the platform failed says
   * "could not be loaded", which is an error.
   */
  tone?: NoticeTone;
  onRetry?: () => void;
  /** Other ways on, after "Try again". */
  actions?: NoticeAction[];
}

/**
 * The notice's tone for who can fix it: the member has a step to take, the
 * platform does not have the capability yet (`backendGapError`), and anything
 * else is a failure worth another try.
 */
const BLAME_TONE: Record<NonNullable<AutomationErrorNoticeProps['blame']>, NoticeTone> = {
  member: 'warning',
  platform: 'unavailable',
  transient: 'error',
};

/**
 * A failure, with the next step.
 *
 * `blame` decides whether a retry control appears. §77: a platform gap must not
 * be presented as something the member did wrong, and a "Try again" button on
 * one is worse than useless — it invites somebody to keep pressing a thing that
 * will fail identically for ever.
 *
 * `role="alert"` outranks the notice's own `accessibilityRole` on both
 * platforms, so the failure is still announced as one.
 */
export function AutomationErrorNotice({
  message,
  hint,
  blame = 'transient',
  tone,
  onRetry,
  actions = [],
}: AutomationErrorNoticeProps) {
  const retry = onRetry && blame !== 'platform' ? [{ label: 'Try again', onPress: onRetry }] : [];

  return (
    <Notice
      tone={tone ?? BLAME_TONE[blame]}
      title={message}
      actions={[...retry, ...actions]}
      role="alert"
      testID="automation-error-notice"
    >
      {hint || null}
    </Notice>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// DEPENDENCY LIST — §34 · §55
// ═════════════════════════════════════════════════════════════════════════════

export interface DependencyListProps {
  dependencies: AutomationDependency[];
  onNavigate?: (route: string) => void;
  /** Hide the ones that are already fine, for a compact preview. */
  onlyProblems?: boolean;
}

/** Each state as a word that is read out before the label, so that the list can be followed without the icons. §62. */
const STATES: Record<AutomationDependency['state'], { word: string; icon: IconName; tone: IconTone }> = {
  met: { word: 'Ready', icon: 'checkmark-circle-outline', tone: 'success' },
  missing: { word: 'Needs your attention', icon: 'alert-circle-outline', tone: 'warning' },
  gap: { word: 'Coming later', icon: 'construct-outline', tone: 'muted' },
  leftOut: { word: 'Left out', icon: 'remove-circle-outline', tone: 'muted' },
};

/**
 * §55's check, rendered.
 *
 * The states are visually and textually distinct, and the distinction is the
 * point rather than a nicety: `missing` is a job for the member and `gap` is a
 * job for the platform, and a list that rendered them identically would tell
 * somebody they have four things to fix when three of them are not theirs.
 */
export function DependencyList({
  dependencies,
  onNavigate,
  onlyProblems = false,
}: DependencyListProps) {
  const { tokens } = useTheme();

  const items = onlyProblems
    ? dependencies.filter((dependency) => dependency.state !== 'met')
    : dependencies;

  if (items.length === 0) return null;

  return (
    <View testID="automation-dependency-list">
      {items.map((dependency, index) => {
        const { word: stateWord, icon, tone } = STATES[dependency.state];

        const open =
          dependency.actionRoute && onNavigate
            ? () => onNavigate(dependency.actionRoute!)
            : dependency.actionKey === 'phone.locationSwitch'
              ? openLocationSwitch
              : null;

        return (
          <View
            key={`${dependency.kind}-${dependency.label}-${index}`}
            className="flex-row items-start py-2.5"
          >
            <Icon name={icon} size="xs" tone={tone} style={{ marginTop: 1 }} />

            <View className="flex-1 ml-2.5">
              {/* The words are one stop, and the button is the next. An iPhone's screen
                  reader does not look inside a stop, so a button in it cannot be reached. */}
              <View
                accessible
                accessibilityRole="text"
                accessibilityLabel={`${stateWord}. ${dependency.label}. ${dependency.detail}`}
              >
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-xs font-bold leading-snug"
                >
                  {dependency.label}
                </Text>
                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-medium mt-0.5 leading-relaxed"
                >
                  {dependency.detail}
                </Text>
              </View>

              {/* A row's own step is neutral, not amber once per row (VI-060, Wave 3f).
                  One that opens a screen, or the phone's settings, has the faint chevron,
                  as a ListRow's; one that acts in place, switching a setting, has none. */}
              {dependency.actionLabel && open ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={dependency.actionLabel}
                  onPress={open}
                  className="mt-1.5 self-start flex-row items-center"
                >
                  <Text
                    style={{ color: tokens.color.text.secondary }}
                    className="text-[11px] font-bold"
                  >
                    {dependency.actionLabel}
                  </Text>
                  <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
                </Pressable>
              ) : null}

              {dependency.actionLabel && dependency.actionKey === 'presence.switchOn' ? (
                <UseMyLocationButton label={dependency.actionLabel} />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
