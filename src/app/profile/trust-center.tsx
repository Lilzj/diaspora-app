// ── Where this screen's data comes from, after Wave D-4 ──────────────────────
//
// All of it from `/api/v1/trust`. Before, all of it from the device:
// verification statuses and country standings from a seeded `store/trust.ts`,
// feature gates from `TrustEngine.getFeatureUnlockRequirements` computing
// against `GOVERNANCE_CONFIG`, and the "Internal Risk Index" from
// `TrustEngine.calculateRiskScore()` — a number this file invented and then
// displayed to the member under an "Admin view" label.
//
// **The risk panel is now conditional and almost nobody sees it.** The server
// omits `riskScore` and `riskLevel` unless the caller holds
// `trust:verification:review`, on the stated grounds that *"a number the client
// receives is a number the member can read"*. So the panel renders for staff and
// is absent otherwise, rather than showing everyone a fabricated 12/100.
//
// The store is still hydrated from the profile — `useTrustProfile` does it —
// because `lib/trustEngine.ts` reads it synchronously from four create screens
// that cannot call a hook. One source, one direction: server → store → engine.
//
// Since 14–15 Sep 2026 the four create screens — jobs, guides, homes and items —
// no longer consult the engine at all. Each asks what the service taking the
// post asks: a feature on the member's access decision, granted to verified
// accounts. The engine was asked about a hard-coded 'GB' and held thresholds no
// service checked, so it locked screens whose posts the API accepted. The
// server's own requirements for those four are now empty, and this screen shows
// them as unlocked.

import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListState } from '@/components/ListState';
import { Notice } from '@/components/Notice';
import { Button } from '@/components/Button';
import { StatusPill, type StatusTone } from '@/components/StatusPill';
import { Tabs } from '@/components/Tabs';
import { Icon, type IconName } from '@/components/Icon';
import { servedIconName } from '@/lib/platform/served-icon';
import { useFeatureRequirements, useMyVerifications, useTrustProfile, useTrustTimeline } from '@/hooks/trust';
import { useEmailIdentity } from '@/hooks/integrations';
import {
  isVerificationGranted,
  isVerificationInFlight,
  latestVerificationOfType,
  needsMemberAction,
} from '@/lib/api/trust-api';
import type { VerificationStatus } from '@/types/trust';
import { ACCOUNT_HEALTH_LABELS } from '@/types/trust';
import { TourSpotlight } from '@/components/explore/TourProvider';
import { RefusedCheck, refusedChecks } from '@/components/verification/RefusedCheck';
import { reviewerRequests } from '@/components/verification/ReviewerRequests';
import { REVIEWER_ASKS } from '@/components/verification/WhatIsMissingNotice';
import { useAuthStore } from '@/store/auth';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';

/**
 * The country the gates are measured against.
 *
 * It used to be the literal `'GB'`, in one place and passed to the server —
 * which was the improvement that made this fixable, and this is the fix.
 *
 * Hard-coded, every member's unlock requirements were computed against Britain.
 * A member in Toronto read British thresholds, was told which British
 * requirements they had not met, and saw a Country Experience timeline measured
 * somewhere they had never lived. On a screen whose entire subject is where
 * somebody lives, that was the one value it could not afford to invent.
 *
 * `residenceCountry` comes from `GET /auth/me` — `UserProfileResponse` marks it
 * required — and is mapped in `store/auth.ts`. Null while the profile is still
 * loading, which the hook accepts: an unscoped answer is a worse gate than none,
 * but it is a great deal better than a confidently wrong one.
 */
function useGateCountry(): string | null {
  const { user } = useAuthStore();

  return user?.residenceCountry ?? null;
}

/**
 * How a verification row reads, from its latest case. A case's state is a status; with no case yet
 * there is nothing to report, only something to do, so it has no tone and draws as a button.
 */
