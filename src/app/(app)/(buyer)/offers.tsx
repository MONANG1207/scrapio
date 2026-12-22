import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Screen,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import {
  listMyOffersBuyer,
  listTransactionsOverview,
  transitionEntityStatus,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_OFFERS, DEV_TRANSACTIONS } from '@/lib/dev/sampleData';
import type { OfferRecord, TransactionRecord } from '@/types/domain';

export default function BuyerOffersScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [liveOffers, setLiveOffers] = useState<OfferRecord[]>([]);
  const [liveTxns, setLiveTxns] = useState<TransactionRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reloadData = useCallback(async () => {
    if (isDevPreview || !isConfigured) return;
    const [offersList, txnsList] = await Promise.all([
      listMyOffersBuyer(),
      listTransactionsOverview(),
    ]);
    setLiveOffers(offersList);
    setLiveTxns(txnsList);
  }, [isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    Promise.all([listMyOffersBuyer(), listTransactionsOverview()])
      .then(([offersList, txnsList]) => {
        if (!active) return;
        setLiveOffers(offersList);
        setLiveTxns(txnsList);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load offers and orders.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const offers = isDevPreview ? DEV_OFFERS : liveOffers;
  const transactions = isDevPreview ? DEV_TRANSACTIONS : liveTxns;

  const handleOfferAction = async (
    offerId: string,
    target: 'withdrawn' | 'accepted' | 'rejected'
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!isConfigured) {
      setErrorMsg('Supabase backend is not connected.');
      return;
    }
    setBusyId(offerId);
    try {
      await transitionEntityStatus({
        entityType: 'offer',
        entityId: offerId,
        targetStatus: target,
      });
      await reloadData();
      setSuccessMsg(`Offer ${target}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update offer.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen>
      {errorMsg && <ErrorBanner message={errorMsg} />}
      {successMsg && <SuccessBanner message={successMsg} />}

      <Card title="My Private Offers">
        {offers.length === 0 ? (
          <EmptyState
            title="No offers submitted"
            description="Your private offers and counter-offer history appear here."
          />
        ) : (
          offers.map((offer) => {
            const canRespond =
              offer.status === 'submitted' ||
              offer.status === 'under_review' ||
              offer.status === 'countered';
            const isSellerCounter = canRespond && offer.createdByRole === 'seller';

            return (
              <View key={offer.id} style={styles.item}>
                <View style={styles.topRow}>
                  <StatusBadge label={offer.status} />
                  <Text style={styles.meta}>Expires: {offer.expiresAt.slice(0, 10)}</Text>
                </View>
                <Text style={styles.title}>{offer.listingTitle}</Text>
                <Text style={styles.meta}>
                  {offer.offeredQuantity} {offer.unit} @ ₹{offer.offeredPricePerUnit}/{offer.unit}
                </Text>
                {canRespond && isConfigured && (
                  <View style={styles.btnRow}>
                    {isSellerCounter && (
                      <Button
                        label="Accept Counter"
                        variant="secondary"
                        style={styles.flexBtn}
                        loading={busyId === offer.id}
                        onPress={() => void handleOfferAction(offer.id, 'accepted')}
                      />
                    )}
                    <Button
                      label="Withdraw"
                      variant="danger"
                      style={styles.flexBtn}
                      loading={busyId === offer.id}
                      onPress={() => void handleOfferAction(offer.id, 'withdrawn')}
                    />
                  </View>
                )}
              </View>
            );
          })
        )}
      </Card>

      <Card title="Confirmed Purchases & Transport">
        {transactions.length === 0 ? (
          <EmptyState
            title="No active purchases"
            description="Confirmed purchases and SCRAPIO delivery milestones appear here."
          />
        ) : (
          transactions.map((txn) => (
            <View key={txn.id} style={styles.item}>
              <View style={styles.topRow}>
                <StatusBadge label={txn.status} />
                {txn.transportStatus && <StatusBadge label={txn.transportStatus} />}
              </View>
              <Text style={styles.title}>{txn.referenceCode}</Text>
              <Text style={styles.meta}>{txn.materialSummary}</Text>
              <Button
                label="View Delivery & Tax Docs"
                variant="outline"
                onPress={() => router.push(`/(app)/(buyer)/transactions/${txn.id}`)}
              />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: {
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Palette.steel200,
    gap: Spacing.xs,
  },
  topRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  title: { fontSize: 15, fontWeight: '700', color: Palette.steel900 },
  meta: { fontSize: 12, color: Palette.steel500 },
  btnRow: { flexDirection: 'row', gap: Spacing.xs, marginTop: Spacing.xs },
  flexBtn: { flex: 1 },
});
