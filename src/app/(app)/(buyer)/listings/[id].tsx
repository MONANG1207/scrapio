import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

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
import { Palette } from '@/constants/theme';
import { listApprovedListingsPublic, submitPrivateOffer } from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS } from '@/lib/dev/sampleData';
import { submitOfferSchema } from '@/lib/validation/schemas';
import type { ScrapListing } from '@/types/domain';

export default function BuyerListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDevPreview, isConfigured } = useAuth();
  const [liveListing, setLiveListing] = useState<ScrapListing | undefined>();

  useEffect(() => {
    if (isDevPreview || !isConfigured || !id) return;
    let active = true;
    listApprovedListingsPublic()
      .then((lots) => {
        if (active) setLiveListing(lots.find((l) => l.id === id));
      })
      .catch(() => {
        // Handled by empty view
      });
    return () => {
      active = false;
    };
  }, [id, isConfigured, isDevPreview]);

  const listing = isDevPreview ? DEV_LISTINGS.find((l) => l.id === id) : liveListing;

  const [offeredQuantity, setOfferedQuantity] = useState('');
  const [offeredPricePerUnit, setOfferedPricePerUnit] = useState('');
  const [priceBasis, setPriceBasis] = useState('Ex-Factory (SCRAPIO-Coordinated Pickup)');
  const [validityHours, setValidityHours] = useState('48');
  const [terms, setTerms] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!listing) {
    return (
      <Screen>
        <EmptyState
          title="Listing unavailable"
          description="Connect Supabase or select an approved industrial lot to inspect details."
        />
      </Screen>
    );
  }

  const handleSubmitOffer = async () => {
    setSubmitError(null);
    setSubmitSuccess(null);
    const parsed = submitOfferSchema.safeParse({
      offeredQuantity,
      offeredPricePerUnit,
      priceBasis,
      validityHours,
      terms,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        offeredQuantity: flat.offeredQuantity?.[0],
        offeredPricePerUnit: flat.offeredPricePerUnit?.[0],
        priceBasis: flat.priceBasis?.[0],
        validityHours: flat.validityHours?.[0],
        terms: flat.terms?.[0],
      });
      return;
    }

    if (parsed.data.offeredQuantity > listing.remainingQuantity) {
      setErrors({
        offeredQuantity: `Cannot exceed remaining available quantity (${listing.remainingQuantity} ${listing.unit}).`,
      });
      return;
    }

    setErrors({});
    if (!isConfigured) {
      setSubmitError(
        'Offer validated locally (including partial-quantity check), but requires connected Supabase RPC to persist.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitPrivateOffer({
        listingId: listing.id,
        offeredQuantity: parsed.data.offeredQuantity,
        offeredPricePerUnit: parsed.data.offeredPricePerUnit,
        priceBasis: parsed.data.priceBasis,
        validityHours: parsed.data.validityHours,
        terms: parsed.data.terms,
      });
      setSubmitSuccess('Private offer submitted with server-enforced expiry.');
      router.replace('/(app)/(buyer)/offers');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Offer submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Card title={listing.title} subtitle={listing.sellerPublicLabel}>
        <StatusBadge label={listing.status} />
        <Text style={styles.body}>{listing.description}</Text>
        <Text style={styles.meta}>
          Remaining Quantity: {listing.remainingQuantity} / {listing.originalQuantity}{' '}
          {listing.unit}
        </Text>
        <Text style={styles.meta}>Broad Location: {listing.broadLocation}</Text>
        <Text style={styles.meta}>Pickup Window: {listing.availabilityWindow}</Text>
      </Card>

      <Card
        title="Submit Private Offer"
        subtitle="Offers create an immutable negotiation trail with server-enforced expiry.">
        {submitError && <ErrorBanner message={submitError} />}
        {submitSuccess && <SuccessBanner message={submitSuccess} />}
        <Input
          label={`Offered Quantity (${listing.unit})`}
          value={offeredQuantity}
          onChangeText={setOfferedQuantity}
          keyboardType="decimal-pad"
          placeholder={`Max ${listing.remainingQuantity}`}
          error={errors.offeredQuantity}
        />
        <Input
          label={`Offered Price per ${listing.unit} (INR)`}
          value={offeredPricePerUnit}
          onChangeText={setOfferedPricePerUnit}
          keyboardType="decimal-pad"
          error={errors.offeredPricePerUnit}
        />
        <Input
          label="Price Basis"
          value={priceBasis}
          onChangeText={setPriceBasis}
          error={errors.priceBasis}
        />
        <Input
          label="Offer Validity (Hours — configurable default)"
          value={validityHours}
          onChangeText={setValidityHours}
          keyboardType="number-pad"
          error={errors.validityHours}
        />
        <Input
          label="Commercial Terms & Inspection Notes"
          value={terms}
          onChangeText={setTerms}
          multiline
          numberOfLines={3}
          error={errors.terms}
        />
        <Button label="Submit Offer" loading={submitting} onPress={() => void handleSubmitOffer()} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 14, lineHeight: 20, color: Palette.steel700 },
  meta: { fontSize: 12, color: Palette.steel500 },
});
