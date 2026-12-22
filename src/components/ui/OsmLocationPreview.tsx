import * as WebBrowser from 'expo-web-browser';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Palette, Radius, Spacing } from '@/constants/theme';

interface OsmLocationPreviewProps {
  contactDisclosed: boolean;
  pickupLat?: number | null;
  pickupLng?: number | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
}

/**
 * Authorized OpenStreetMap location viewer (free-tier, zero paid Maps SDKs).
 * Coordinates are shown strictly after deal confirmation; no live GPS tracking claims.
 */
export function OsmLocationPreview({
  contactDisclosed,
  pickupLat,
  pickupLng,
  deliveryLat,
  deliveryLng,
}: OsmLocationPreviewProps) {
  if (!contactDisclosed) {
    return (
      <View style={styles.box}>
        <Text style={styles.title}>Facility Map Preview (Masked)</Text>
        <Text style={styles.muted}>
          Exact pickup and destination coordinates unlock only after SCRAPIO confirms the transaction.
        </Text>
      </View>
    );
  }

  const hasPickup = pickupLat != null && pickupLng != null;
  const hasDelivery = deliveryLat != null && deliveryLng != null;

  const openOsmPin = async (lat: number, lng: number) => {
    const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=14/${lat}/${lng}`;
    await WebBrowser.openBrowserAsync(url);
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Authorized Facility Locations (OpenStreetMap)</Text>
      <Text style={styles.muted}>
        Static facility coordinates coordinated by SCRAPIO operations (no live GPS telemetry).
      </Text>
      {hasPickup ? (
        <Button
          label={`Open Pickup Location (${pickupLat.toFixed(4)}, ${pickupLng.toFixed(4)})`}
          variant="outline"
          onPress={() => void openOsmPin(pickupLat, pickupLng)}
        />
      ) : (
        <Text style={styles.muted}>Pickup coordinates not yet attached by operations.</Text>
      )}
      {hasDelivery ? (
        <Button
          label={`Open Delivery Location (${deliveryLat.toFixed(4)}, ${deliveryLng.toFixed(4)})`}
          variant="outline"
          onPress={() => void openOsmPin(deliveryLat, deliveryLng)}
        />
      ) : (
        <Text style={styles.muted}>Delivery coordinates not yet attached by operations.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.steel200,
    backgroundColor: Palette.steel100,
    gap: Spacing.xs,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Palette.steel900,
  },
  muted: {
    fontSize: 12,
    lineHeight: 18,
    color: Palette.steel500,
  },
});
