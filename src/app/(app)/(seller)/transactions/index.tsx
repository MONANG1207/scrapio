import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Screen, StatusBadge } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';

export default function SellerTransactionsScreen() {
  const { isDevPreview } = useAuth();
  const transactions = isDevPreview ? DEV_TRANSACTIONS : [];

  return (
    <Screen>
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
