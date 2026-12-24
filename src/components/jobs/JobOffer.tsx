/**
 * The button that puts a job on offer from its own page: a draft for the first time, and one that ran out, was closed
 * or was removed again (24 Dec 2026). The page offers it where `ownerActionsFor` says so; the words and the dates are
 * in `lib/domain/job-offer.ts`.
 *
 * It asks first and says until when the job will be open. A simple job whose day has passed asks for another day
 * before that. What the server refuses is shown in its own words.
 */
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { DatePickerInput } from '@/components/DatePickerInput';
import type { UseManageJobResult } from '@/hooks/job-detail';
import { NO_ANSWER, gotNoAnswer } from '@/lib/domain/back-on-offer';
import { jobOfferWords, jobOpening } from '@/lib/domain/job-offer';
import { localDateString } from '@/lib/domain/simple-job-posting';
import { useNotification } from '@/providers/notification-provider';
import type { JobResponse } from '@/types/jobs-hiring';

interface JobOfferProps {
  job: JobResponse;
  manage: Pick<UseManageJobResult, 'publish' | 'isWorking' | 'errorMessage'>;
}

export function JobOffer({ job, manage }: JobOfferProps) {
  const { showAlert } = useNotification();
  const [day, setDay] = useState<string | null>(null);

  const opening = jobOpening(job, day);
  const words = jobOfferWords(job, opening.until);

  const publish = async () => {
    try {
      await manage.publish(opening.dates);
    } catch (cause) {
      const status = (cause as { response?: { status?: number } })?.response?.status ?? 0;
      showAlert(
        gotNoAnswer(status)
          ? { type: 'error', ...NO_ANSWER }
          : { type: 'error', title: words.refused, message: manage.errorMessage(cause) }
      );
      return;
    }
    showAlert({ type: 'success', ...words.done });
  };

  const ask = () =>
    showAlert({
      type: 'question',
      title: words.question,
      message: words.message,
      buttons: [
        { text: 'Not yet', style: 'cancel' },
        { text: words.confirm, onPress: () => void publish() },
      ],
    });

  return (
    <>
      {opening.needsDay ? (
        <View className="mt-2">
          <Text className="text-sm text-content-secondary leading-relaxed mb-3">
            The day of this work has passed. Choose another one first.
          </Text>
          <DatePickerInput label="Start date" value={day ?? ''} onChangeDate={setDay} minDate={localDateString()} />
        </View>
      ) : null}
      <Button
        label={words.label}
        isLoading={manage.isWorking}
        disabled={opening.needsDay && !day}
        onPress={ask}
      />
    </>
  );
}
