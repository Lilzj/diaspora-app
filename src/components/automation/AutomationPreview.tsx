// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Preview and simulation result (Frontend Phase 18, §34 · §35)
//
// What a member sees before they switch something on, and what they see when
// they test it.
//
// ── §34's list, and the two entries that carry the weight ────────────────────
//
// §34 asks the preview to show trigger, conditions, actions, target audience,
// required permissions, connected integrations, expected behaviour, potential
// limitations and backend support status. Seven of those nine are
// straightforward. Two are not:
//
//   **Target audience.** Shown as a count and a sentence, with its provenance,
//   and never as a list. §50 — an audience preview that named members would be
//   an enumeration tool for a community, reachable by anybody who can open the
//   builder. Where the server has not answered, this says the audience is not
//   known rather than showing a number the client guessed.
//
//   **Backend support status.** §34 asks for the words "Frontend configured —
//   backend automation capability pending" when an automation depends on a gap.
//   `<BackendGapBanner>` is that sentence, phrased for a member rather than for
//   a reviewer: it has to say two things at once — that they have finished, and
//   that nothing will happen yet — and those pull in opposite directions.
//
// ── §35, and why the simulation result is a different component ──────────────
//
// It would have been less code to render a simulation with the run components
// and a flag. It is exactly what §57 forbids: a simulated result that differs
// from a real one only by a boolean is one that looks identical in a
// screenshot, a log and a component test. So `<SimulationResult>` has its own
// heading, its own framing, and a "would have" column that a real run does not
// have — different at a glance, deliberately.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/design-system';
import { SIMULATION_HEADING } from '@/lib/automation/simulation';
import type { AutomationPreview, AutomationSimulation } from '@/types/automation';
import { DependencyList, SimulationMarker, SupportBadge, type DependencyListProps } from './AutomationNotices';
import { Card } from '@/components/Card';
import { Notice, NoticeText } from '@/components/Notice';

// ═════════════════════════════════════════════════════════════════════════════
// SECTION — the WHEN / IF / THEN blocks
// ═════════════════════════════════════════════════════════════════════════════

interface RuleSectionProps {
  keyword: string;
  lines: string[];
  emptyText?: string;
}

/**
 * One third of §7's WHEN / IF / THEN.
 *
 * The keyword is rendered as a label rather than as part of the sentence so the
 * three blocks scan as a structure — which is what makes a rule readable
 * without anybody having to explain that a rule has three parts.
 */
