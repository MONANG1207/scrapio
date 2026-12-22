import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Screen, StatusBadge } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { listTransactionsOverview, type TransactionOverviewItem } from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';

export default function SellerTransactionsScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [liveTxns, setLiveTxns] = useState<TransactionOverviewItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    listTransactionsOverview()
      .then((list) => {
        if (active) setLiveTxns(list);
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load transactions.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const transactions = isDevPreview ? DEV_TRANSACTIONS : liveTxns;

  return (
    <Screen>
      {loadError && <ErrorBanner message={loadError} />}
      {transactions.length === 0 ? (
        <EmptyState
          title="No confirmed transactions"
          description="Confirmed B2B deals, SCRAPIO transport updates, weighment, and tax records appear here."
        />
      ) : (
        transactions.map((txn) => (
          <Card key={txn.id} title={txn.referenceCode} subtitle={txn.materialSummary}>
            <View style={styles.row}>
              <StatusBadge label={txn.status} />
              {txn.transportStatus && <StatusBadge label={`transport:${txn.transportStatus}`} />}
            </View>
            <Text style={styles.meta}>
              Quantity: {txn.quantity} {txn.unit} • Rate: ₹{txn.agreedRatePerUnit}/{txn.unit}
            </Text>
            <Text style={styles.meta}>
              Planned Pickup: {txn.plannedPickupWindow ?? 'Pending operations scheduling'}
            </Text>
            <Button
              label="View Deal, Tax & Transport"
              variant="outline"
              onPress={() => router.push(`/(app)/(seller)/transactions/${txn.id}`)}
            />
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  meta: { fontSize: 13, color: Palette.steel700 },
});
