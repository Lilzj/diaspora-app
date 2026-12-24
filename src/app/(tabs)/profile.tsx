import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuthStore } from '@/store/auth';
import { grantsCommunityAccess } from '@/lib/domain/access-state';
import { useMyReputation } from '@/hooks/trust';
import { Avatar } from '@/components/Avatar';
import { ReputationBadge } from '@/components/ReputationBadge';
import { StatusPill } from '@/components/StatusPill';
import { useExploreStore } from '@/store/explore';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Icon } from '@/components/Icon';
import { Gutter } from '@/components/layout/gutter';
import { useNotification } from '@/providers/notification-provider';
import { countNoun } from '@/lib/domain/value-words';

export default function ProfileScreen() {
  const { user, signOut } = useAuthStore();
  const { showAlert } = useNotification();

  /**
   * Whether the platform actually considers this member verified.
   *
   * `grantsCommunityAccess` is the predicate the rest of the app already uses,
   * so the badge cannot disagree with what `FeatureGate` opens. Writing a fresh
   * comparison here is how two screens end up with two definitions of the same
   * word.
   *
   * The badge above was hardcoded, so it appeared for everybody, including
   * members the platform had not verified at all.
   */
  const isVerifiedMember = user ? grantsCommunityAccess(user.accountState) : false;
  // The shared cache, so opening the reputation screen from here costs no
  // second request. This tab used to fill a store of its own (FE-11).
  const { reputation } = useMyReputation();
  const insets = useSafeAreaInsets();

  // Explore state progress
  const completedTutorials = useExploreStore((state) => state.completedTutorials);
  const totalTutorials = 10;

  useEffect(() => {
    void useExploreStore.getState().loadPersistedState(); // Load state
  }, []);

  return (
    <View className="flex-1 bg-surface-background">
      {/* Remediation Wave A: `signOut` now invalidates the server session
          before it clears the local one, so it is awaited. Navigating first
          would unmount this screen mid-request.

          It asks first (VI-039, owner's decision 17 Dec 2026). One tap at the
          top of the screen signed the member out, and signing back in takes
          the email and the password. Logging out loses nothing, so the answer
          is the dialog's one amber action, not a red one. */}
      <ScreenHeader
        variant="large"
        title="My profile"
        showBack={false}
        textAction={{
          label: 'Log out',
          onPress: () =>
            showAlert({
              type: 'question',
              title: 'Log out of Diaspora?',
              message: 'You will need your email and password to sign in again.',
              buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Log out',
                  onPress: async () => {
                    await signOut();
                    router.replace('/(auth)/login');
                  },
                },
              ],
            }),
        }}
      />

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {/* Core Identity Panel */}
        <Gutter className="bg-surface-card py-6 border-b border-faint items-center">
          {/* ── Three invented values, on the screen that says who you are ──
            *
            * This block read:
            *
            *     user?.fullName || 'Amara Kone'
            *     ✓ VERIFIED                      (hardcoded, unconditional)
            *     user?.email || 'amara@diaspora.com'
            *
            * `GET /auth/me` serves `fullName`, `email`, `accessState` and
            * `isPhoneVerified`. It answered `email: null` for every seeded
            * member, so **every member with no email saw amara@diaspora.com as
            * their own address** — a stranger's, on their identity screen. The
            * name fell back the same way.
            *
            * The badge was worse: it was not a fallback at all. It rendered for
            * anyone, verified or not, which is a trust claim the platform never
            * made about them. It now reads the access state the platform
            * actually returns, and says nothing when that state is not verified
            * rather than guessing at a friendlier word. */}
          <Avatar uri={user?.avatarUrl} name={user?.fullName ?? 'Member'} size={84} />

          <View className="flex-row items-center mt-3.5">
            <Text className="text-xl font-bold text-content-primary mr-2">
              {user?.fullName ?? 'Your profile'}
            </Text>
            {isVerifiedMember ? (
              <StatusPill tone="positive" label="Verified" icon="checkmark-circle" className="self-center" />
            ) : null}
          </View>

          {/* Absence is rendered as absence. A member who has not given an email
            * address has none, and the phone number is what they signed up with
            * — so that is what identifies them here. */}
          <Text className="text-xs text-content-muted font-semibold mb-3">
            {user?.email ?? user?.phone ?? ''}
          </Text>

          {/* Reputation Badge */}
          {reputation && (
            <TouchableOpacity
              onPress={() => router.push('/profile/reputation')}
              className="bg-surface-background px-4 py-2.5 rounded-full flex-row items-center border border-subtle mb-6"
            >
              <ReputationBadge level={reputation.level} />
              {/* An "open" link is neutral with the faint chevron, as every ListRow below it
                  is. It was amber with a text arrow: one action in a fourth colour (VI-038). */}
              <Text className="text-[11px] text-content-secondary font-bold ml-2 border-l border-subtle pl-2">
                REPUTATION DASHBOARD
              </Text>
              <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          )}

          <ListGroup className="w-full mt-2">
            {/* Profile Card — first, and first for a reason.

                This is where the profile icon that used to sit top-right on
                `/creator` went. It opened the creator profile, which is a
                *profile*, from a screen about your work — a second front door to
                something this tab owns. The header there now carries the
                content-health badge instead, which is the one genuinely urgent
                thing on that screen.

                Above Wallet because it is the identity everything below belongs
                to. */}
            <ListRow
              icon="person-outline"
              title="Profile"
              subtitle="Your public page, about and badges"
              onPress={() => router.push('/creator/profile')}
              accessibilityLabel="Profile. Your public page, your about section and your badges."
            />

            {/* Purchases & tenancies.
                Placed beside Wallet because it answers the neighbouring question:
                the wallet says what a member spent, this says what they got.

                It exists at all because `GET /marketplace/reservations` and
                `GET /housing/reservations` had served a member's own transactions
                since those modules shipped and **no screen called either** — so
                somebody could buy something or move into a property and find no
                record of it in the app. It is also the only honest home for "rate
                this": both review routes gate on a completed transaction, so the
                control belongs beside the transaction. */}
            <ListRow
              icon="receipt-outline"
              title="Purchases & tenancies"
              subtitle="What you bought, where you rent, and rating them"
              onPress={() => router.push('/my-transactions')}
              accessibilityLabel="Purchases and tenancies. What you have bought and where you rent."
            />

            {/* Wallet Card — B15's financial surface. Placed above Creator Studio
                because money is the thing people come looking for, and because
                B13's billing notifications deep-link to /wallet, which has to be
                reachable without one. */}
            <ListRow
              icon="wallet-outline"
              title="Wallet"
              subtitle="Balance, transactions and payments"
              onPress={() => router.push('/wallet')}
              accessibilityLabel="Wallet. See your balance, transactions and payments."
            />

            {/* Grow Card — Phase 6's business surface. Sits below the wallet
                because it is the layer above it: the wallet is your money, this is
                what you sell and promote with it. One entry point rather than
                scattering promotion, plan and billing rows through the profile. */}
            <ListRow
              icon="trending-up-outline"
              title="Grow"
              subtitle="Promotions, plans and advertising"
              onPress={() => router.push('/monetization')}
              accessibilityLabel="Grow. Promotions, plans, advertising and billing for what you sell on Diaspora."
            />

            {/* Analytics Card — Frontend Phase 15. The one entry point into the
                analytics tree, and the hub behind it decides what this member is
                actually offered: a creator sees their reach, a seller sees listing
                performance, a platform administrator sees the platform. A dashboard
                they have no capability for is not rendered there at all. */}
            <ListRow
              icon="stats-chart-outline"
              title="Analytics"
              subtitle="Your content, your money, your community"
              onPress={() => router.push('/analytics')}
              accessibilityLabel={
                'Analytics. What Diaspora can tell you about your content, your money and your community.'
              }
            />

            {/* Creator Studio — one card, because there is now one screen.

                This tab used to show two: "Creator" pointing at `/creator`, and
                "Creator Studio" pointing at `/profile/creator-dashboard`. They
                were two screens about the same work, and putting both here made
                the tab the place where a member first had to guess which one they
                wanted. */}
            <ListRow
              icon="color-palette-outline"
              title="Creator Studio"
              subtitle="Your standing, your work, organisations and rewards"
              onPress={() => router.push('/creator')}
              accessibilityLabel={
                'Creator Studio. Your standing, everything you have published, your organisations ' +
                'and your creator programme.'
              }
            />
          </ListGroup>

          <ListGroup className="w-full mt-4">
            {/* The Trust Centre */}
            <ListRow
              icon="shield-checkmark-outline"
              title="Trust Centre"
              subtitle="Manage verifications, sessions & privacy"
              onPress={() => router.push('/profile/trust-center')}
            />

            {/* Settings. `/settings` was in the notification route allow-list with
                no screen behind it, and the eight screens beneath it had no index
                — each was only reachable from whatever happened to link to it.
                Appearance (Light / Dark / System) lives there. */}
            <ListRow
              icon="settings-outline"
              title="Settings"
              subtitle="Appearance, language, notifications and privacy"
              onPress={() => router.push('/settings')}
              accessibilityLabel="Settings. Appearance, language, notifications and privacy."
            />
          </ListGroup>

          <ListGroup className="w-full mt-4">
            {/* Remediation Wave K — the hiring workflow's two entry points.
                `Diaspora.Modules.Jobs` has served applications, decisions,
                interviews and offers since it landed, and nothing in this
                application reached any of it: a member could apply and then had
                no way to see what happened, and no way to become an employer at
                all. Both live here rather than under Settings because an
                application is something a member *has*, like their saved items. */}
            <ListRow
              icon="document-text-outline"
              title="My applications"
              subtitle="What you applied to, and whether anyone has opened it"
              onPress={() => router.push('/job/applications')}
              accessibilityLabel="My applications. Roles you have applied to, and whether the employer has opened them."
            />

            {/* My listings — 24 Dec 2026. Only the promotion page led there, and an item that
                went off the market is put back on offer from its own page. */}
            <ListRow
              icon="storefront-outline"
              title="My listings"
              subtitle="Your homes, items and businesses, on offer or not"
              onPress={() => router.push('/my-listings')}
              accessibilityLabel="My listings. Your homes, items and businesses, on offer or not."
            />

            {/* Viewings — 15 Sep 2026. Both sides of the diary: requests for the
                member's homes, which nothing in the app used to show a landlord,
                and the member's own requests to see a home. */}
            <ListRow
              icon="calendar-outline"
              title="Viewings"
              subtitle="Requests to see your homes, and homes you asked to see"
              onPress={() => router.push('/housing/viewings')}
              accessibilityLabel="Viewings. Requests to see your homes, and homes you asked to see."
            />

            {/* The work profile. Its only way in used to be a refusal on Apply —
                "Create your profile first" — so a member who made one could never
                find it again. Applying needs no profile now; this is where a member
                adds a headline or changes who can find them. */}
            <ListRow
              icon="briefcase-outline"
              title="Work profile"
              subtitle="An optional headline for employers, and who can find you"
              onPress={() => router.push('/job/candidate-profile')}
              accessibilityLabel="Work profile. An optional headline for employers, and who can find you."
            />

            {/* One entry, two destinations, because the platform has no route
                that lists the employers a member belongs to — the dashboard
                resolves a sole membership and refuses otherwise. So the workspace
                is offered, and it explains itself when there is nothing behind
                it rather than this screen guessing. */}
            <ListRow
              icon="business-outline"
              title="Hiring"
              subtitle="Applicants, shortlisting, interviews and offers"
              onPress={() => router.push('/job/hiring')}
              accessibilityLabel="Hiring. Review applicants, shortlist, interview and make offers."
            />
          </ListGroup>

          <ListGroup className="w-full mt-4">
            {/* Explore Diaspora Hub Card. The count is in the subtitle's words; the
                coloured progress bar that repeated it went with the row accents. */}
            <ListRow
              icon="rocket-outline"
              title="Explore Diaspora hub"
              subtitle={`Interactive education (${completedTutorials.length}/${totalTutorials} ${countNoun(totalTutorials, 'guide')} completed)`}
              onPress={() => router.push('/explore')}
            />

            {/* Frontend Phase 18 — Automations. §6 asks for one Automation Center
                rather than a management screen per module, and this is the single
                entry point into it. Placed here rather than under Settings
                because an automation is something a member *has*, like their
                saved items, not something they configure once. */}
            <ListRow
              icon="flash-outline"
              title="Automations"
              subtitle="Set it up once and Diaspora watches for you"
              onPress={() => router.push('/automation')}
              accessibilityLabel="Automations. Set things up once and let Diaspora watch for you."
            />

            {/* Saved: the one screen for everything saved, guides included
                (UAT, 3 Nov 2026: a member who saved a guide could not find it). */}
            <ListRow
              icon="bookmark-outline"
              title="Saved"
              subtitle="Guides, homes, jobs and everything else you saved"
              onPress={() => router.push('/saved')}
              accessibilityLabel="Saved. Guides, homes, jobs and everything else you saved."
              testID="profile-saved"
            />
          </ListGroup>

          {/*
            Removed: a "Profile 75% Complete" ring, a 2 yrs / helpful votes /
            #14 London Rank strip, a country-reputation grid, and three
            sub-tabs — My Contributions, Saved Collections, My Drafts.

            The figures were invented. `75%` was a literal, and so was the
            `strokeDashoffset` drawing the ring; `2 yrs` and `#14` were
            literals too. Only the helpful-vote count came from anywhere,
            and it fell back to a hard-coded 45.

            The tabs were duplicates. My Contributions and My Drafts are
            Creator Studio's Workspace, which lists everything published and
            every draft from the store that actually holds them — these read
            `mockGuides` and a `mockDrafts` array declared in this file.
            Both Saved rows pushed to `/saved`, a real screen reachable from
            Home and from the notification allow-list, so nothing lost a
            route.

            What a profile tab is for is above: who you are, and the way in
            to each surface that owns your work.
          */}
        </Gutter>

        <View className="h-8" />
      </ScrollView>
    </View>
  );
}