function RuleSection({ keyword, lines, emptyText }: RuleSectionProps) {
  const { tokens } = useTheme();

  if (lines.length === 0 && !emptyText) return null;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={
        lines.length > 0 ? `${keyword}: ${lines.join(', ')}` : `${keyword}: ${emptyText}`
      }
      className="mb-3"
    >
      {/* Neutral, like "What this does" above it: the keywords were amber (Wave 3f). */}
      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-bold uppercase tracking-widest mb-1"
      >
        {keyword}
      </Text>

      {lines.length > 0 ? (
        lines.map((line, index) => (
          <Text
            key={`${line}-${index}`}
            style={{ color: tokens.color.text.primary }}
            className="text-[13px] font-bold leading-relaxed"
          >
            {line}
          </Text>
        ))
      ) : (
        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[13px] font-semibold leading-relaxed"
        >
          {emptyText}
        </Text>
      )}
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// BACKEND GAP BANNER — §34's required wording
// ═════════════════════════════════════════════════════════════════════════════

export interface BackendGapBannerProps {
  gapIds: string[];
}

/**
 * §34: *"If the automation relies on a Backend Gap: clearly indicate 'Frontend
 * configured — backend automation capability pending.'"*
 *
 * Said in the member's language, because the brief's phrasing is written for a
 * reviewer. The gap ids stay in the register, never on a member's screen
 * (VI-069).
 *
 * Shown in the builder before anything is saved, and on the page of an
 * automation that has been, so it claims neither. It said "it is saved" over an
 * unsaved draft on the device on 11 Sep 2026.
 */
export function BackendGapBanner({ gapIds }: BackendGapBannerProps) {
  if (gapIds.length === 0) return null;

  return (
    <Notice
      tone="unavailable"
      title="Waiting on Diaspora"
      className="mb-3"
      accessibilityLabel={
        'Waiting on Diaspora. Diaspora cannot run this automatically yet, and it is not something you need to fix.'
      }
      testID="automation-backend-gap-banner"
    >
      Diaspora cannot run this automatically yet — that part is still being built. Nothing will
      happen until it is ready, and it is not something you need to fix.
    </Notice>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// AUDIENCE — §34 · §50
// ═════════════════════════════════════════════════════════════════════════════

export interface AudienceCardProps {
  audience: AutomationPreview['audience'];
}

/**
 * Who this reaches.
 *
 * A count and a sentence. §50: never a list, and never a client-side figure
 * presented as the platform's. When the server has not answered, this says so
 * rather than showing nothing — an absent audience block would read as "only
 * you", which for a community automation is the most dangerous possible
 * misreading.
 *
 * The server's sentence is the answer, with or without a number: below ten
 * people it says that there are few and keeps the number back.
 */
export function AudienceCard({ audience }: AudienceCardProps) {
  const { tokens } = useTheme();

  const unknown = audience?.provenance !== 'server';

  return (
    <Card
      variant="inset"
      className="mb-3"
      accessible
      accessibilityRole="text"
      accessibilityLabel={
        unknown
          ? 'Who this reaches is not known yet. It will only go to people who are eligible.'
          : `This reaches ${audience.description}`
      }
      testID="automation-audience-card"
    >
      <View className="flex-row items-center mb-1.5">
        <Icon name="people-outline" size="xs" tone="secondary" />
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-bold uppercase tracking-widest ml-1.5"
        >
          Who this reaches
        </Text>
      </View>

      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-[13px] font-bold leading-relaxed"
      >
        {unknown ? 'Not known yet' : audience.description}
      </Text>

      {unknown ? (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-medium mt-1 leading-relaxed"
        >
          Diaspora cannot work out how many people this would reach yet. It will only ever go to
          people who are eligible and who have not turned these notifications off.
        </Text>
      ) : null}

      {audience && audience.serverSideFilters.length > 0 ? (
        <View className="mt-2.5">
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold uppercase tracking-widest mb-1"
          >
            Diaspora also leaves out
          </Text>
          {audience.serverSideFilters.map((filter) => (
            <Text
              key={filter}
              style={{ color: tokens.color.text.secondary }}
              className="text-[11px] font-medium leading-relaxed"
            >
              · {filter}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// THE PREVIEW — §34
// ═════════════════════════════════════════════════════════════════════════════

export interface AutomationPreviewCardProps {
  preview: AutomationPreview;
  onNavigate?: (route: string) => void;
  /** A dependency's in-place action, such as switching presence on. */
  onAction?: DependencyListProps['onAction'];
  /** Hides the audience block for a self-only automation. */
  showAudience?: boolean;
  /** A saved automation, which whoever is reading need not have made. */
  saved?: boolean;
}

export function AutomationPreviewCard({
  preview,
  onNavigate,
  onAction,
  showAudience = true,
  saved = false,
}: AutomationPreviewCardProps) {
  const { tokens } = useTheme();
  // Null where there is nothing more to come, and then its badge and who it reaches go too.
  const outlook = preview.expectedBehaviour;

  return (
    <View testID="automation-preview">
      <Card className="mb-3">
        <View className="flex-row items-center justify-between mb-3">
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold uppercase tracking-widest"
          >
            What this does
          </Text>
          {outlook ? <SupportBadge support={preview.support} compact /> : null}
        </View>

        <RuleSection keyword="When" lines={[preview.triggerSummary]} />
        <RuleSection
          keyword="If"
          lines={preview.conditionSummaries}
          emptyText={saved ? 'Always — it has no conditions.' : 'Always — you have not added any conditions.'}
        />
        <RuleSection
          keyword="Then"
          lines={preview.actionSummaries}
          emptyText="Nothing yet — choose what should happen."
        />

        {preview.scheduleSummary ? (
          <View className="pt-1">
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-bold uppercase tracking-widest mb-1"
            >
              When it runs
            </Text>
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-[13px] font-bold leading-relaxed"
            >
              {preview.scheduleSummary}
            </Text>
            {preview.timezoneSummary ? (
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[11px] font-semibold mt-0.5"
              >
                {preview.timezoneSummary}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Card>

      {outlook ? <Notice className="mb-3">{outlook}</Notice> : null}

      {outlook && showAudience ? <AudienceCard audience={preview.audience} /> : null}

      <BackendGapBanner gapIds={preview.gapIds} />

      {preview.dependencies.length > 0 ? (
        <Card>
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold uppercase tracking-widest mb-1"
          >
            What this needs
          </Text>
          <DependencyList dependencies={preview.dependencies} onNavigate={onNavigate} onAction={onAction} />
        </Card>
      ) : null}
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SIMULATION RESULT — §35 · §57
// ═════════════════════════════════════════════════════════════════════════════

export interface SimulationResultProps {
  simulation: AutomationSimulation;
}

/**
 * §35's test result.
 *
 * Framed so nobody could mistake it for a real run — see the file header. The
 * heading says "test", the marker is at the top, and the disclaimer names the
 * four things that did not happen in the words §35 uses.
 */
export function SimulationResult({ simulation }: SimulationResultProps) {
  const { tokens } = useTheme();

  return (
    <View testID="automation-simulation-result">
      {/* `role` outranks the notice's own `accessibilityRole`: the result is still announced as a heading. */}
      <Notice
        title={SIMULATION_HEADING}
        role="heading"
        accessibilityLabel={`${SIMULATION_HEADING}. ${simulation.disclaimer}`}
        className="mb-3"
      >
        <View className="flex-row mb-2">
          <SimulationMarker subject="This run" />
        </View>
        <NoticeText>{simulation.disclaimer}</NoticeText>
      </Notice>

      {simulation.run.conditionOutcomes.length > 0 ? (
        <Card className="mb-3">
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold uppercase tracking-widest mb-2"
          >
            Your conditions
          </Text>

          {simulation.run.conditionOutcomes.map((outcome) => (
            <View
              key={outcome.conditionId}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${outcome.label}. ${outcome.explanation}`}
              className="py-2"
            >
              <Text
                style={{ color: tokens.color.text.primary }}
                className="text-xs font-bold leading-snug"
              >
                {outcome.label}
              </Text>
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[11px] font-medium mt-0.5 leading-relaxed"
              >
                {outcome.explanation}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {simulation.wouldHaveDone.length > 0 ? (
        <Card>
          {/* "Would have" rather than "did". The tense is the guarantee. */}
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold uppercase tracking-widest mb-2"
          >
            What would have happened
          </Text>

          {simulation.wouldHaveDone.map((entry, index) => (
            <View
              key={`${entry.actionKey}-${index}`}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${entry.label}. ${entry.reason}`}
              className="flex-row items-start py-2"
            >
              <Icon name="ellipse-outline" size="xs" tone="muted" style={{ marginTop: 2 }} />
              <View className="flex-1 ml-2.5">
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-xs font-bold leading-snug"
                >
                  {entry.label}
                </Text>
                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-medium mt-0.5 leading-relaxed"
                >
                  {entry.reason}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}
