import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Input, Screen, StatusBadge } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS } from '@/lib/dev/sampleData';
import { submitOfferSchema } from '@/lib/validation/schemas';

export default function BuyerListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDevPreview, isConfigured } = useAuth();
  const listing = isDevPreview ? DEV_LISTINGS.find((l) => l.id === id) : undefined;

  const [offeredQuantity, setOfferedQuantity] = useState('');
  const [offeredPricePerUnit, setOfferedPricePerUnit] = useState('');
  const [priceBasis, setPriceBasis] = useState('Ex-Factory (SCRAPIO-Coordinated Pickup)');
  const [validityHours, setValidityHours] = useState('48');
  const [terms, setTerms] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!listing) {
    return (
      <Screen>
        <EmptyState
          title="Listing unavailable"
          description="Connect Supabase in Phase 2 to view live approved industrial lots."
        />
      </Screen>
    );
  }

  const handleSubmitOffer = () => {
    setSubmitError(null);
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
        'Offer validated locally (including partial-quantity check), but requires Supabase RPC (Phase 2/5) to persist.'
      );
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
        <Button label="Submit Offer" onPress={handleSubmitOffer} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 14, lineHeight: 20, color: Palette.steel700 },
  meta: { fontSize: 12, color: Palette.steel500 },
});
