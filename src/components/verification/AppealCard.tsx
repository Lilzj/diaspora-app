import React from 'react';
import { Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { Notice, type NoticeTone } from '@/components/Notice';
import { StatusPill, type StatusTone } from '@/components/StatusPill';
import { dateWords } from '@/lib/domain/date-words';
import { countNoun } from '@/lib/domain/value-words';
import type { AppealStatus, AppealType, WireAppeal } from '@/types/trust';

/** What an appeal is about. `Money` is a frozen wallet or a refund that was turned down, and the appeal does not say which. */
const NAMES: Record<AppealType, string> = {
  Verification: 'Verification appeal',
  Content: 'Content appeal',
  Suspension: 'Suspension appeal',
  Publishing: 'Publishing appeal',
  RewardHold: 'Points hold appeal',
  Money: 'Wallet or refund appeal',
};

/**
 * Where an appeal stands, in words (24 Dec 2026).
 *
 * It was drawn as six steps, and they are not steps: upheld and not upheld are two answers to one question, so a refusal
 * looked further along than a success.
 */
const STANDING: Record<AppealStatus, { label: string; tone: StatusTone; says?: string }> = {
  Pending: { label: 'Waiting', tone: 'pending', says: 'It is waiting for a reviewer.' },
  UnderReview: { label: 'Being looked at', tone: 'pending', says: 'A reviewer is looking at it.' },
  Escalated: {
    label: 'Senior review',
    tone: 'pending',
    says: 'It was passed to a senior reviewer, and has not been decided yet.',
  },
  Approved: { label: 'Upheld', tone: 'positive' },
  Rejected: { label: 'Not upheld', tone: 'negative' },
  Withdrawn: { label: 'Withdrawn', tone: 'neutral', says: 'You withdrew it.' },
};

/** Those that nobody has decided yet: `Appeal.IsOpen`. While there is one, the server takes no other about the same thing. */
const OPEN: readonly AppealStatus[] = ['Pending', 'UnderReview', 'Escalated'];

export const isOpenAppeal = (appeal: WireAppeal) => OPEN.includes(appeal.status);

/** The two answers, by the titles of the server's own notices, so that the member knows them again. */
const ANSWERS: Partial<Record<AppealStatus, { tone: NoticeTone; title: string }>> = {
  Approved: { tone: 'success', title: 'Your appeal was upheld' },
  Rejected: { tone: 'error', title: 'Your appeal was not upheld' },
};

/** One of the member's appeals: what it is about, where it stands, and what they wrote. */
export function AppealCard({ appeal }: { appeal: WireAppeal }) {
  // A newer server may know a kind or a status that this app does not.
  const name = NAMES[appeal.type] ?? 'Appeal';
  const standing = STANDING[appeal.status] ?? { label: appeal.status, tone: 'neutral' };
  const answer = ANSWERS[appeal.status];

  const dates = [`Filed on ${dateWords(appeal.createdAt)}`];
  if (appeal.resolvedAt) dates.push(`${answer ? 'Answered' : standing.label} on ${dateWords(appeal.resolvedAt)}`);
  if (appeal.isCorrectionRequest) dates.push('Correction request');
  if (appeal.evidenceCount > 0) {
    dates.push(`${appeal.evidenceCount} ${countNoun(appeal.evidenceCount, 'evidence item')}`);
  }

  return (
    <Card padding="lg" className="mb-4">
      <View className="flex-row flex-wrap justify-between items-center gap-x-3 gap-y-1.5 mb-2">
        <Text className="text-sm font-bold text-content-primary">{name}</Text>
        <StatusPill label={standing.label} tone={standing.tone} className="self-center" />
      </View>

      <Text className="text-xs text-content-muted font-semibold mb-3">{dates.join(' · ')}</Text>

      {/* The server fills in `explanation` before anybody has looked, so only an answer shows it. */}
      {answer ? (
        <Notice tone={answer.tone} title={answer.title} compact className="mb-3">
          {appeal.explanation ?? 'No reason was recorded.'}
        </Notice>
      ) : standing.says ? (
        <Text className="text-sm text-content-secondary mb-3">{standing.says}</Text>
      ) : null}

      <Text className="text-xs font-bold text-content-strong mb-1">Your justification:</Text>
      <Text className="text-xs text-content-muted leading-relaxed bg-surface-background/50 p-2.5 rounded-lg border border-faint">
        {appeal.reason}
      </Text>
    </Card>
  );
}
