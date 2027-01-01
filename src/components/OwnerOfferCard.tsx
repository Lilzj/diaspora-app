/**
 * An owner's own home or listing, on its page: where it stands, how it is doing, one button that puts it on offer
 * when it is not (24 Dec 2026), and its promotion while it is (1 Jan 2027). The rules and the words are
 * in `lib/domain/back-on-offer.ts`.
 *
 * It asks first, because it shows the item to everybody. It says what happened only once the server has: a refusal
 * is shown in the server's own words, and what is missing leads to the page where it is added.
 */
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Gutter } from '@/components/layout/gutter';
import { PromoteEntry } from '@/components/monetization/PromoteEntry';
import {
  NO_ANSWER,
  gotNoAnswer,
  moveWords,
  sendOfferMove,
  type OfferKind,
  type OfferMove,
  type OwnerOffer,
} from '@/lib/domain/back-on-offer';
import { useNotification } from '@/providers/notification-provider';

interface OwnerOfferCardProps {
  kind: OfferKind;
  id: string;
  title: string;
  offer: OwnerOffer;
  /** Its own figures. Null when Analytics keeps none for it. */
  analyticsRoute: string | null;
  /** Opens the page where what is missing can be added. */
  onEdit: () => void;
  /** Reads the page again. */
  onChanged: () => void;
}

export function OwnerOfferCard({ kind, id, title, offer, analyticsRoute, onEdit, onChanged }: OwnerOfferCardProps) {
  const { showAlert, showToast } = useNotification();
  const queryClient = useQueryClient();
  const [isSending, setIsSending] = useState(false);
  const wordsFor = (move: OfferMove) => moveWords(move, kind, title, offer.note, offer.noun);

  const send = async (move: OfferMove) => {
    const words = wordsFor(move);
    setIsSending(true);
    const result = await sendOfferMove(move, kind, id);
    setIsSending(false);

    if (result.outcome === 'done') {
      // Every list that holds it reads differently now, as after a removal (`OwnerRemoveButton`).
      void queryClient.invalidateQueries();
      showToast({ type: 'success', ...words.done });
      onChanged();
      return;
    }

    const status = result.outcome === 'refused' ? result.status : null;

    if (status !== null && gotNoAnswer(status)) {
      showAlert({ type: 'error', ...NO_ANSWER });
      return;
    }

    // 400: something is missing or wrong on the item itself.
    const canBeEdited = status === 400;
    showAlert({
      type: 'error',
      title: words.refused,
      message: result.reason,
      buttons: canBeEdited
        ? [
            { text: 'Later', style: 'cancel' },
            { text: 'Edit it', onPress: onEdit },
          ]
        : undefined,
    });
    // Any other refusal means that it does not stand as this page says.
    if (!canBeEdited) onChanged();
  };

  const ask = (move: OfferMove) => {
    const words = wordsFor(move);
    showAlert({
      type: 'question',
      title: words.question,
      message: words.message,
      buttons: [
        { text: 'Not yet', style: 'cancel' },
        { text: words.confirm, onPress: () => void send(move) },
      ],
    });
  };

  const { move } = offer;

  return (
    <Gutter className="my-4">
      <Card>
        <View className="flex-row items-center justify-between">
          <Text className="flex-1 mr-3 text-xs font-bold uppercase tracking-widest text-content-tertiary">
            {kind === 'Housing' ? 'Your home' : `Your ${offer.noun ?? 'item'}`}
          </Text>
          {analyticsRoute ? (
            <TouchableOpacity
              onPress={() => router.push(analyticsRoute)}
              accessibilityRole="link"
              className="py-1 flex-row items-center"
            >
              <Text className="text-sm font-bold text-content-secondary">How it is doing</Text>
              <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          ) : null}
        </View>
        <Text className="text-sm text-content-secondary mt-1 leading-relaxed">{offer.standing}</Text>
        {move ? (
          <Button
            label={wordsFor(move).label}
            className="mt-3"
            isLoading={isSending}
            onPress={() => ask(move)}
          />
        ) : null}
      </Card>
      {offer.isOnOffer ? (
        <View className="mt-3">
          <PromoteEntry target={kind === 'Housing' ? 'housing' : 'marketplace'} subjectId={id} title={title} isOwner />
        </View>
      ) : null}
    </Gutter>
  );
}
