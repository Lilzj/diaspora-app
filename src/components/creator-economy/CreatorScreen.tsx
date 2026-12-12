// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Creator screen shell (Frontend Phase 7)
//
// Every creator screen is the same five things in the same order: a themed
// header, an access check, a gap check, an error state, and the content. Doing
// that once here rather than twenty times has three consequences that matter
// more than the saved lines:
//
//   **One header.** The shell draws the shared `<ScreenHeader>`, with the
//   subtitle. It drew its own copy until Wave 2f (VI-009), from when the shared
//   one could not follow dark mode; since Wave 1 every class follows the scheme.
//
//   **A refusal cannot be forgotten.** The access refusal and the release-build
//   refusal are handled by the shell, before the screen's own content renders.
//   A screen cannot ship having forgotten to handle a suspended creator,
//   because it never gets the chance to render for one.
//
//   **The gap notice is where the data is.** Passing `gapKey` puts the marker
//   directly above the content it describes, every time, in the same place.
//
// The header collapses its title into the scroll on long screens? No — it does
// not, deliberately. A collapsing header animates on scroll, and a member who
// has turned on reduce-motion should not have a title moving under their thumb
// for decoration.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/design-system';
import { Gutter } from '@/components/layout/gutter';
import { EmptyState } from '@/components/EmptyState';
import { AccessGate, FinancialErrorView } from '@/components/financial';
import { ListState } from '@/components/ListState';
import type { CreatorRefusal } from '@/lib/domain/creator-access';
import { CreatorGapNotice, CreatorGapUnavailable } from './CreatorGapNotice';
import { useBottomInset } from '@/components/layout/bottom-inset';
import type { ScreenAvailability, ScreenLoad } from '@/components/layout/screen-groups';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenListBody, type ScreenList } from '@/components/layout/screen-list';
import { ScreenHeader, type HeaderAction } from '@/components/ScreenHeader';

/** Whether a creator screen's feature is here at all (FSOLID-005). */
export interface CreatorAvailability extends ScreenAvailability {
  /** The access decision. A refusal replaces the content with an explanation. */
  refusal?: CreatorRefusal;
}

export interface CreatorScreenProps<T = unknown> {
  title: string;
  subtitle?: string;
  /** Whether the feature is here at all: its gap, this build's reach, the access decision. */
  availability?: CreatorAvailability;
  /** What the screen's data is doing. */
  load?: ScreenLoad;
  /** Icon actions on the right of the header. */
  headerActions?: HeaderAction[];
  showBack?: boolean;
  /** Rendered outside the scroll view, pinned under the header. */
  sticky?: React.ReactNode;
  /** Rendered outside the scroll view, pinned to the bottom. */
  footer?: React.ReactNode;
  /** Set false where the screen supplies its own list. */
  scrollable?: boolean;
  /**
   * The screen's long list (FARCH-004, 27 Nov 2026). The shell draws the
   * screen as one FlashList, with the children above the rows, so a list that
   * pages recycles its rows instead of keeping every page mounted.
   */
  list?: ScreenList<T>;
  /** The body's scroll view, for screens that move the member to a field. */
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
  /** Raise the shared navigation bar at the end of the content. */
  scrollEndNavigation?: boolean;
  children: React.ReactNode;
}

