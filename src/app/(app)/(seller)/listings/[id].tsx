import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Screen,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import {
  listListingOffersMasked,
  listSellerListings,
  transitionEntityStatus,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS, DEV_OFFERS } from '@/lib/dev/sampleData';
import { canTransitionOffer } from '@/lib/transitions/stateMachine';
import type { OfferRecord, ScrapListing } from '@/types/domain';

export default function SellerListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business, isDevPreview, isConfigured } = useAuth();
  const businessId = business?.id;

  const [liveListing, setLiveListing] = useState<ScrapListing | undefined>();
  const [liveOffers, setLiveOffers] = useState<OfferRecord[]>([]);
  const [counterRate, setCounterRate] = useState('');
  const [counterNotes, setCounterNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reloadDetail = useCallback(async () => {
    if (isDevPreview || !isConfigured || !businessId || !id) return;
    const [allListings, offersList] = await Promise.all([
      listSellerListings(businessId),
      listListingOffersMasked(id),
    ]);
    setLiveListing(allListings.find((l) => l.id === id));
    setLiveOffers(offersList);
  }, [businessId, id, isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured || !businessId || !id) return;
    let active = true;
    Promise.all([listSellerListings(businessId), listListingOffersMasked(id)])
      .then(([allListings, offersList]) => {
        if (!active) return;
        setLiveListing(allListings.find((l) => l.id === id));
        setLiveOffers(offersList);
      })
      .catch((err) => {
        if (active) {
          setActionError(err instanceof Error ? err.message : 'Unable to load listing details.');
        }
      });
    return () => {
      active = false;
    };
  }, [businessId, id, isConfigured, isDevPreview]);

  const listing = isDevPreview ? DEV_LISTINGS.find((l) => l.id === id) : liveListing;
  const offers = isDevPreview ? DEV_OFFERS.filter((o) => o.listingId === id) : liveOffers;

  if (!listing) {
    return (
      <Screen>
        <EmptyState
          title="Listing unavailable"
          description="Connect Supabase or select an active seller listing to view details."
        />
      </Screen>
    );
  }

  const handleListingTransition = async (target: 'submitted' | 'closed') => {
    setActionError(null);
    setActionSuccess(null);
    if (!isConfigured) {
      setActionError('Supabase backend is not connected.');
      return;
    }
    setBusy(true);
    try {
      await transitionEntityStatus({
        entityType: 'listing',
        entityId: listing.id,
        targetStatus: target,
      });
      await reloadDetail();
      setActionSuccess(`Listing status updated to ${target}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update listing status.');
    } finally {
      setBusy(false);
    }
  };

  const handleOfferDecision = async (
    offerId: string,
    decision: 'accepted' | 'rejected' | 'countered'
  ) => {
    setActionError(null);
    setActionSuccess(null);
    const target = offers.find((o) => o.id === offerId);
    if (!target) return;

    if (!canTransitionOffer(target.status, decision, 'seller', target.expiresAt)) {
      setActionError('Transition rejected: offer cannot move to that state or has expired.');
      return;
    }
    if (decision === 'countered') {
      const parsedPrice = Number(counterRate);
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        setActionError('Enter a valid counter-offer rate per unit before sending.');
        return;
      }
    }
    if (!isConfigured) {
      setActionError(
        `Offer ${decision} validated locally, but requires Supabase transition RPC to persist.`
      );
      return;
    }

    setBusy(true);
    try {
      const res = await transitionEntityStatus({
        entityType: 'offer',
        entityId: offerId,
        targetStatus: decision,
        metadata:
          decision === 'countered'
            ? {
                offered_price_per_unit: Number(counterRate),
                terms: counterNotes.trim() || target.terms,
              }
            : {},
      });
      await reloadDetail();
      if (decision === 'accepted') {
        setActionSuccess(
          `Offer accepted! Transaction ${String(res.reference_code ?? '')} created for admin confirmation.`
        );
      } else if (decision === 'countered') {
        setCounterRate('');
        setCounterNotes('');
        setActionSuccess('Counter-offer recorded with immutable revision history.');
      } else {
        setActionSuccess('Offer rejected.');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Offer decision failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Card title={listing.title} subtitle={listing.categoryName}>
        <StatusBadge label={listing.status} />
        <Text style={styles.body}>{listing.description}</Text>
        <Text style={styles.meta}>Grade: {listing.gradeOrCondition}</Text>
        <Text style={styles.meta}>
          Remaining: {listing.remainingQuantity} / {listing.originalQuantity} {listing.unit}
        </Text>
        <Text style={styles.meta}>Pickup Window: {listing.availabilityWindow}</Text>
        {(listing.status === 'draft' || listing.status === 'changes_requested') && (
          <Button
            label="Submit for Admin Review"
            loading={busy}
            onPress={() => void handleListingTransition('submitted')}
          />
        )}
        {(listing.status === 'approved' || listing.status === 'draft') && (
          <Button
            label="Close Listing"
            variant="danger"
            loading={busy}
            onPress={() => void handleListingTransition('closed')}
          />
        )}
      </Card>

      <Card
        title="Buyer Offers"
        subtitle="Buyer identities remain masked until transaction confirmation.">
        {actionError && <ErrorBanner message={actionError} />}
        {actionSuccess && <SuccessBanner message={actionSuccess} />}
        <Input
          label="Counter-Offer Rate per Unit (INR, Optional)"
          value={counterRate}
          onChangeText={setCounterRate}
          keyboardType="decimal-pad"
          placeholder="Enter rate only if countering"
        />
        <Input
          label="Counter-Offer Terms Note (Optional)"
          value={counterNotes}
          onChangeText={setCounterNotes}
          placeholder="e.g. Ex-Factory, 100% advance before loading"
        />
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
              {offer.status !== 'accepted' &&
                offer.status !== 'rejected' &&
                offer.status !== 'countered' &&
                offer.status !== 'withdrawn' &&
                offer.status !== 'expired' && (
                  <View style={styles.btnRow}>
                    <Button
                      label="Accept"
                      variant="secondary"
                      style={styles.flexBtn}
                      loading={busy}
                      onPress={() => void handleOfferDecision(offer.id, 'accepted')}
                    />
                    <Button
                      label="Counter"
                      variant="outline"
                      style={styles.flexBtn}
                      loading={busy}
                      onPress={() => void handleOfferDecision(offer.id, 'countered')}
                    />
                    <Button
                      label="Reject"
                      variant="danger"
                      style={styles.flexBtn}
                      loading={busy}
                      onPress={() => void handleOfferDecision(offer.id, 'rejected')}
                    />
                  </View>
                )}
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
  btnRow: { flexDirection: 'row', gap: Spacing.xs, marginTop: Spacing.xs },
  flexBtn: { flex: 1 },
});
