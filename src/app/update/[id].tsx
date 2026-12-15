// ─────────────────────────────────────────────────────────────────────────────
// One community post — Remediation Wave D-2b
//
// **This screen used to be fixtures**, and it was the most inventive of them.
// It found the update in `mocks/community-data.ts`, then computed a distance
// from a hardcoded pair of coordinates in Elephant & Castle, drew a stylised
// SVG street map with an "ACCURACY RADIUS: 150m" caption over a point that was
// not the post's, and assembled a "Community Confidence Score" out of a
// proximity bonus, a confirmation bonus, a resident bonus and a recency decay.
// Every one of those numbers was arithmetic on fixtures presented as a platform
// measurement, and none of the four inputs exists on `CommunityPostResponse`.
//
// It now renders `GET /community/posts/{postId}` and its comment thread, and it
// renders **only what the wire carries**.
//
// ── What went, and why it could not stay ─────────────────────────────────────
//
//   * **The confidence score.** Not on the contract, not derivable from it, and
//     there is no confirmation route in `Diaspora.Modules.Community` at all —
//     the "I can confirm this" button posted to nothing and incremented a local
//     `useState`.
//   * **The distance and the map.** `latitude`/`longitude` are on the post and
//     are null on every seeded row; there is no user position on this contract
//     and nothing to measure one against. A map drawn at a fixed point with an
//     accuracy caption is a claim, not a graphic.
//   * **"Nearby Alert Feeds".** It filtered the fixture array by city name.
//     `GET /community/posts` does not exist — listing is feed-only — so a
//     "nearby" rail here would be a second feed request per post opened, keyed
//     on a city string the post may not carry. The `nearby` feed key exists and
//     belongs on a feed screen.
//   * **The author block.** `CommunityPostResponse` carries `authorId` and no
//     display name, and no route in this module resolves one. A name is not
//     invented; the block links to the contributor page by id.
//
// ── What arrived ─────────────────────────────────────────────────────────────
//
//   * Reactions, from `capabilities` rather than from a hardcoded list.
//   * The poll, whose counts are **null and not zero** while results are hidden.
//   * The comment thread, cursor-paged, with tombstones rendered rather than
//     filtered out.
//   * A report flow built on `GET /community/reports/reasons`.
//   * A share that records a share. **Not a quote-share**: `quotePostId` is
//     always null, so there is no post to send anybody to.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, Share } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';

