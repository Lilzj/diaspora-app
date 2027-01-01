// ─────────────────────────────────────────────────────────────────────────────
// What an organisation has (1 Jan 2027)
//
// What people paid for its events, who paid it, and who took it out. Its owners
// and administrators see it. Only an owner takes money out, into their own
// wallet, and everybody else who runs it is told.
//
// Who may do what is the server's answer. It says in words why somebody may not,
// so nothing here works that out from a role.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Button } from '@/components/Button';
import { ListState } from '@/components/ListState';
import { Notice } from '@/components/Notice';
import { CommunityScreen, SecondaryButton } from '@/components/community';
import {
  AccessGate,
  AmountInput,
  FinancialErrorInline,
  PaymentConfirmButton,
  TransactionRow,
  WalletBalanceCard,
  useParsedAmount,
} from '@/components/financial';
import { Gutter } from '@/components/layout/gutter';
import { ModalScreen } from '@/components/overlays/AppModal';
import { useSchemeColours } from '@/design-system';
import {
  useCurrencies,
  useOrganizationTransactions,
  useOrganizationWallet,
  useTakeOutOfOrganizationWallet,
} from '@/hooks/financial';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import { formatMoney, isGreaterThan, isZero } from '@/lib/domain/money';
import { toFinancialError, type FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { Money, OrganizationTransaction, Transaction, Wallet } from '@/types/financial';

/** Who changed it, as the row says it. Nothing for what staff or the platform did. */
function whoWords({ by, transaction }: OrganizationTransaction): string | undefined {
  if (!by) return undefined;
  return transaction.direction === 'Debit' ? `By ${by.name}` : `From ${by.name}`;
}

/** An owner reads the same entry in their own wallet, where it says which organisation it came from. */
function asReadHere({ transaction }: OrganizationTransaction): Transaction {
  return transaction.transactionType === 'InternalTransfer' ? { ...transaction, description: 'Taken out' } : transaction;
}

export default function OrganizationWalletScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colours = useSchemeColours();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const wallet = useOrganizationWallet(id);
  const history = useOrganizationTransactions(id);
  const [takingFrom, setTakingFrom] = useState<Wallet | null>(null);

  const access = checkAccess(FinancialPermissions.WalletRead, accountState, isAuthenticated);
  const refresh = () => {
    void wallet.refetch();
    void history.refetch();
  };

  const renderRow = useCallback(({ item }: ListRenderItemInfo<OrganizationTransaction>) => {
    const payment = item.transaction.paymentIntentId;

    return (
      <TransactionRow
        transaction={asReadHere(item)}
        who={whoWords(item)}
        spansScreen
        onPress={payment ? () => router.push(`/wallet/payments/${payment}`) : undefined}
      />
    );
  }, []);

  if (!access.allowed) {
    return (
      <CommunityScreen title="Wallet">
        <AccessGate refusal={access} />
      </CommunityScreen>
    );
  }

  const held = wallet.data;
  const historyFailed = history.isError && history.rows.length === 0;

  return (
    <CommunityScreen
      title="Wallet"
      subtitle={held?.name}
      load={{
        isLoading: wallet.isLoading,
        error: wallet.isError && !held ? toFinancialError(wallet.error) : null,
        onRetry: refresh,
        onRefresh: refresh,
        isRefreshing: wallet.isRefetching,
      }}
      list={{
        data: history.rows,
        keyExtractor: (row) => row.transaction.transactionId,
        renderItem: renderRow,
        // A history that could not be read is not an empty one.
        ListEmptyComponent: historyFailed ? (
          <Gutter>
            <FinancialErrorInline
              error={toFinancialError(history.error)}
              onRetry={() => void history.refetch()}
            />
          </Gutter>
        ) : history.isLoading ? null : (
          <Gutter>
            <ListState
              isEmpty
              empty={{
                icon: 'wallet-outline',
                title: 'Nobody has paid yet',
                message:
                  'What people pay for the events of this organisation arrives here. An event needs a price for that.',
              }}
            />
          </Gutter>
        ),
        ListFooterComponent: history.hasNextPage ? (
          <Gutter className="my-4">
            {history.isFetchingNextPage ? (
              <View className="py-4 items-center" accessibilityLabel="Loading more">
                <ActivityIndicator size="small" color={colours['content-muted']} />
              </View>
            ) : (
              <SecondaryButton label="Show more" onPress={() => void history.fetchNextPage()} />
            )}
          </Gutter>
        ) : null,
      }}
    >
      {held ? (
        <Gutter className="pt-4 pb-5" style={{ gap: 16 }}>
          {held.wallets.map((one) => (
            <OneWallet
              key={one.walletId}
              wallet={one}
              onTakeOut={held.canTakeOut ? () => setTakingFrom(one) : undefined}
            />
          ))}
          {held.refusalMessage && held.wallets.length > 0 ? (
            <Text className="text-xs font-semibold text-content-muted text-center leading-relaxed">
              {held.refusalMessage}
            </Text>
          ) : null}
        </Gutter>
      ) : null}

      {held && takingFrom ? (
        <TakeOutSheet
          organizationId={held.organizationId}
          name={held.name}
          // Its balance now, which may not be what it was when the sheet was opened.
          available={held.wallets.find((one) => one.walletId === takingFrom.walletId)?.available ?? takingFrom.available}
          onClose={() => setTakingFrom(null)}
        />
      ) : null}
    </CommunityScreen>
  );
}