export function CreatorScreen<T = unknown>({
  title,
  subtitle,
  availability = {},
  load = {},
  headerActions,
  showBack = true,
  sticky,
  footer,
  scrollable = true,
  scrollRef,
  scrollEndNavigation,
  list,
  children,
}: CreatorScreenProps<T>) {
  const { gapKey, gapDetail, isEnabled = true, refusal } = availability;
  const { isLoading = false, error = null, onRetry, onRefresh, isRefreshing = false } = load;
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset({ footerHeight: footer ? 72 : 0 });
  // §2 — the shared navigation bar at the end of the content. Same reasoning as
  // `community/CommunityScreen`: this wrapper backs stack screens, which have
  // no bottom navigation of their own, and `ScrollEndScrollView` owns the whole
  // behaviour. Off when a footer is pinned.
  //
  // Chosen once, at mount. It followed `footer`, so a form that became unsaved
  // (the creator profile pins Save changes on the first edit) swapped one
  // component for another, and React remounted the scroll and everything in
  // it: the member was thrown back to the top and an open list closed (Android
  // UAT, 3 Nov 2026). A footer now only turns the end navigation off.
  const [useScrollEndNav] = useState(() => scrollEndNavigation !== false && !footer);
  const Body = useScrollEndNav ? ScrollEndScrollView : ScrollView;
  const endNavigationProps = useScrollEndNav
    ? { endNavigation: !footer, footerHeight: footer ? 72 : 0 }
    : {};


  const frame = (content: React.ReactNode) => (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title={title} subtitle={subtitle} showBack={showBack} actions={headerActions} />
      {content}
    </SafeAreaView>
  );

  // A release build cannot reach the data. Not an error — a statement.
  if (!isEnabled && gapKey) {
    return frame(<CreatorGapUnavailable gapKey={gapKey} />);
  }

  // The member is not allowed. Explained, with the action that would fix it.
  if (refusal && !refusal.allowed) {
    return frame(<CreatorRefusalView refusal={refusal} />);
  }

  if (error) {
    return frame(<FinancialErrorView error={error} onRetry={onRetry} />);
  }

  const gapNotice = gapKey ? (
    <Gutter className="pt-4">
      <CreatorGapNotice gapKey={gapKey} detail={gapDetail} />
    </Gutter>
  ) : null;

  const refreshControl = onRefresh ? (
    <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={tokens.color.primary[500]} />
  ) : undefined;

  const body = (
    <>
      {gapNotice}

      {/* The list state every list draws, since 27 Nov 2026 (FARCH-007). */}
      <ListState loading={isLoading} loadingLabel="Loading">
        {children}
      </ListState>
    </>
  );

  return frame(
    // Wraps the body *and* the pinned footer: the footer sits outside the
    // scroll view, so only a wrapper covering both lifts the submit button
    // clear of the keyboard. `behavior` is 'padding' on Android too, because
    // Android 15+ stops honouring `adjustResize` under enforced edge-to-edge
    // and the window never resizes. Measured on device — see F-033.
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      {sticky}

      {list ? (
        // A long list: the same body, as one FlashList with the gap notice and
        // the screen's children above the rows. As in the scroll view, the gap
        // notice stays above the first read's spinner, and a pull works during
        // it. The bar is turned off rather than the list swapped while a footer
        // is pinned, for the reason above.
        <ScreenListBody
          list={list}
          loading={isLoading}
          header={
            <>
              {gapNotice}
              <ListState loading={isLoading} loadingLabel="Loading">
                {children}
              </ListState>
            </>
          }
          scrollEnd={useScrollEndNav}
          endNavigation={!footer}
          footerHeight={footer ? 72 : 0}
          refreshControl={refreshControl}
        />
      ) : scrollable ? (
        <Body
          ref={scrollRef as never}
          {...(endNavigationProps as object)}
          showsVerticalScrollIndicator={false}
          // Without this the first tap on a control while the keyboard is up
          // is spent dismissing it, which reads as a dead button.
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          contentContainerStyle={{
            // One source of truth with every other scroll container in the
            // app. `footerHeight` is the pinned footer this screen renders.
            paddingBottom: bottomInset,
          }}
          refreshControl={refreshControl}
        >
          {body}
        </Body>
      ) : (
        <View className="flex-1">{body}</View>
      )}

      {footer ? (
        <Gutter
          style={{
            backgroundColor: tokens.color.surface.card,
            borderTopColor: tokens.color.border.default,
            paddingBottom: insets.bottom + (Platform.OS === 'android' ? 12 : 8),
          }}
          className="border-t pt-3"
        >
          {footer}
        </Gutter>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/**
 * A refusal, in words the member can act on.
 *
 * Phase 5's `<AccessGate>` handles the four platform refusals it knows about.
 * The two creator-programme refusals are new — a suspended or restricted
 * *creator* is not the same as a suspended account — so they are rendered here
 * and everything else is delegated rather than reimplemented.
 */
function CreatorRefusalView({ refusal }: { refusal: CreatorRefusal }) {
  if (refusal.allowed) return null;

  if (refusal.reason !== 'creatorSuspended' && refusal.reason !== 'creatorRestricted') {
    return <AccessGate refusal={refusal} />;
  }

  const isSuspended = refusal.reason === 'creatorSuspended';

  // The refusal is the whole screen, and an appeal is its one way forward:
  // primary (OD-2).
  return (
    <EmptyState
      layout="screen"
      icon={isSuspended ? 'ban-outline' : 'lock-closed-outline'}
      title={isSuspended ? 'Your creator account is suspended' : 'Some creator features are paused'}
      message={refusal.message}
      actions={[
        refusal.action === 'appeal' && {
          label: 'Open appeals',
          accessibilityLabel: 'Open your appeals',
          onPress: () => router.push('/profile/appeals'),
          primary: true,
        },
      ]}
    />
  );
}
