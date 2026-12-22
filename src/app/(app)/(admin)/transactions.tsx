import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';
import { canTransitionTransaction } from '@/lib/transitions/stateMachine';

export default function AdminTransactionsScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const transactions = isDevPreview ? DEV_TRANSACTIONS : [];

  const handleConfirm = (status: (typeof transactions)[number]['status']) => {
    setErrorMsg(null);
    if (!canTransitionTransaction(status, 'confirmed', 'admin')) {
      setErrorMsg(`Cannot confirm transaction from current state "${status}".`);
      return;
    }
    if (!isConfigured) {
      setErrorMsg('Transaction confirmation requires Supabase transition RPC (Phase 2/6).');
    }
  };

  return (
    <Screen>
      <Card
        title="Deal Economics, Tax & Audit Governance"
        subtitle="Commission/service-fee rules remain configurable and inactive until confirmed by the project owner. Internal partner costs stay restricted to admin/finance.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
      </Card>

      {transactions.length === 0 ? (
        <EmptyState
          title="No deals in queue"
          description="Accepted offers awaiting confirmation, tax records, or settlement updates appear here."
        />
      ) : (
        transactions.map((txn) => (
          <Card key={txn.id} title={txn.referenceCode} subtitle={txn.materialSummary}>
            <View style={styles.row}>
              <StatusBadge label={txn.status} />
              <StatusBadge label={`tax:${txn.taxTreatmentState}`} />
            </View>
            <Text style={styles.line}>Seller: {txn.sellerLabel}</Text>
            <Text style={styles.line}>Buyer: {txn.buyerLabel}</Text>
            <Text style={styles.line}>
              Qty: {txn.quantity} {txn.unit} @ ₹{txn.agreedRatePerUnit}/{txn.unit}
            </Text>
            <Text style={styles.line}>HSN: {txn.hsnCode ?? 'Pending review'}</Text>
            {txn.charges.map((c) => (
              <View key={c.id} style={styles.chargeRow}>
                <Text style={styles.chargeTitle}>{c.label}</Text>
                <Text style={styles.chargeMeta}>
                  {c.calculationBasis} • Status: {c.status}
                </Text>
              </View>
            ))}
            <Button
              label="Confirm Transaction"
              variant="outline"
              onPress={() => handleConfirm(txn.status)}
            />
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { fontSize: 13, color: Palette.steel700 },
  chargeRow: {
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Palette.steel200,
    gap: 2,
  },
  chargeTitle: { fontSize: 13, fontWeight: '700', color: Palette.steel900 },
  chargeMeta: { fontSize: 12, color: Palette.steel500 },
});