function OneWallet({ wallet, onTakeOut }: { wallet: Wallet; onTakeOut?: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <WalletBalanceCard wallet={wallet} />
      {wallet.status === 'Frozen' ? (
        <Notice
          tone="warning"
          title="This wallet is frozen"
          actions={[
            {
              label: 'Appeal',
              onPress: () =>
                router.push({
                  pathname: '/profile/appeals',
                  params: { type: 'Money', targetId: wallet.walletId },
                }),
            },
          ]}
        >
          {wallet.statusReason ? `${wallet.statusReason.replace(/[.\s]+$/, '')}. ` : ''}Nobody can pay into it, and no money
          can leave it, until the freeze is lifted.
        </Notice>
      ) : null}
      {onTakeOut && wallet.status === 'Active' && !isZero(wallet.available) ? (
        <Button label={`Take out ${wallet.currency}`} variant="outline" onPress={onTakeOut} />
      ) : null}
    </View>
  );
}

function TakeOutSheet({
  organizationId,
  name,
  available,
  onClose,
}: {
  organizationId: string;
  name: string;
  available: Money;
  onClose: () => void;
}) {
  const { data: currencies } = useCurrencies();
  const { showToast } = useNotification();
  const takeOut = useTakeOutOfOrganizationWallet(organizationId);

  const [amountText, setAmountText] = useState('');
  const [error, setError] = useState<FinancialError | null>(null);

  const amount = useParsedAmount(amountText, available.currency, currencies);
  const tooMuch = amount !== null && isGreaterThan(amount, available);
  const isReady = amount !== null && !isZero(amount) && !tooMuch;

  const handleTakeOut = async () => {
    if (!amount || !isReady) return;
    setError(null);

    try {
      await takeOut.mutateAsync(amount);
      onClose();
      showToast({
        type: 'success',
        title: `You took ${formatMoney(amount)} out`,
        message: 'It is in your own wallet now.',
      });
    } catch (cause) {
      setError(toFinancialError(cause, 'mutating'));
    }
  };

  return (
    <ModalScreen
      visible
      onClose={onClose}
      title="Take money out"
      closeDisabled={takeOut.isPending}
      footer={
        <PaymentConfirmButton
          label="Take out"
          amount={isReady ? amount : null}
          onPress={() => void handleTakeOut()}
          isSubmitting={takeOut.isPending}
          disabled={!isReady}
        />
      }
    >
      <Text className="text-sm text-content-secondary mb-5 leading-relaxed">
        There is {formatMoney(available)} in the wallet of {name}. What you take out is in your own wallet at once.
        Everybody else who runs the organisation is told, and its wallet shows that it was you.
      </Text>

      <AmountInput
        value={amountText}
        onChangeText={setAmountText}
        currency={available.currency}
        currencies={currencies}
        label="How much"
        error={tooMuch ? `There is ${formatMoney(available)} in the wallet.` : null}
      />

      <Text className="text-xs font-semibold text-content-muted mt-3 leading-relaxed">
        Leave enough for anybody who may ask for their money back. Only what is still in this wallet can be given back.
      </Text>

      {error ? (
        <View className="mt-5">
          <FinancialErrorInline error={error} />
        </View>
      ) : null}
    </ModalScreen>
  );
}
