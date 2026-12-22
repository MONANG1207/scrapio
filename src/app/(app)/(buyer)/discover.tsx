import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Input, Screen, StatusBadge } from '@/components/ui';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { listActiveCategories, listApprovedListingsPublic } from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_CATEGORIES, DEV_LISTINGS } from '@/lib/dev/sampleData';
import type { ScrapCategory, ScrapListing } from '@/types/domain';

export default function BuyerDiscoverScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [liveListings, setLiveListings] = useState<ScrapListing[]>([]);
  const [liveCategories, setLiveCategories] = useState<ScrapCategory[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    Promise.all([listApprovedListingsPublic(), listActiveCategories()])
      .then(([lots, cats]) => {
        if (!active) return;
        setLiveListings(lots);
        setLiveCategories(cats);
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load approved lots.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const categories = isDevPreview ? DEV_CATEGORIES : liveCategories;

  const source = useMemo(
    () =>
      isDevPreview
        ? DEV_LISTINGS.filter((l) => l.status === 'approved')
        : liveListings,
    [isDevPreview, liveListings]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return source.filter((item) => {
      if (selectedCat !== 'all' && item.categoryId !== selectedCat) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.broadLocation.toLowerCase().includes(q) ||
        item.gradeOrCondition.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCat, source]);

  return (
    <Screen>
      {loadError && <ErrorBanner message={loadError} />}

      <Input
        label="Search Industrial Lots"
        value={query}
        onChangeText={setQuery}
        placeholder="Search by material, grade, or region..."
      />

      <View style={styles.chipRow}>
        <Pressable
          onPress={() => setSelectedCat('all')}
          style={[styles.chip, selectedCat === 'all' && styles.chipActive]}>
          <Text style={[styles.chipText, selectedCat === 'all' && styles.chipTextActive]}>
            ALL
          </Text>
        </Pressable>
        {categories.map((cat) => {
          const active = selectedCat === cat.id;
          return (
            <Pressable
              key={cat.id}
              onPress={() => setSelectedCat(cat.id)}
              style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {cat.code}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching approved lots"
          description="Approved industrial scrap listings matching your filters will appear here."
        />
      ) : (
        filtered.map((item) => (
          <Card key={item.id} title={item.title} subtitle={item.sellerPublicLabel}>
            <View style={styles.row}>
              <StatusBadge label={item.status} />
              <Text style={styles.meta}>{item.broadLocation}</Text>
            </View>
            <Text style={styles.qty}>
              Available: {item.remainingQuantity} {item.unit} • Grade: {item.gradeOrCondition}
            </Text>
            <Button
              label="Inspect Lot & Submit Offer"
              onPress={() => router.push(`/(app)/(buyer)/listings/${item.id}`)}
            />
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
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
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { fontSize: 12, color: Palette.steel500 },
  qty: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
});
