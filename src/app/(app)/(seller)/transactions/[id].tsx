import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, EmptyState, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';

export default function SellerTransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDevPreview } = useAuth();
  const txn = isDevPreview ? DEV_TRANSACTIONS.find((t) => t.id === id) : undefined;

  if (!txn) {
    return (
      <Screen>
        <EmptyState
          title="Transaction record not available"
          description="Connect Supabase in Phase 2 to load confirmed transaction and transport details."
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
          Buyer Disclosure: {txn.contactDisclosed ? txn.buyerLabel : 'Masked until operational step'}
        </Text>
      </Card>

      <Card title="SCRAPIO-Coordinated Transport & Weighment">
        <Text style={styles.line}>
          Planned Pickup: {txn.plannedPickupWindow ?? 'Pending SCRAPIO operations'}
        </Text>
        <Text style={styles.line}>
          Weighment Record:{' '}
          {txn.weighmentNetWeight
            ? `${txn.weighmentNetWeight} ${txn.weighmentUnit ?? txn.unit}`
            : 'Pending weighment'}
        </Text>
      </Card>

      <Card title="Tax, Invoices & Deal Charges">
        <Text style={styles.line}>HSN / Tax State: {txn.hsnCode ?? 'Pending review'}</Text>
        <Text style={styles.line}>Invoice: {txn.invoiceNumber ?? 'Not yet uploaded'}</Text>
        <Text style={styles.line}>E-Way Bill: {txn.ewayBillNumber ?? 'Not yet recorded'}</Text>
        <Text style={styles.line}>Settlement Status: {txn.settlementStatus}</Text>
        {txn.charges.map((c) => (
          <View key={c.id} style={styles.chargeRow}>
            <Text style={styles.chargeTitle}>{c.label}</Text>
            <Text style={styles.chargeMeta}>
              {c.calculationBasis} • Status: {c.status}
            </Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { fontSize: 13, lineHeight: 19, color: Palette.steel700 },
  chargeRow: {
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Palette.steel200,
    gap: 2,
  },
  chargeTitle: { fontSize: 13, fontWeight: '700', color: Palette.steel900 },
  chargeMeta: { fontSize: 12, color: Palette.steel500 },
});
