// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Transaction detail (Frontend Phase 5)
//
// **There is no `GET /transactions/{id}`.** B15 serves the list and the ledger;
// a single transaction has no route of its own. GAP-07.
//
// So this screen composes what the platform does expose: the transaction from
// the list it is already holding, and — because a transaction is a *header*
// over the entries that moved the money — the ledger entries carrying the same
// `transactionId`. The statement is cursor-paged, so the entries are found by
// walking pages until the transaction's own `entryCount` is satisfied or the
// statement runs out. That is bounded work with a stated ceiling, not an
// unbounded scan.
//
// **No internal identifier is rendered as though it were a reference.** §8 is
// explicit. `transactionId` is a database key; what a member quotes to support
// is the payment's reference or the receipt reference, and only those are shown
// as copyable.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import {
  AccessGate,
  AmountDisplay,
  FinancialErrorInline,
  FinancialErrorView,
  LedgerEntryRow,
  StatusBanner,
} from '@/components/financial';
import { useLedger, usePrimaryWallet, useTransactions } from '@/hooks/financial';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import {
  describeSubjectType,
  describeTransactionType,
  presentTransactionStatus,
} from '@/lib/domain/financial-status';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import { formatRelativeTime } from '@/utils/format';
import { Card } from '@/components/Card';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { useScreenGutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';

/** How many statement pages to walk looking for a transaction's entries. */
const MAX_LEDGER_PAGES = 4;

/** The list read, held while the app believes it is offline: no answer yet, and no failure. */
const HELD_READ = new FinancialError({
  kind: 'offline',
  message: 'You are offline.',
  hint: 'This transaction will open by itself when you are back online.',
  isRetryable: false,
  isTerminal: false,
  isIndeterminate: false,
});

export default function TransactionDetailScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const transactionsQuery = useTransactions(undefined, 50);
  const primary = usePrimaryWallet();
  const { wallet } = primary;
  const ledgerQuery = useLedger(wallet?.walletId);

  // `useTransactions` sends nothing to an account below this, so the list it ends with is not an
  // answer either: say why, as the transactions screen does.
  const refusal = useMemo(
    () => checkAccess(FinancialPermissions.WalletRead, accountState, isAuthenticated),
    [accountState, isAuthenticated]
  );

  const transaction = useMemo(
    () => transactionsQuery.data?.find((item) => item.transactionId === id),
    [transactionsQuery.data, id]
  );

  /**
   * The entries this transaction produced.
   *
   * Walks at most `MAX_LEDGER_PAGES`, and pulls the next page only while the
   * count found is short of what the transaction says it has. A transaction
   * older than four pages of statement shows its header without its entries
   * rather than fetching the whole ledger to find two rows.
   */
  const entries = useMemo(() => {
    const pages = ledgerQuery.data?.pages ?? [];
    return pages
      .slice(0, MAX_LEDGER_PAGES)
      .flatMap((page) => page.entries)
      .filter((entry) => entry.transactionId === id);
  }, [ledgerQuery.data, id]);

  const needsMorePages =
    transaction != null &&
    entries.length < transaction.entryCount &&
    (ledgerQuery.data?.pages.length ?? 0) < MAX_LEDGER_PAGES &&
    ledgerQuery.hasNextPage === true;

  // Not after a failure: a page that failed would be asked for again on every render.
  React.useEffect(() => {
    if (needsMorePages && !ledgerQuery.isFetchingNextPage && !ledgerQuery.isError) {
      void ledgerQuery.fetchNextPage();
    }
  }, [needsMorePages, ledgerQuery]);

  // Why the entries are not on screen, when a read says so. The statement walk is "further back
  // than this screen loads" only once it was read to its end: a wallet or a statement that failed
  // to load, or has not yet, said that too (20 Dec 2026).
  const entriesProblem = primary.error ?? (ledgerQuery.isError ? (ledgerQuery.error as FinancialError) : null);
  const entriesWalked = ledgerQuery.isSuccess && !needsMorePages && !ledgerQuery.isFetchingNextPage;
  const retryEntries = () => (primary.error ? primary.refetch() : void ledgerQuery.refetch());

  if (!refusal.allowed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Transaction" showBack />
        <AccessGate refusal={refusal} />
      </SafeAreaView>
    );
  }

  if (transactionsQuery.isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Transaction" showBack />
        <View className="flex-1 items-center justify-center">
          <Text style={{ color: tokens.color.text.placeholder }} className="text-sm font-semibold">
            Loading…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // There is no transaction to show. That the member's list was read without it is the only thing
  // that says it is not there; a list that failed, or is held while the app believes it is
  // offline, says nothing about it either way. This said "We could not find that transaction"
  // for all three (20 Dec 2026).
  const unread = transactionsQuery.isError
    ? (transactionsQuery.error as FinancialError)
    : transactionsQuery.isSuccess
      ? null
      : HELD_READ;

  if (!transaction && unread) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Transaction" showBack />
        <FinancialErrorView error={unread} onRetry={() => void transactionsQuery.refetch()} />
      </SafeAreaView>
    );
  }

  if (!transaction) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Transaction" showBack />
        <FinancialErrorView
          error={
            new FinancialError({
              kind: 'notFound',
              message: 'We could not find that transaction.',
              hint: 'It may be older than the transactions this screen can reach. Your full statement goes back further.',
              isRetryable: false,
              isTerminal: true,
              isIndeterminate: false,
            })
          }
          action={{ label: 'Open statement', onPress: () => router.replace('/wallet/statement') }}
        />
      </SafeAreaView>
    );
  }

  const status = presentTransactionStatus(transaction.status);
  const { label: typeLabel } = describeTransactionType(transaction.transactionType, transaction.direction);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Transaction" showBack />

      <ScrollEndScrollView contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 40 }}>
        {/* Headline */}
        <View className="items-center py-4">
          <AmountDisplay
            value={transaction.amount}
            size="hero"
            tone={status.isSettled ? 'default' : 'muted'}
            accessibilityPrefix={typeLabel}
          />
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-sm font-semibold text-center mt-2"
          >
            {transaction.description}
          </Text>
        </View>

        <StatusBanner
          status={status}
          detail={
            transaction.status === 'Reversed'
              ? 'A correcting entry has undone this. The original stays on your statement, because the ledger is never edited.'
              : transaction.reason
          }
        />

        {/* Details */}
        <Card className="mt-4">
          <DetailRow label="Type" value={typeLabel} />
          <DetailRow label="Started" value={formatRelativeTime(transaction.occurredAt)} />
          {transaction.completedAt ? (
            <DetailRow label="Completed" value={formatRelativeTime(transaction.completedAt)} />
          ) : null}
          {transaction.subjectType ? (
            <DetailRow label="For" value={describeSubjectType(transaction.subjectType)} />
          ) : null}
          {transaction.countryCode ? (
            <DetailRow label="Country" value={transaction.countryCode} />
          ) : null}
          {/* The policy version that decided the amount. Shown because it is the
              answer to "why was I charged this", and because B15 records it on
              every priced entry precisely so somebody can be told. */}
          {transaction.policyVersion ? (
            <DetailRow label="Priced under" value={transaction.policyVersion} mono />
          ) : null}
        </Card>

        {/* Whom it went to or came from, and giving it back or asking for it back, are on the payment. */}
        {transaction.paymentIntentId ? (
          <Button
            label="See the payment"
            variant="outline"
            className="mt-4"
            onPress={() => router.push(`/wallet/payments/${transaction.paymentIntentId}`)}
          />
        ) : null}

        {/* Where the money went, entry by entry */}
        {entries.length > 0 ? (
          <>
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-base font-bold tracking-tight mt-8 mb-1"
              accessibilityRole="header"
            >
              On your statement
            </Text>
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-xs font-medium mb-3 leading-relaxed"
            >
              {entries.length === 1
                ? 'This transaction produced one entry.'
                : `This transaction produced ${entries.length} ${countNoun(entries.length, 'entry', 'entries')}.`}
            </Text>

            <Card padding="none" className="overflow-hidden">
              {entries.map((entry) => (
                <LedgerEntryRow key={entry.entryId} entry={entry} />
              ))}
            </Card>
          </>
        ) : transaction.entryCount === 0 ? null : entriesProblem ? (
          <View className="mt-6">
            <FinancialErrorInline error={entriesProblem} onRetry={retryEntries} />
          </View>
        ) : entriesWalked ? (
          <Card className="mt-6">
            <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold leading-relaxed">
              The statement entries for this transaction are further back than this screen loads.
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/wallet/statement')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Open your full statement"
              className="mt-3"
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Text style={{ color: tokens.color.text.link }} className="text-[11px] font-bold">
                Open statement
              </Text>
            </TouchableOpacity>
          </Card>
        ) : null}

        {/* A failed transaction moved nothing, and saying so removes the
            question the status alone leaves open. */}
        {transaction.status === 'Failed' ? (
          <Notice tone="info" className="mt-6">
            Nothing was taken from your balance. If you were expecting this to go through, you can try
            again from wherever you started it.
          </Notice>
        ) : null}

        <ListGroup className="mt-6">
          <SupportLink />
        </ListGroup>
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const { tokens } = useTheme();

  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      className="flex-row items-center justify-between py-2"
    >
      <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold">
        {label}
      </Text>
      <Text
        style={{ color: tokens.color.text.primary, fontFamily: mono ? 'monospace' : undefined }}
        className="text-xs font-bold flex-1 text-right ml-4"
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

function SupportLink() {
  return (
    <ListRow
      icon="help-circle-outline"
      title="Something wrong with this?"
      onPress={() => router.push('/settings/help')}
      accessibilityLabel="Get help with this transaction"
    />
  );
}
