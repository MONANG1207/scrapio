import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, EmptyState, Screen, StatusBadge } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';

export default function BuyerTransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDevPreview } = useAuth();
  const txn = isDevPreview ? DEV_TRANSACTIONS.find((t) => t.id === id) : undefined;

  if (!txn) {
    return (
      <Screen>
        <EmptyState
          title="Transaction record not available"
          description="Connect Supabase in Phase 2 to load confirmed purchase and transport records."
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Card title={txn.referenceCode} subtitle={txn.materialSummary}>
        <View style={styles.row}>
          <StatusBadge label={txn.status} />
          {txn.transportStatus && <StatusBadge label={`transport:${txn.transportStatus}`} />}
        </View>
        <Text style={styles.line}>
          Quantity: {txn.quantity} {txn.unit} • Agreed Rate: ₹{txn.agreedRatePerUnit}/{txn.unit}
        </Text>
        <Text style={styles.line}>
          Seller Contact: {txn.contactDisclosed ? txn.sellerLabel : 'Masked until operational step'}
        </Text>
      </Card>

      <Card title="SCRAPIO Transport & Weighment">
        <Text style={styles.line}>
          Planned Pickup: {txn.plannedPickupWindow ?? 'Pending SCRAPIO operations'}
        </Text>
        <Text style={styles.line}>
          Weighment:{' '}
          {txn.weighmentNetWeight
            ? `${txn.weighmentNetWeight} ${txn.weighmentUnit ?? txn.unit}`
            : 'Pending weighment'}
        </Text>
      </Card>

      <Card title="Tax, Invoice & E-Way Bill">
        <Text style={styles.line}>HSN / Tax State: {txn.hsnCode ?? 'Pending review'}</Text>
        <Text style={styles.line}>Invoice: {txn.invoiceNumber ?? 'Not yet uploaded'}</Text>
        <Text style={styles.line}>E-Way Bill: {txn.ewayBillNumber ?? 'Not yet recorded'}</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { fontSize: 13, lineHeight: 19, color: Palette.steel700 },
});
