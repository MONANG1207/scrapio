import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_OFFERS, DEV_TRANSACTIONS } from '@/lib/dev/sampleData';

export default function BuyerOffersScreen() {
  const { isDevPreview } = useAuth();
  const offers = isDevPreview ? DEV_OFFERS : [];
  const transactions = isDevPreview ? DEV_TRANSACTIONS : [];

  return (
    <Screen>
      <Card title="My Private Offers">
        {offers.length === 0 ? (
          <EmptyState
            title="No offers submitted"
            description="Your private offers and counter-offer history appear here."
          />
        ) : (
          offers.map((offer) => (
            <View key={offer.id} style={styles.item}>
              <View style={styles.topRow}>
                <StatusBadge label={offer.status} />
                <Text style={styles.meta}>Expires: {offer.expiresAt.slice(0, 10)}</Text>
              </View>
              <Text style={styles.title}>{offer.listingTitle}</Text>
              <Text style={styles.meta}>
                {offer.offeredQuantity} {offer.unit} @ ₹{offer.offeredPricePerUnit}/{offer.unit}
              </Text>
            </View>
          ))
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
});
