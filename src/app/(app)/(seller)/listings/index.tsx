import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Screen, StatusBadge } from '@/components/ui';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS } from '@/lib/dev/sampleData';
import type { ListingStatus } from '@/types/domain';

const FILTERS: ('all' | ListingStatus)[] = ['all', 'approved', 'under_review', 'draft'];

export default function SellerListingsScreen() {
  const { isDevPreview } = useAuth();
  const [filter, setFilter] = useState<'all' | ListingStatus>('all');

  const source = isDevPreview ? DEV_LISTINGS : [];
  const filtered =
    filter === 'all' ? source : source.filter((item) => item.status === filter);

  return (
    <Screen>
      <Button
        label="Create Scrap Listing"
        onPress={() => router.push('/(app)/(seller)/listings/create')}
      />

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
              Remaining: {item.remainingQuantity} / {item.originalQuantity} {item.unit} (Reserved:{' '}
              {item.reservedQuantity} {item.unit})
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