import { ScrollEndFlashList } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { ListState } from '@/components/ListState';
import { Skeleton } from '@/components/Skeleton';
import { Avatar } from '@/components/Avatar';
import {
  CommentThreadComposer,
  CommunityPostCard,
  ReportContentSheet,
  useCommentThreadList,
} from '@/components/community-social';
import { useClosePost, useDeletePost, usePost, usePostComments, useShare, useVotePoll } from '@/hooks/community-social';
import { formatRelativeTime } from '@/utils/format';
import { useAuthStore } from '@/store/auth';
import { useNotification } from '@/providers/notification-provider';
import type { CommunityContentType } from '@/types/community-social';
import { backOr } from '@/lib/platform/navigation';
import { OwnerRemoveButton } from '@/components/OwnerRemoveButton';
import { Button } from '@/components/Button';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
export default function UpdateDetailScreen() {
  const { showAlert } = useNotification();
  const gutter = useScreenGutter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const postId = typeof id === 'string' && id.length > 0 ? id : null;

  const { user } = useAuthStore();

  const { post, isLoading, isNotFound, isSignedOut, isHeld, error, refresh } = usePost(postId);
  // Genuinely cursor-paged, so genuinely an infinite query. The thread names its
  // rows `comments` and its count `totalCount` — neither of which is what the
  // platform's paged envelope uses — which is why this goes through the hook and
  // never through `readPage`.
  const thread = usePostComments(postId);
  const { deletePost } = useDeletePost();

  const polling = useVotePoll();
  const sharing = useShare();
  const closing = useClosePost();

  const [reportTarget, setReportTarget] = useState<{
    contentType: CommunityContentType;
    contentId: string;
  } | null>(null);

  // The discussion's comments are the rows of the screen's one list
  // (FARCH-004), so only those near the screen are drawn. There are none until
  // the post itself is on screen, as there was no thread before it.
  const comments = useCommentThreadList({
    target: { contentType: 'post', contentId: post?.postId ?? '' },
    thread,
    contentAuthorId: post?.authorId ?? null,
    onReport: (commentId) => setReportTarget({ contentType: 'comment', contentId: commentId }),
    inset: gutter,
    hidden: isLoading || Boolean(error) || !post,
  });

  const vote = useCallback(
    async (optionIds: string[]) => {
      if (!postId) return;
      try {
        await polling.vote(postId, optionIds);
      } catch {
        // `polling.error` is rendered under the poll.
      }
    },
    [polling, postId]
  );

  const share = useCallback(async () => {
    if (!post) return;

    try {
      // The device sheet first, because that is what the member asked for.
      const result = await Share.share({
        message: `${post.title ?? 'On Diaspora'}: ${post.body}`,
      });
      if (result.action === Share.dismissedAction) return;

      // Then the record, so `shareCount` reflects it. `kind: 'external'`: the
      // device sheet takes it off the platform. (This sent `'link'`, which the
      // server does not have and records as `external` anyway.) Not `'quote'`:
      // a quote share records a share and creates no post — its `quotePostId`
      // is always null — so offering "quote this" would promise the member
      // something with nowhere to go.
      await sharing.share({ contentType: 'post', contentId: post.postId }, { kind: 'external' });
      refresh();
    } catch {
      showAlert({
        type: 'error',
        title: 'Could not share',
        message: 'We shared the link but could not record it. Nothing else has changed.',
      });
    }
  }, [post, sharing, refresh, showAlert]);

  // ── Taking an alert back — 16 Sep 2026 ────────────────────────────────────
  //
  // Two different things, and members read them differently: "withdrawn" says
  // the report was wrong, "cancelled" says what it reported is over. Both keep
  // the post readable and marked, because somebody who acted on it needs to be
  // told — not to find it gone. Offered only where the server says this member
  // may (`canWithdraw`, `canCancel`); never decided on the device.
  const close = useCallback(
    (closure: 'withdraw' | 'cancel') => {
      if (!post) return;

      const withdrawing = closure === 'withdraw';

      showAlert({
        type: 'question',
        title: withdrawing ? 'Withdraw this alert?' : 'Mark this alert as over?',
        message: withdrawing
          ? 'Say the report was wrong. It stays readable, marked withdrawn, and leaves the map and every feed. This cannot be undone.'
          : 'Say it has ended or will not happen. It stays readable, marked cancelled, and leaves the map and every feed. This cannot be undone.',
        buttons: [
          { text: 'Keep it', style: 'cancel' },
          {
            text: withdrawing ? 'Withdraw' : 'It is over',
            style: 'destructive',
            onPress: () => {
              void (withdrawing ? closing.withdraw(post.postId) : closing.cancel(post.postId)).catch(() =>
                showAlert({
                  type: 'error',
                  title: withdrawing ? 'Not withdrawn' : 'Not cancelled',
                  message:
                    'Diaspora could not update this alert, so it is still showing. Check your connection and try again.',
                })
              );
            },
          },
        ],
      });
    },
    [closing, post, showAlert]
  );

  const closedStatus =
    post?.status === 'withdrawn' || post?.status === 'cancelled' ? post.status : null;

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader
        title="Community post"
        actions={
          post
            ? [{ icon: 'share-social-outline', label: 'Share this post', onPress: () => void share(), disabled: sharing.isPending }]
            : undefined
        }
      />

      <ScrollEndFlashList
        {...comments.list}
        showsVerticalScrollIndicator={false}
        activeTab="discover"
        ListHeaderComponent={
          // Three answers and two silences (11 Dec 2026). A post that does not
          // exist answered 404 and fell into the failure branch, so the member
          // was offered "Try again" on a post that will never load. Only a read
          // that nothing answered may say "could not load" and offer a retry;
          // the server's 404 is "gone", whether the post was removed or never
          // existed, and asking again gets the same answer. A held read has no
          // answer at all, and opens by itself once the app is online.
          isLoading ? (
            <DetailSkeleton />
          ) : isSignedOut ? (
            <EmptyState
              icon="key-outline"
              title="Sign in to read this"
              message={error}
              actions={[{ label: 'Sign in', primary: true, onPress: () => router.push('/login') }]}
            />
          ) : error && !isNotFound ? (
            <EmptyState
              alert
              icon="cloud-offline-outline"
              title="We could not load this post"
              message={error}
              actions={[{ label: 'Try again', onPress: () => refresh() }]}
            />
          ) : isHeld && !post ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="You are offline"
              message="This post will open by itself when you are back online."
            />
          ) : isNotFound || !post ? (
            <EmptyState
              icon="search"
              title="This post is gone"
              message="It was removed, or the link is wrong."
              actions={[{ label: 'Go back', onPress: () => backOr() }]}
            />
          ) : (
            <Gutter className="pt-6">
              {closedStatus ? (
                <Notice
                  tone="warning"
                  title={closedStatus === 'withdrawn' ? 'Withdrawn by its author' : 'Cancelled by its author'}
                  testID="post-closed-banner"
                  className="mb-4"
                >
                  {closedStatus === 'withdrawn'
                    ? 'The person who posted this says the report was wrong.'
                    : 'The person who posted this says it is over or will not happen.'}
                  {post.closedAt ? ` ${formatRelativeTime(post.closedAt)}.` : ''}
                </Notice>
              ) : null}

              <CommunityPostCard
                post={post}
                expanded
                onVotePoll={(optionIds) => void vote(optionIds)}
                isVotingPoll={polling.isPending}
                pollError={polling.error}
                viewerId={user?.userId ?? null}
              />

              {/* The author, by name: the post carries `author` (14 Oct 2026; this
                  said "A community member" for everybody). An organisation post
                  names the organisation. */}
              <Card
                className="flex-row items-center mt-4"
                accessible
                accessibilityRole="button"
                accessibilityLabel="Open this contributor's profile"
                onPress={() => router.push(`/contributor/${post.authorId}`)}
              >
                <Avatar
                  uri={post.author?.organizationName ? null : post.author?.avatarUrl}
                  name={post.author?.organizationName ?? post.author?.name ?? 'Community member'}
                  size={40}
                />
                <View className="flex-1 ml-3">
                  <Text className="text-[11px] font-bold text-content-muted uppercase tracking-wider">
                    Posted by
                  </Text>
                  <Text className="text-sm font-bold text-content-primary mt-0.5">
                    {post.author?.organizationName ?? post.author?.name ?? (post.organizationId ? 'An organisation' : 'A community member')}
                  </Text>
                </View>
                <Icon name="chevron-forward" size="xs" tone="faint" />
              </Card>

              {post.canCancel || post.canWithdraw ? (
                <View className="flex-row gap-2 mt-4" testID="post-close-actions">
                  {post.canCancel ? (
                    <Card
                      padding="none"
                      className="flex-1 py-3 items-center"
                      accessible
                      accessibilityRole="button"
                      accessibilityLabel="Mark this alert as over"
                      accessibilityState={{ disabled: closing.isPending }}
                      disabled={closing.isPending}
                      onPress={() => close('cancel')}
                    >
                      <Text className="text-xs font-bold text-content-primary">It is over</Text>
                    </Card>
                  ) : null}
                  {post.canWithdraw ? (
                    <Card
                      padding="none"
                      className="flex-1 py-3 items-center"
                      accessible
                      accessibilityRole="button"
                      accessibilityLabel="Withdraw this alert because the report was wrong"
                      accessibilityState={{ disabled: closing.isPending }}
                      disabled={closing.isPending}
                      onPress={() => close('withdraw')}
                    >
                      <Text className="text-xs font-bold text-error-default">Withdraw report</Text>
                    </Card>
                  ) : null}
                </View>
              ) : null}

              {sharing.error ? (
                <Text className="text-[11px] font-bold text-error-default mt-2">{sharing.error}</Text>
              ) : null}

              <View className="mt-8">
                <Text className="text-lg font-bold text-content-primary mb-4">Discussion</Text>
                <CommentThreadComposer {...comments.composer} />
              </View>
            </Gutter>
          )
        }
        ListEmptyComponent={
          <Gutter>
            <ListState {...comments.states} />
          </Gutter>
        }
        ListFooterComponent={
          <>
            {!isLoading && !error && post ? (
              <Gutter className="pb-6">
                {comments.footer}

                {/* The author removes their update; nobody reports their own (13 Oct
                    2026). `canEdit` is the server's word — the app's `authorId`
                    is not on the wire, so comparing it would always say no. */}
                {post.canEdit ? (
                  <>
                    {/* And corrects it without losing its comments (14 Oct 2026). An outline
                        button beside Remove, as a listing's "Edit listing" is; it was amber
                        words (Wave 3h). */}
                    <Button
                      label="Edit update"
                      variant="outline"
                      icon="create-outline"
                      onPress={() => router.push(`/update/edit/${post.postId}`)}
                      className="mt-4"
                    />
                    <OwnerRemoveButton noun="update" onRemove={() => deletePost(post.postId)} />
                  </>
                ) : (
                  <TouchableOpacity
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel="Report this post"
                    onPress={() => setReportTarget({ contentType: 'post', contentId: post.postId })}
                    className="items-center py-8"
                  >
                    <Text className="text-xs text-content-muted font-bold uppercase">
                      Report this post
                    </Text>
                  </TouchableOpacity>
                )}
              </Gutter>
            ) : null}

            <View className="h-8" />
          </>
        }
      />

      <ReportContentSheet
        visible={reportTarget !== null}
        onClose={() => setReportTarget(null)}
        contentType={reportTarget?.contentType ?? 'post'}
        contentId={reportTarget?.contentId ?? null}
        onReported={() =>
          showAlert({
            type: 'success',
            title: 'Report sent',
            message: 'A moderator will look at it. Thank you.',
          })
        }
      />
    </View>
  );
}

function DetailSkeleton() {
  return (
    <Gutter
      className="py-6"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading this post"
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Card>
          <Skeleton width="35%" height={12} className="mb-3" />
          <Skeleton width="85%" height={20} className="mb-3" />
          <Skeleton width="100%" height={14} className="mb-1.5" />
          <Skeleton width="95%" height={14} className="mb-1.5" />
          <Skeleton width="55%" height={14} className="mb-4" />
          <Skeleton width="40%" height={12} />
        </Card>
        <View className="mt-6">
          <Skeleton width="30%" height={18} className="mb-4" />
          {[0, 1].map((row) => (
            <Card variant="inset" className="mb-3" key={row}>
              <Skeleton width="30%" height={12} className="mb-2" />
              <Skeleton width="90%" height={14} />
            </Card>
          ))}
        </View>
      </View>
    </Gutter>
  );
}
