// ─────────────────────────────────────────────────────────────────────────────
// Purchases and tenancies — the screen that did not exist
//
// ── What this closes ─────────────────────────────────────────────────────────
//
// `GET /marketplace/reservations` and `GET /housing/reservations` have served a
// member's own transactions since those modules shipped, and **nothing in the
// application called either.** A member could buy something or move into a
// property and then find no record of it anywhere.
//
// It also left the ratings work unreachable. `SellerReview` and `LandlordReview`
// both gate on a completed transaction, so the only honest place to offer "rate
// this" is beside the transaction itself — and there was no such place. The
// routes existed, were tested, and no member could produce a rating through the
// app, which is why every seller and landlord star was permanently absent.
//
// ── Why one screen for two modules ───────────────────────────────────────────
//
// A member does not think of "my marketplace reservations" and "my housing
// reservations" as different things; they think of what they bought and where
// they live. `reservations-api` normalises the two wire shapes — which spell the
// id, the counterparty and the settlement date three different ways apiece — so
// this screen renders one list.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { ListState } from '@/components/ListState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { fetchMemberReservations, type MemberReservation } from '@/lib/api/reservations-api';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';

export default function MyTransactionsScreen() {
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();
  const [rows, setRows] = useState<MemberReservation[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    const { reservations, failed: fell } = await fetchMemberReservations();
    setRows(reservations);
    setFailed(fell);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Which module fell over, in the member's words. */
  const failedSentence =
    failed.includes('marketplace') && failed.includes('housing')
      ? 'We could not reach your purchases or your tenancies just now.'
      : failed.includes('marketplace')
        ? 'We could not reach your purchases just now. Any tenancies are shown below.'
        : 'We could not reach your tenancies just now. Any purchases are shown below.';

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
      <ScreenHeader title="Purchases & tenancies" />

      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        {/* A module that failed is not a module with nothing in it. Saying which
          * one fell over keeps "you have no purchases" from being printed over a
          * marketplace that simply could not be reached. Beside the other
          * module's rows it is a notice; with nothing to show it is the list's
          * error, with a way to ask again (FARCH-007, 27 Nov 2026). */}
        {failed.length > 0 && rows.length > 0 ? (
          <Card className="mt-3">
            <Text className="text-[13px] font-bold text-content-strong mb-1">
              Some of this could not be loaded
            </Text>
            <Text className="text-[11px] text-content-muted leading-relaxed">{failedSentence}</Text>
          </Card>
        ) : null}

        <ListState
          loading={isLoading}
          loadingLabel="Loading purchases and tenancies"
          error={
            failed.length > 0 && rows.length === 0
              ? { title: 'Some of this could not be loaded', message: failedSentence }
              : null
          }
          onRetry={() => void load()}
          isEmpty={rows.length === 0}
          empty={{
            icon: 'receipt-outline',
            title: 'Nothing here yet',
            message: 'Things you buy and places you rent through Diaspora will appear here.',
          }}
        >
          {rows.map((row) => (
            <Card className="mt-3" key={`${row.subject}-${row.id}`}>
              <Text className="text-[11px] font-bold text-content-muted uppercase mb-1">
                {row.subject === 'seller' ? 'Purchase' : 'Tenancy'} · {row.status}
              </Text>

              <Text className="text-[14px] font-bold text-content-strong">{row.listingTitle}</Text>

              {row.counterpartyName ? (
                <Text className="text-[11px] text-content-muted mt-0.5">
                  {row.subject === 'seller' ? 'from' : 'with'} {row.counterpartyName}
                </Text>
              ) : null}

              {/* The control exists only where the server would accept the review.
                * `isRateable` is the module's own rule — `Completed` for a
                * purchase, `Occupied` for a tenancy — so this cannot offer a
                * button that is then refused. A signed lease is deliberately not
                * enough: it is a promise, not a tenancy. */}
              {row.isRateable && row.counterpartyId ? (
                <Button
                  label={row.subject === 'seller' ? 'Rate this purchase' : 'Rate this tenancy'}
                  // Outline: the list draws it on every row it may (VI-060).
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onPress={() =>
                    router.push(
                      `/write-review?subject=${row.subject}&subjectId=${encodeURIComponent(
                        row.counterpartyId as string,
                      )}&reservationId=${encodeURIComponent(row.id)}` as never,
                    )
                  }
                />
              ) : null}
            </Card>
          ))}
        </ListState>
      </ScrollView>
    </SafeAreaView>
  );
}
