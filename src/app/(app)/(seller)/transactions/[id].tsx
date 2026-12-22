import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, OsmLocationPreview, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import {
  type DisclosedContactPayload,
  getDisclosedCounterpartyContact,
  listTransactionsOverview,
  type TransactionOverviewItem,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';

export default function SellerTransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDevPreview, isConfigured } = useAuth();
  const [liveTxn, setLiveTxn] = useState<TransactionOverviewItem | undefined>();
  const [disclosed, setDisclosed] = useState<DisclosedContactPayload | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [loadingContact, setLoadingContact] = useState(false);

  useEffect(() => {
    if (isDevPreview || !isConfigured || !id) return;
    let active = true;
    listTransactionsOverview()
      .then((list) => {
        if (active) setLiveTxn(list.find((t) => t.id === id));
      })
      .catch(() => {
        // Handled by empty view
      });
    return () => {
      active = false;
    };
  }, [id, isConfigured, isDevPreview]);

  const txn = isDevPreview ? DEV_TRANSACTIONS.find((t) => t.id === id) : liveTxn;

  if (!txn) {
    return (
      <Screen>
        <EmptyState
          title="Transaction record not available"
          description="Connect Supabase or select an active seller transaction."
        />
      </Screen>
    );
  }

  const handleRevealContact = async () => {
    setContactError(null);
    if (!isConfigured) {
      setContactError('Contact disclosure requires connected Supabase RPC.');
      return;
    }
    setLoadingContact(true);
    try {
      const payload = await getDisclosedCounterpartyContact(txn.id);
      setDisclosed(payload);
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to disclose contact.');
    } finally {
      setLoadingContact(false);
    }
  };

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
        {contactError && <ErrorBanner message={contactError} />}
        {disclosed ? (
          <View style={styles.contactBox}>
            <Text style={styles.chargeTitle}>{disclosed.legal_name}</Text>
            <Text style={styles.line}>Address: {disclosed.exact_address || 'Not provided'}</Text>
            <Text style={styles.line}>Phone: {disclosed.primary_contact_phone || 'Not provided'}</Text>
            <Text style={styles.line}>Email: {disclosed.primary_contact_email || 'Not provided'}</Text>
          </View>
        ) : (
          isConfigured &&
          txn.contactDisclosed && (
            <Button
              label="Reveal Confirmed Buyer Contact (Logged)"
              variant="outline"
              loading={loadingContact}
              onPress={() => void handleRevealContact()}
            />
          )
        )}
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
        <OsmLocationPreview
          contactDisclosed={txn.contactDisclosed}
          pickupLat={txn.pickupLat}
          pickupLng={txn.pickupLng}
          deliveryLat={txn.deliveryLat}
          deliveryLng={txn.deliveryLng}
        />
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
  contactBox: {
    padding: Spacing.sm,
    borderRadius: 8,
    backgroundColor: Palette.steel100,
    gap: 2,
  },
  chargeRow: {
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Palette.steel200,
    gap: 2,
  },
  chargeTitle: { fontSize: 13, fontWeight: '700', color: Palette.steel900 },
  chargeMeta: { fontSize: 12, color: Palette.steel500 },
});