function rowState(status: VerificationStatus | null): { label: string; icon?: IconName; tone?: StatusTone } {
  if (isVerificationGranted(status)) return { label: 'Approved', icon: 'checkmark-circle', tone: 'positive' };
  if (isVerificationInFlight(status)) return { label: 'In review', tone: 'pending' };
  if (needsMemberAction(status)) return { label: 'Action needed', tone: 'warning' };
  return { label: 'Verify' };
}

export default function TrustCenterScreen() {
  const [activeTab, setActiveTab] = useState<'overview' | 'unlocks' | 'journey'>('overview');

  // `useTrustProfile` also hydrates `store/trust.ts` from the response, so
  // `lib/trustEngine.ts` — which cannot be a hook, because it is called from
  // submit handlers on four create screens — reads the same answer this screen
  // renders instead of its own seeded copy.
  const { profile, canSeeRisk, riskScore, riskLevel, isLoading, error, refresh } = useTrustProfile();
  // Each verification's latest case: tells "never started" from "in review".
  const { verifications, error: checksError, refresh: readChecksAgain } = useMyVerifications();
  const statusOf = (type: string): VerificationStatus | null =>
    latestVerificationOfType(verifications, type as never)?.status ?? null;
  const emailVerified = useEmailIdentity().email?.isVerified === true;
  const timeline = useTrustTimeline();
  const gateCountry = useGateCountry();
  const gates = useFeatureRequirements(gateCountry);

  const health = profile ? ACCOUNT_HEALTH_LABELS[profile.healthStatus.health] : null;
  const unlocks = gates.requirements;
  const countryHistory = profile?.experienceTimeline ?? [];

  /*
    Each status is two sets of classes: one for the container and one for its
    words. They used to be a single string on the container View, and React
    Native does not pass a text colour from a View down to the Text inside it —
    so the words fell back to the platform default, black. In light mode that
    hid as a plain black chip; in dark mode it was black on a near-black card,
    invisible (visual audit VI-077). The colour now goes on the Text, from the
    themed status tokens, and the fills stay on themed surfaces so nothing turns
    pastel in dark mode. `emerald-55`, `emerald-250` and `amber-250` were never
    Tailwind steps and painted nothing; `emerald-500` and `amber-500` were
    colours outside the palette.
  */
  const getHealthTone = (h: string): { box: string; text: string } => {
    switch (h) {
      case 'Excellent':
      case 'Good':
        return { box: 'bg-surface-muted border-success-default/30', text: 'text-success-default' };
      case 'Restricted':
        return { box: 'bg-surface-muted border-warning-default/30', text: 'text-warning-default' };
      case 'Suspended':
        return { box: 'bg-surface-muted border-error-default/30', text: 'text-error-default' };
      default:
        return { box: 'bg-surface-muted border-subtle', text: 'text-content-muted' };
    }
  };

  // The account's state in the one status vocabulary (Wave 2i): a review is pending, not a warning;
  // a request for more information and limited access need the member's attention.
  const getAccountStateTone = (state: string): StatusTone => {
    switch (state) {
      case 'DiasporaVerified':
        return 'positive';
      case 'DiasporaVerificationPending':
      case 'VerificationUnderReview':
        return 'pending';
      case 'LimitedAccess':
      case 'RequiresMoreInformation':
        return 'warning';
      case 'Suspended':
        return 'negative';
      default:
        return 'neutral';
    }
  };

  const getAccountStateLabel = (state: string) => {
    switch (state) {
      case 'DiasporaVerified': return 'Verified';
      case 'LimitedAccess': return 'Limited Access';
      case 'DiasporaVerificationPending': return 'Pending';
      case 'VerificationUnderReview': return 'Under Review';
      case 'RequiresMoreInformation': return 'More Info';
      case 'Suspended': return 'Suspended';
      default: return state;
    }
  };

  const { user } = useAuthStore();
  const accountState = user?.accountState || 'LimitedAccess';
  const isUnderReview = accountState === 'VerificationUnderReview' || accountState === 'DiasporaVerificationPending';
  const requests = reviewerRequests(verifications);
  // While it is the member's turn, the account's own state says the opposite.
  const standing: { tone?: StatusTone; label: string } =
    isUnderReview && requests.length > 0
      ? rowState('NeedMoreInfo')
      : { tone: getAccountStateTone(accountState), label: getAccountStateLabel(accountState) };

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader
        title="Trust Centre"
        showBack
        actions={[{ icon: 'book-outline', label: 'Community guidelines', onPress: () => router.push('/profile/community-guidelines') }]}
      />

      <ScrollEndScrollView className="flex-1" showsVerticalScrollIndicator={false} activeTab="profile">

        {/*
          A failed profile read is stated, not hidden behind stale-looking
          zeroes. Every number on this screen comes from that one call, so if it
          did not arrive there is nothing here to trust.
        */}
        {error !== null && (
          <Gutter className="bg-surface-muted border-b border-error-default/20 py-4">
            <Text className="text-xs font-bold text-error-default mb-0.5">
              We could not load your trust profile
            </Text>
            <Text className="text-xs text-content-tertiary">{error}</Text>
          </Gutter>
        )}


        {/* Account Safety / Community Access Status Banner */}
        <Gutter className="bg-surface-card py-6 border-b border-faint">
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-1 mr-3">
              <Text className="text-[11px] text-content-muted font-bold uppercase tracking-widest">Community Access Status</Text>
              <Text className="text-2xl font-bold text-content-primary tracking-tight mt-0.5">Diaspora verification</Text>
            </View>
            <StatusPill tone={standing.tone} label={standing.label} />
          </View>

          {/* What a reviewer asked for, whatever the account reads: the notice about it opens this page. */}
          {requests.map(({ id, name, words, form }) => (
            <Notice
              key={id}
              tone="warning"
              title={REVIEWER_ASKS}
              actions={[{ label: 'Open the form', accessibilityHint: name, onPress: () => router.push(form) }]}
              className="mb-2"
            >
              {`${name}: ${words}`}
            </Notice>
          ))}

          {/* A refusal, and why. Only the check says so: the account reads as if nothing had been sent (23 Dec 2026). */}
          {refusedChecks(verifications).map(({ check, form }) => (
            <RefusedCheck key={check.verificationId} check={check} form={form} className="mb-2" />
          ))}

          {/* Unread, every row below would offer to verify what may be in review, or refused. */}
          {checksError !== null && verifications.length === 0 && (
            <Notice
              tone="error"
              title="We could not load your verifications"
              actions={[{ label: 'Try again', onPress: readChecksAgain }]}
              className="mb-2"
            >
              {checksError}
            </Notice>
          )}

          {accountState === 'LimitedAccess' ? (
            <Card variant="inset" className="mb-2">
              <View className="flex-row items-center gap-1 mb-1">
                <Icon name="lock-closed-outline" size="xs" tone="warning" />
                <Text className="text-xs font-bold text-warning-default">Limited community access active</Text>
              </View>
              <Text className="text-xs text-content-tertiary">
                Verify your identity and country residency to unlock providers, jobs, housing, and messaging.
              </Text>
            </Card>
          ) : isUnderReview ? (
            requests.length === 0 && (
              <Notice tone="info" icon="hourglass-outline" title="Verification under compliance review" className="mb-2">
                Our safety agents are manually checking your uploaded documents. Check back soon.
              </Notice>
            )
          ) : (
            <Text className="text-xs text-content-muted leading-relaxed mb-2">
              Your account has full verified community access. Thank you for maintaining trust.
            </Text>
          )}

          {/*
            The risk index, when the server sent one.

            It is staff-only: `GET /trust/profile` omits `riskScore` and
            `riskLevel` unless the caller holds `trust:verification:review`. For
            an ordinary member this block does not render at all, which is the
            correction — the previous version computed a score on the device and
            showed it to everyone.
          */}
          {canSeeRisk && riskLevel !== null && riskScore !== null && (
            <Card
              variant="inset"
              padding="sm"
              className="flex-row justify-between items-center mt-2"
            >
              <View className="flex-row items-center gap-1">
                <Icon name="shield-checkmark-outline" size="xs" tone="muted" />
                <Text className="text-[11px] font-bold text-content-muted uppercase">Internal Risk Index (Admin view)</Text>
              </View>
              <Text className={`text-xs font-bold ${riskLevel === 'Low' ? 'text-success-default' : riskLevel === 'Medium' ? 'text-warning-default' : 'text-error-default'}`}>
                {riskLevel} ({riskScore}/100)
              </Text>
            </Card>
          )}

          {/* Account health, which the server does send to the member. */}
          {health !== null && (
            <View className={`border rounded-2xl p-3 flex-row justify-between items-center mt-2 ${getHealthTone(profile?.healthStatus.health ?? '').box}`}>
              <Text className="text-[11px] font-bold uppercase text-content-muted">Account health</Text>
              <Text className={`text-xs font-bold uppercase ${getHealthTone(profile?.healthStatus.health ?? '').text}`}>{health}</Text>
            </View>
          )}
        </Gutter>

        {/* Tab Selector */}
        <Tabs
          tabs={[
            { value: 'overview', label: 'Verifications' },
            { value: 'unlocks', label: 'Feature gates' },
            { value: 'journey', label: 'Trust journey' },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          className="bg-surface-card"
        />

        <Gutter className="py-6">
          
          {/* Tab 1: Verifications Overview */}
          {activeTab === 'overview' && (
            <View className="gap-6">
              
              {/* Layered Verifications Checklist */}
              <TourSpotlight spotlightKey="trust_status_card">
              <Card padding="lg">
                <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-4">Verification Ranks</Text>
                
                <View className="gap-4">
                  {/* One state per row, from the member's own cases (20 Oct 2026):
                      the row said "Verify" and opened an empty form while a
                      submitted residency case sat in review. Government ID is
                      not offered: nothing on the platform depends on it. Whoever
                      sent one, from the creator application, has a row for it,
                      because every notice about a check opens this page. */}
                  {([
                    { id: 'Phone', label: 'Phone number', desc: 'Secure sign-in and account recovery', icon: 'phone-portrait-outline', route: '/verification/phone', status: statusOf('Phone') },
                    { id: 'Diaspora', label: 'Diaspora verification', desc: 'Your nationality and where you live — unlocks publishing jobs, homes, listings and guides', icon: 'shield-checkmark-outline', route: '/verification/diaspora', status: statusOf('Diaspora') },
                    { id: 'Country', label: 'Country residency', desc: 'Proof of where you live now — Verified resident badge, local posts for that country, and your confirmations count as a resident’s', icon: 'home-outline', route: '/verification/country', status: statusOf('Country') },
                    ...(statusOf('Identity')
                      ? [{ id: 'Identity', label: 'Identity verification', desc: 'Checked against your government document', icon: 'id-card-outline', route: '/verification/identity', status: statusOf('Identity') } as const]
                      : []),
                    { id: 'Email', label: 'Email address', desc: 'The address you confirmed when you registered', icon: 'mail-outline', route: '/settings/integrations/email', status: (emailVerified ? 'Approved' : statusOf('Email')) as VerificationStatus | null },
                  ] as const).map((v) => {
                    const state = rowState(v.status);
                    const open = () => router.push(v.route as never);
                    return (
                      <View key={v.id} className="flex-row items-center justify-between border-b border-faint pb-3 last:border-b-0 last:pb-0">
                        <View className="flex-row items-center flex-1 mr-4">
                          <Icon name={v.icon} size="md" tone="primary" style={{ marginRight: 12 }} />
                          <View className="flex-1">
                            <Text className="text-sm font-bold text-content-primary">{v.label}</Text>
                            <Text className="text-[11px] text-content-muted mt-0.5">{v.desc}</Text>
                          </View>
                        </View>

                        {state.tone ? (
                          <TouchableOpacity
                            onPress={open}
                            accessibilityRole="button"
                            accessibilityLabel={`${v.label}: ${state.label}`}
                          >
                            <StatusPill tone={state.tone} label={state.label} icon={state.icon} accessible={false} />
                          </TouchableOpacity>
                        ) : (
                          <Button
                            label={state.label}
                            onPress={open}
                            accessibilityLabel={`${v.label}: ${state.label}`}
                            variant="outline"
                            size="sm"
                            fullWidth={false}
                          />
                        )}
                      </View>
                    );
                  })}
                </View>
              </Card>
              </TourSpotlight>

              {/* Country timelines and reputation details */}
              <TourSpotlight spotlightKey="trust_reputation_tiers">
              <Card padding="lg">
                <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-4">Country Experience timeline</Text>
                
                <ListState
                  loading={isLoading && countryHistory.length === 0}
                  loadingLabel="Loading your country history…"
                  error={
                    error !== null && countryHistory.length === 0
                      ? { title: 'Your country history could not be loaded', message: error }
                      : null
                  }
                  onRetry={refresh}
                  isEmpty={countryHistory.length === 0}
                  empty={{
                    icon: 'earth-outline',
                    title: 'No verified country history yet.',
                    message: 'Verify your residency to start one.',
                  }}
                >
                  <View className="gap-4">
                    {countryHistory.map((c) => {
                      const rep = profile?.countryReputations.find(r => r.countryCode === c.countryCode);
                      // No fallback star rating. `stars` used to default to 3 for
                      // a country with no standing, which drew three filled stars
                      // beside "0 pts".
                      const stars = rep ? rep.stars : 0;
                      return (
                        <View key={c.countryCode} className="border-b border-faint pb-3 last:border-b-0 last:pb-0">
                          <View className="flex-row justify-between items-start">
                            <View className="flex-row items-center">
                              <Text className="text-xl mr-3">{c.flag}</Text>
                              <View>
                                <Text className="text-sm font-bold text-content-primary">{c.countryName}</Text>
                                <Text className="text-[11px] text-content-muted mt-0.5">
                                  {c.startYear} – {c.endYear || 'present'} · {c.role}
                                </Text>
                              </View>
                            </View>

                            <View className="items-end">
                              {/* Reputation, not money: ink, as the Reputation screen draws XP. Amber is
                                  for the one primary action and progress (OD-2). */}
                              <Text className="text-xs font-bold text-content-primary">{rep ? `${rep.points} ${countNoun(rep.points, 'pt')}` : '0 pts'}</Text>
                              <View className="flex-row mt-0.5" accessible={stars > 0} accessibilityLabel={`${stars} stars`}>
                                {Array.from({ length: stars }, (_, i) => (
                                  <Icon key={i} name="star" size="xs" tone="primary" />
                                ))}
                              </View>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </ListState>

                {/*
                  The timeline above is Trust's answer — the countries a reviewer
                  confirmed. The screen behind this link is the member's own, and
                  the only place in the app they can say they have left one.
                  Without it a member who moved stayed a current resident of the
                  country they left, for ever.
                */}
                {/* An "open" link: neutral, with ListRow's faint chevron (VI-038). */}
                <TouchableOpacity
                  onPress={() => router.push('/profile/residence')}
                  className="mt-4 pt-4 border-t border-faint flex-row items-center"
                  accessibilityRole="button"
                >
                  <Text className="text-xs font-bold text-content-secondary flex-1">
                    Moved country? Update where you live
                  </Text>
                  <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 8 }} />
                </TouchableOpacity>
              </Card>
              </TourSpotlight>

            </View>
          )}

          {/* Tab 2: Feature Unlocks */}
          {activeTab === 'unlocks' && (
            <View className="gap-4">
              <ListState
                loading={gates.isLoading && unlocks.length === 0}
                loadingLabel="Loading your feature gates"
                error={
                  gates.error !== null && unlocks.length === 0
                    ? { title: 'Feature gates unavailable', message: gates.error }
                    : null
                }
                onRetry={gates.refresh}
              >
                {unlocks.map((f) => (
                  <Card padding="lg" key={f.featureId}>
                    <View className="flex-row justify-between items-center mb-3">
                      <Text className="text-sm font-bold text-content-primary">{f.name}</Text>
                      <StatusPill
                        tone={f.isUnlocked ? 'positive' : 'neutral'}
                        label={f.isUnlocked ? 'Unlocked' : 'Locked'}
                        icon={f.isUnlocked ? 'checkmark-circle' : 'lock-closed-outline'}
                        className="self-center"
                      />
                    </View>

                    {/* Requirements List */}
                    <View className="space-y-2 mt-2">
                      {f.requirements.map((r, idx) => (
                        <View key={idx} className="flex-row justify-between items-center py-1.5 border-t border-faint">
                          <View className="flex-row items-center gap-1">
                            <Icon name={r.isMet ? 'checkmark-circle' : 'close-circle'} size="xs" tone={r.isMet ? 'success' : 'error'} />
                            <Text className="text-xs text-content-tertiary font-medium">{r.description}</Text>
                          </View>
                          <Text className="text-[11px] font-bold text-content-muted">{r.currentProgress}</Text>
                        </View>
                      ))}
                    </View>
                  </Card>
                ))}
              </ListState>
            </View>
          )}

          {/* Tab 3: Visual Trust Journey */}
          {activeTab === 'journey' && (
            <Card padding="lg">
              <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-6">Your diaspora progress timeline</Text>

              <ListState
                loading={timeline.isLoading}
                loadingLabel="Loading your trust journey"
                error={
                  timeline.error !== null && timeline.events.length === 0
                    ? { title: 'Your trust journey could not be loaded', message: timeline.error }
                    : null
                }
                onRetry={timeline.refresh}
                isEmpty={timeline.isEmpty}
                empty={{ icon: 'trail-sign-outline', title: 'Your trust journey starts with your first verification.' }}
              >
                <View className="pl-4 border-l-2 border-subtle space-y-8 relative">
                  {timeline.events.map((evt) => (
                    <View key={evt.eventId} className="relative mb-6">
                      {/* Event Circle Anchor */}
                      {/* Neutral: a timeline marker is not progress or an action (OD-2). The ring
                          is the card's colour, so it is not a white ring in dark mode. */}
                      <View className="absolute -left-[27px] top-0 w-4 h-4 rounded-full bg-line border-2 border-surface-card items-center justify-center shadow-card" />

                      <View className="flex-row items-center gap-1.5 mb-1">
                        <Icon name={servedIconName(evt.icon, 'shield-checkmark-outline')} size="xs" tone="secondary" />
                        <Text className="text-xs font-bold text-content-primary">{evt.label}</Text>
                        {/*
                          An ISO instant, not the date string the seeded store
                          held. Sliced rather than formatted so a timezone library
                          is not dragged into this screen for one line.
                        */}
                        <Text className="text-[11px] text-content-muted font-bold ml-auto">
                          {evt.timestamp.slice(0, 10)}
                        </Text>
                      </View>
                      {evt.description !== null && evt.description !== undefined && (
                        <Text className="text-xs text-content-muted leading-relaxed pl-1">{evt.description}</Text>
                      )}
                    </View>
                  ))}
                </View>
              </ListState>
            </Card>
          )}

          {/*
            The "Governance Controls" card stood here — privacy, trusted
            devices, the security audit log and appeals. All four are in
            Settings now.

            Nothing replaces it. A card whose only purpose was to say "that
            moved" is a redirect rendered as content: it takes a full section of
            a screen to tell the member about a screen they were not looking
            for. The Trust Centre states what Diaspora has verified about you,
            and stops there.

            The tour's `trust_privacy_toggles` step moved with it, to the
            governance section this page still owns.
          */}
        </Gutter>

      </ScrollEndScrollView>
    </View>
  );
}
