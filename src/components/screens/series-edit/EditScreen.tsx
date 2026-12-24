// Editing a series or one of its dates: the header, and what stands in for the form while there is none.
// Lifted out of `app/community-life/series/edit/[id].tsx` when one date got the same form.

import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { Href } from 'expo-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { palettes } from '@/design-system/tokens';
import type { useEventOrganiser } from '@/hooks/community-life';
import { backOr } from '@/lib/platform/navigation';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';

interface EditScreenProps<Opened> {
  thing: 'series' | 'date';
  /** Its own page, where Back leads when the form was opened from a link. */
  page: Href;
  /** What the form starts from. Null is an answer: there is no such thing. */
  query: UseQueryResult<Opened | null>;
  organiser: ReturnType<typeof useEventOrganiser>;
  /** Why the server would refuse every change to it. */
  lock: string | null;
  children: (opened: Opened, onOpenAgain: () => void) => React.ReactNode;
}

export function EditScreen<Opened>({ thing, page, query, organiser, lock, children }: EditScreenProps<Opened>) {
  const { showAlert } = useNotification();
  // What was read each time the form was opened again. The form starts from this and not from
  // `query.data`, which is still the reading before when the form is drawn.
  const [openings, setOpenings] = useState<Opened[]>([]);

  const openAgain = async () => {
    const { data, isError } = await query.refetch();
    if (isError || !data) {
      showAlert({
        type: 'error',
        title: 'Could not open it again',
        message: 'Check your connection and try again. What you typed is still here.',
      });
      return;
    }
    setOpenings((before) => [...before, data]);
  };

  const content = () => {
    if (query.isLoading || organiser.isLoading) {
      return (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={palettes.primary[500]} />
        </View>
      );
    }

    if (!query.data) {
      const isGone =
        query.data === null || (query.error instanceof FinancialError && query.error.httpStatus === 404);
      return (
        <EmptyState
          layout="screen"
          alert={!isGone}
          icon={isGone ? 'search' : 'cloud-offline-outline'}
          title={isGone ? `${thing === 'series' ? 'Series' : 'Date'} not found` : `Could not open this ${thing}`}
          message={isGone ? 'It may have been cancelled or removed.' : query.error?.message}
          actions={isGone ? undefined : [{ label: 'Try again', onPress: () => void query.refetch() }]}
        />
      );
    }

    if (organiser.isUnanswered) {
      return (
        <EmptyState
          layout="screen"
          alert
          icon="cloud-offline-outline"
          title={`We could not check whether you can edit this ${thing}`}
          message="Check your connection and try again."
          actions={[{ label: 'Try again', onPress: organiser.checkAgain }]}
        />
      );
    }

    // The rule its page draws its buttons by. The server checks again on every save.
    if (!organiser.canManage) {
      return (
        <EmptyState
          layout="screen"
          icon="lock-closed-outline"
          title="You can only edit your own events"
          message={`This ${thing} is organised by someone else.`}
        />
      );
    }

    if (lock) {
      return (
        <EmptyState
          layout="screen"
          icon="calendar-outline"
          title={`This ${thing} cannot be edited`}
          message={lock}
        />
      );
    }

    return (
      <React.Fragment key={openings.length}>
        {children(openings[openings.length - 1] ?? query.data, () => void openAgain())}
      </React.Fragment>
    );
  };

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title={`Edit ${thing}`} showBack onBack={() => backOr(page)} />
      {content()}
    </View>
  );
}
