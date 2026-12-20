// One notice, in full.
//
// Added 7 Oct 2026 (Phase 10). Attribution comes first after the title:
// "Posted by Diaspora platform admin" for what admins write, never presented as
// a government's. The source link is optional and shown when the admin gave one.

import React, { useState } from 'react';
import { View, Text, ActivityIndicator, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScrollEndFlashList } from '@/components/ScrollEndNavigationMenu';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { ListState } from '@/components/ListState';
import { PostedBy } from '@/components/intelligence/PostedBy';
import { useOfficialNotice } from '@/hooks/country-intelligence';
import { backOr } from '@/lib/platform/navigation';
import {
  CommentThreadComposer,
  ReactionBar,
  ReportContentSheet,
  useCommentThreadList,
} from '@/components/community-social';
import { useContentComments, useContentEngagement, useReact } from '@/hooks/community-social';
import { useNotification } from '@/providers/notification-provider';
import { palettes } from '@/design-system/tokens';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { dateWords } from '@/lib/domain/date-words';

function day(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : dateWords(date);
}

export default function NoticeScreen() {
  const bottomInset = useBottomInset();
  const gutter = useScreenGutter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { notice, isLoading, isNotFound, isHeld, error, refresh } = useOfficialNotice(id ?? null);

  // React, comment and discuss, like any update (13 Oct 2026). No Report on the
  // notice itself — Diaspora published it, and the server refuses one — but
  // members' comments under it can still be reported.
  const noticeId = id ?? null;
  const engagement = useContentEngagement('notice', noticeId);
  const reactions = useReact({ contentType: 'notice', contentId: noticeId ?? '' });
  const thread = useContentComments('notice', noticeId);
  const [reportedCommentId, setReportedCommentId] = useState<string | null>(null);
  const { showAlert } = useNotification();

  // The discussion's comments are the rows of the screen's one list
  // (FARCH-004), so only those near the screen are drawn.
  const comments = useCommentThreadList({
    target: { contentType: 'notice', contentId: notice?.card.officialNoticeId ?? '' },
    thread,
    onReport: setReportedCommentId,
    inset: gutter,
  });

  if (isLoading) {
    return (
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-surface-background items-center justify-center"
        accessible
        accessibilityLabel="Loading notice"
      >
        <ActivityIndicator color={palettes.primary[500]} />
      </SafeAreaView>
    );
  }

  // Nothing answered, or nothing yet: no signal, a timeout, a 500, or a read held while the app
  // believes it is offline. The notice may be fine, so this says so. "Not available" below is
  // reserved for the server's 404 or 410; it used to cover these too (20 Dec 2026).
  if (!notice && !isNotFound && (error || isHeld)) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-surface-background">
        <EmptyState
          layout="screen"
          alert={Boolean(error)}
          icon="cloud-offline-outline"
          title={error ? 'We could not load this notice' : 'You are offline'}
          message={error ?? 'This notice will open by itself when you are back online.'}
          actions={[
            error ? { label: 'Try again', onPress: refresh } : null,
            { label: 'Go back', onPress: () => backOr() },
          ]}
        />
      </SafeAreaView>
    );
  }

  if (!notice) {
    return (
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-surface-background items-center justify-center py-6"
        style={{ paddingHorizontal: gutter }}
      >
        <Icon name="megaphone-outline" size="xl" tone="primary" style={{ marginBottom: 12 }} />
        <Text className="text-base font-bold text-content-primary text-center">
          This notice is not available
        </Text>
        <Text className="text-xs text-content-muted text-center mt-2 leading-relaxed max-w-[280px]">
          {error ?? 'It may have been withdrawn or replaced.'}
        </Text>
        <Card variant="inset" padding="none" className="mt-6 px-4 py-2.5" onPress={() => backOr()}>
          <Text className="text-xs font-bold text-content-secondary uppercase">Go back</Text>
        </Card>
      </SafeAreaView>
    );
  }

  const { card } = notice;
  const posted = day(card.publishedAt);
  const expires = day(card.expiresAt);

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title={`Notice · ${card.countryCode}`} showBack />

      <ScrollEndFlashList
        {...comments.list}
        contentContainerStyle={{ paddingBottom: bottomInset }}
        ListHeaderComponent={
          <Gutter className="pt-6">
            <View className="flex-row items-center flex-wrap mb-3">
              <Text className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md mr-2 bg-surface-muted text-content-secondary">
                {card.severity}
              </Text>
              <Text className="text-[11px] font-bold text-content-muted">{card.categoryName}</Text>
            </View>

            <Text className="text-2xl font-bold text-content-primary leading-snug mb-2">
              {card.title}
            </Text>

            <View className="mb-1">
              <PostedBy
                postedByPlatform={card.postedByPlatform}
                authorityName={card.authorityName}
                isOfficial={card.isOfficial}
              />
            </View>
            <Text className="text-[11px] font-bold text-content-muted mb-5">
              {posted ? `Posted ${posted}` : ''}
              {posted && expires ? ' · ' : ''}
              {expires ? `${card.isExpired ? 'Expired' : 'Until'} ${expires}` : ''}
            </Text>

            <Text className="text-sm font-semibold text-content-muted leading-relaxed mb-4">
              {card.summary}
            </Text>
            <Text className="text-sm text-content-primary leading-relaxed mb-6">{notice.content}</Text>

            {notice.referenceNumber ? (
              <Text className="text-[11px] font-bold text-content-muted mb-3">
                Reference: {notice.referenceNumber}
              </Text>
            ) : null}

            {notice.sourceUrl ? (
              <Card
                className="items-center"
                onPress={() => void Linking.openURL(notice.sourceUrl as string)}
                accessibilityRole="link"
              >
                <Text className="text-xs font-bold text-content-secondary uppercase tracking-widest">
                  Read the source
                </Text>
              </Card>
            ) : null}

            {engagement.data ? (
              <View className="mt-6 pt-4 border-t border-faint">
                <ReactionBar
                  content={engagement.data}
                  contentType="notice"
                  onReact={(key) => void reactions.react(key)}
                  onUnreact={(key) => void reactions.unreact(key)}
                  isPending={reactions.isPending}
                />
              </View>
            ) : null}

            <View className="mt-8">
              <Text className="text-lg font-bold text-content-primary mb-4">Discussion</Text>
              <CommentThreadComposer {...comments.composer} />
            </View>
          </Gutter>
        }
        ListEmptyComponent={
          <Gutter>
            <ListState {...comments.states} />
          </Gutter>
        }
        ListFooterComponent={<Gutter className="pb-6">{comments.footer}</Gutter>}
      />

      <ReportContentSheet
        visible={reportedCommentId !== null}
        onClose={() => setReportedCommentId(null)}
        contentType="comment"
        contentId={reportedCommentId}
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
