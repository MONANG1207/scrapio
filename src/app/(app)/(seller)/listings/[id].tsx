import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS, DEV_OFFERS } from '@/lib/dev/sampleData';
import { canTransitionOffer } from '@/lib/transitions/stateMachine';

export default function SellerListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDevPreview, isConfigured } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);

  const listing = isDevPreview ? DEV_LISTINGS.find((l) => l.id === id) : undefined;
  const offers = isDevPreview ? DEV_OFFERS.filter((o) => o.listingId === id) : [];

  if (!listing) {
    return (
      <Screen>
        <EmptyState
          title="Listing unavailable"
          description="Connect Supabase in Phase 2 to load live seller listing records."
        />
      </Screen>
    );
  }

  const handleOfferDecision = (offerId: string, decision: 'accepted' | 'rejected') => {
    setActionError(null);
    const target = offers.find((o) => o.id === offerId);
    if (!target) return;
    if (!canTransitionOffer(target.status, decision, 'seller', target.expiresAt)) {
      setActionError('Transition rejected: offer cannot move to that state or has expired.');
      return;
    }
    if (!isConfigured) {
      setActionError(
        `Offer ${decision} validated locally, but requires Supabase transition RPC (Phase 2/5) to persist.`
      );
    }
  };

  return (
    <Screen>
      <Card title={listing.title} subtitle={listing.categoryName}>
        <StatusBadge label={listing.status} />
        <Text style={styles.body}>{listing.description}</Text>
        <Text style={styles.meta}>Grade: {listing.gradeOrCondition}</Text>
        <Text style={styles.meta}>
          Remaining: {listing.remainingQuantity} / {listing.originalQuantity} {listing.unit}
        </Text>
        <Text style={styles.meta}>Pickup Window: {listing.availabilityWindow}</Text>
      </Card>

      <Card
        title="Buyer Offers"
        subtitle="Buyer identities remain masked until transaction confirmation.">
        {actionError && <ErrorBanner message={actionError} />}
        {offers.length === 0 ? (
          <EmptyState
            title="No offers yet"
            description="Offers submitted by approved industrial buyers appear here."
          />
        ) : (
          offers.map((offer) => (
            <View key={offer.id} style={styles.offerBox}>
              <View style={styles.topRow}>
                <StatusBadge label={offer.status} />
                <Text style={styles.meta}>Expires: {offer.expiresAt.slice(0, 10)}</Text>
              </View>
              <Text style={styles.offerTitle}>{offer.buyerPublicLabel}</Text>
              <Text style={styles.offerQty}>
                {offer.offeredQuantity} {offer.unit} @ ₹{offer.offeredPricePerUnit}/{offer.unit} (
                {offer.priceBasis})
              </Text>
              <Text style={styles.meta}>{offer.terms}</Text>
              <View style={styles.btnRow}>
                <Button
                  label="Accept"
                  variant="secondary"
                  style={styles.flexBtn}
                  onPress={() => handleOfferDecision(offer.id, 'accepted')}
                />
                <Button
                  label="Reject"
                  variant="danger"
                  style={styles.flexBtn}
                  onPress={() => handleOfferDecision(offer.id, 'rejected')}
                />
              </View>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 14, lineHeight: 20, color: Palette.steel700 },
  meta: { fontSize: 12, color: Palette.steel500 },
  offerBox: {
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Palette.steel200,
    gap: Spacing.xs,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  offerTitle: { fontSize: 14, fontWeight: '700', color: Palette.steel900 },
  offerQty: { fontSize: 13, fontWeight: '600', color: Palette.brandPrimary },
  btnRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  flexBtn: { flex: 1 },
});
