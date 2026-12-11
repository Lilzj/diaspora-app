// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Creator gap markers (Frontend Phase 7)
//
// The second of the three mechanisms in `config/creator-gaps.ts`: a visible
// marker on every surface with no backend behind it.
//
// It says two different things depending on the build, and both are true:
//
//   In development, it says the surface is a preview with no backend behind
//   it, so a reviewer opening the grants screen knows within a second that
//   nothing there is real. The gap's code and the contract it is missing are
//   the register's (`/creator/gaps`), not the member's screen's (VI-069).
//
//   In a release build, gap features are unreachable — the API layer refuses
//   before a request is made — so the notice becomes an honest "not available
//   yet" rather than a lie about a preview.
//
// A third component exists here that Phases 5 and 6 did not need:
// `<PartiallyRealNotice>`. The creator economy has two genuinely hybrid
// surfaces — the revenue dashboard reads a real B15 balance and simulates the
// attribution, and sponsored content shows real B15 placements with a simulated
// approval state. Marking either of those wholesale would be wrong in both
// directions, so the hybrid notice names which half is which.
//
// Deliberately not a wrapper around Phase 5's `<GapNotice>` or Phase 6's
// `<MonetizationGapNotice>`: each looks its gaps up in its own register, and
// passing a creator gap key into either returns null and renders nothing.
// Same visual language, separate registers.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { CREATOR_GAPS, areCreatorGapsEnabled } from '@/config/creator-gaps';
import { Icon } from '@/components/Icon';
import { Notice, NoticeText } from '@/components/Notice';

export interface CreatorGapNoticeProps {
  /** A key from `CREATOR_GAPS`. An unknown key renders nothing. */
  gapKey: string;
  compact?: boolean;
  /** Overrides the default sentence where a screen has a more specific one. */
  detail?: string;
}

export function CreatorGapNotice({ gapKey, compact = false, detail }: CreatorGapNoticeProps) {
  const gap = CREATOR_GAPS[gapKey];
  const isDev = areCreatorGapsEnabled();

  if (!gap) return null;

  // The capability shipped. The register keeps the entry as the historical
  // record; the member does not need to be told about a hole that is filled.
  if (gap.backendStatus === 'connected') return null;


  const body = isDev
    ? (detail ??
      `${gap.title} has no backend behind it yet. This runs on simulated data so the flow can be reviewed and tested — nothing here moves real money, awards real points or reaches real people.`)
    : `${gap.title} is not something Diaspora can do yet. We will let you know when it arrives.`;

  return (
    <Notice
      tone="unavailable"
      title={isDev ? 'Preview · not connected' : 'Not available yet'}
      compact={compact}
      accessibilityLabel={
        isDev ? `Development preview. ${gap.title} is not supported by the Diaspora backend yet. ${body}` : body
      }
    >
      {body}
    </Notice>
  );
}

/**
 * The marker for a surface that is genuinely half real.
 *
 * Takes both halves in words rather than a gap key, because the whole point is
 * that one sentence is not enough. The revenue dashboard says "your balance is
 * real; where it came from is not", and a member reading that knows exactly how
 * much to trust each figure on the screen.
 */
export function PartiallyRealNotice({
  gapKey,
  realPart,
  simulatedPart,
}: {
  gapKey: string;
  realPart: string;
  simulatedPart: string;
}) {
  const gap = CREATOR_GAPS[gapKey];
  const isDev = areCreatorGapsEnabled();

  if (!isDev || !gap) return null;
  // Nothing is simulated once every declared endpoint is served, so a
  // "partly real" notice would be describing a split that no longer exists.
  if (gap?.backendStatus === 'connected') return null;


  // Part of it works, so it is information, not a missing feature. The gap's code stays in the
  // register (`/creator/gaps`), not on the member's screen (VI-069).
  return (
    <Notice
      tone="info"
      title="Partly connected"
      accessibilityLabel={`Partly connected. Real: ${realPart}. Simulated: ${simulatedPart}.`}
    >
      <NoticeText>Real: {realPart}</NoticeText>
      <NoticeText className="mt-1">Simulated: {simulatedPart}</NoticeText>
    </Notice>
  );
}

/**
 * The inline version, for a single figure inside an otherwise real screen.
 *
 * A revenue screen is mostly real — the balance, the transactions, what was
 * paid — with one simulated column. A full notice above the whole screen would
 * mark the real parts as fake; this marks only the figure.
 */
export function SimulatedFigure({ label = 'Simulated' }: { label?: string }) {
  const { tokens } = useTheme();
  if (!areCreatorGapsEnabled()) return null;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}. This figure is not from the Diaspora backend.`}
      style={{ backgroundColor: tokens.color.warning.surface }}
      className="flex-row items-center self-start rounded-full px-2 py-0.5"
    >
      <Icon name="flask-outline" size="xs" tone="warning" />
      <Text
        style={{ color: tokens.color.warning.default }}
        className="text-[11px] font-bold uppercase tracking-widest ml-1"
      >
        {label}
      </Text>
    </View>
  );
}

/**
 * What a release build shows where a gap-backed screen would have been.
 *
 * Not an error, and not a spinner that never resolves. A member on a production
 * binary gets a clear statement that the capability does not exist yet, which
 * is the honest thing and also the thing that does not generate a support
 * ticket.
 */
export function CreatorGapUnavailable({ gapKey }: { gapKey: string }) {
  const { tokens } = useTheme();
  const gap = CREATOR_GAPS[gapKey];
  // A capability the backend serves is not a gap, whatever the build flag
  // says. Without this a release build draws a dead end over a working
  // screen — which is what the Community Life hub did for `membershipCatalogue`
  // while `/communities/memberships/discover` answered 200.
  if (gap?.backendStatus === 'connected') return null;


  return (
    <View className="flex-1 items-center justify-center px-8 py-16">
      <View
        style={{ backgroundColor: tokens.color.surface.elevated }}
        className="w-16 h-16 rounded-full items-center justify-center mb-4"
      >
        <Icon name="construct-outline" size="lg" tone="muted" />
      </View>

      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-base font-bold tracking-tight text-center"
        accessibilityRole="header"
      >
        {gap?.title ?? 'Not available yet'}
      </Text>

      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-xs font-semibold text-center mt-2 leading-relaxed"
      >
        Diaspora cannot do this yet. We will let you know as soon as it arrives.
      </Text>
    </View>
  );
}
