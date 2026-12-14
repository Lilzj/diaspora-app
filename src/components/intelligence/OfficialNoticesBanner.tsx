// ─────────────────────────────────────────────────────────────────────────────
// Official notices on Home, for the country the member is in
//
// Added 8 Oct 2026. A platform admin published a notice for Mauritius and a
// member there could not find it: the only list was under Knowledge →
// contributors → a country page → Notices. The owner decided notices belong on
// Home, newest first, with a way into the full list.
//
// Renders nothing while loading, on failure, or when there is nothing in
// force: Home is not the place to say "no notices", and the list screen is.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';

import { PostedBy } from '@/components/intelligence/PostedBy';
import { useOfficialNotices } from '@/hooks/country-intelligence';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Gutter } from '@/components/layout/gutter';

/** How many notices Home shows before "See all". */
export const HOME_NOTICE_LIMIT = 2;

export function OfficialNoticesBanner({
  countryCode,
  countryName,
}: {
  countryCode: string;
  countryName: string;
}) {
  const code = countryCode.toUpperCase();

  // `activeOnly` explicitly: the notices route defaults it to false, because an
  // editor's list has to show drafts and expired notices. A member's Home must not.
  const { notices } = useOfficialNotices(
    { countryCode: code, sort: 'newest', activeOnly: true, limit: HOME_NOTICE_LIMIT },
    { enabled: code.length === 2 },
  );

  if (notices.length === 0) return null;

  return (
    <Gutter className="mb-4" accessibilityRole="summary">
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-xs font-bold text-content-muted uppercase tracking-widest">
          Official notices · {countryName}
        </Text>
        <TouchableOpacity
          onPress={() => router.push(`/intelligence/notices?country=${code}` as never)}
          accessibilityRole="button"
          accessibilityLabel={`See all official notices for ${countryName}`}
          className="flex-row items-center"
        >
          {/* Neutral with ListRow's chevron, as Home's other "See all" links are (Wave 3h). */}
          <Text className="text-xs font-bold text-content-secondary">See all</Text>
          <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
        </TouchableOpacity>
      </View>

      {notices.slice(0, HOME_NOTICE_LIMIT).map((notice) => (
        <Card
          variant="inset"
          className="mb-2"
          key={notice.officialNoticeId}
          onPress={() => router.push(`/intelligence/notice/${notice.officialNoticeId}` as never)}
          accessibilityRole="button"
          accessibilityLabel={notice.title}
        >
          <Text className="text-sm font-bold text-content-primary mb-1" numberOfLines={2}>
            {notice.title}
          </Text>
          <Text className="text-xs text-content-muted mb-2" numberOfLines={2}>
            {notice.summary}
          </Text>
          <PostedBy
            postedByPlatform={notice.postedByPlatform}
            authorityName={notice.authorityName}
            isOfficial={notice.isOfficial}
            compact
          />
        </Card>
      ))}
    </Gutter>
  );
}
