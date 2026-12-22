import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Screen, StatusBadge } from '@/components/ui';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { listSellerListings } from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS } from '@/lib/dev/sampleData';
import type { ListingStatus, ScrapListing } from '@/types/domain';

const FILTERS: ('all' | ListingStatus)[] = [
  'all',
  'approved',
  'under_review',
  'submitted',
  'changes_requested',
  'draft',
];

export default function SellerListingsScreen() {
  const { business, isDevPreview, isConfigured } = useAuth();
  const businessId = business?.id;
  const [filter, setFilter] = useState<'all' | ListingStatus>('all');
  const [liveListings, setLiveListings] = useState<ScrapListing[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (isDevPreview || !isConfigured || !businessId) return;
    let active = true;
    listSellerListings(businessId)
      .then((items) => {
        if (active) setLiveListings(items);
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load listings.');
        }
      });
    return () => {
      active = false;
    };
  }, [businessId, isConfigured, isDevPreview]);

  const source = isDevPreview ? DEV_LISTINGS : liveListings;
  const filtered =
    filter === 'all' ? source : source.filter((item) => item.status === filter);

  return (
    <Screen>
      <Button
        label="Create Scrap Listing"
        onPress={() => router.push('/(app)/(seller)/listings/create')}
      />

      {loadError && <ErrorBanner message={loadError} />}

      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const active = filter === f;
          return (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f.replace(/_/g, ' ').toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <EmptyState
          title="No scrap listings match this view"
          description="Submit your industrial scrap lot with category, quantity, photos, and availability."
          actionLabel="Create Listing"
          onAction={() => router.push('/(app)/(seller)/listings/create')}
        />
      ) : (
        filtered.map((item) => (
          <Card key={item.id}>
            <View style={styles.topRow}>
              <StatusBadge label={item.status} />
              <Text style={styles.meta}>{item.broadLocation}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.meta}>{item.categoryName}</Text>
            <Text style={styles.qty}>
              Remaining: {item.remainingQuantity} / {item.originalQuantity} {item.unit} (Committed:{' '}
              {item.committedQuantity} {item.unit})
            </Text>
            <Button
              label="View Details & Offers"
              variant="outline"
              onPress={() => router.push(`/(app)/(seller)/listings/${item.id}`)}
            />
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.steel300,
    backgroundColor: Palette.card,
  },
  chipActive: { backgroundColor: Palette.brandPrimary, borderColor: Palette.brandPrimary },
  chipText: { fontSize: 11, fontWeight: '700', color: Palette.steel700 },
  chipTextActive: { color: '#FFFFFF' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: Palette.steel900 },
  meta: { fontSize: 12, color: Palette.steel500 },
  qty: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
});
