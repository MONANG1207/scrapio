import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, Screen } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS, DEV_TRANSACTIONS } from '@/lib/dev/sampleData';

export default function AdminDashboardScreen() {
  const { t } = useTranslation();
  const { isDevPreview } = useAuth();

  const pendingListings = isDevPreview
    ? DEV_LISTINGS.filter((l) => l.status === 'under_review' || l.status === 'submitted').length
    : 0;
  const activeDeals = isDevPreview ? DEV_TRANSACTIONS.length : 0;

  return (
    <Screen>
      <Card
        title={t('admin.dashboardTitle')}
        subtitle="Server-enforced admin/operations controls. UI visibility never substitutes for RLS.">
        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{pendingListings}</Text>
            <Text style={styles.statLabel}>Listings to Review</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{activeDeals}</Text>
            <Text style={styles.statLabel}>Active Deals</Text>
          </View>
        </View>
      </Card>

      <Card title="Operations Queues">
        <View style={styles.actions}>
          <Button
            label={t('admin.verifications')}
            onPress={() => router.push('/(app)/(admin)/verifications')}
          />
          <Button
            label={t('admin.listingReview')}
            variant="secondary"
            onPress={() => router.push('/(app)/(admin)/listings-review')}
          />
          <Button
            label={t('admin.transactions')}
            variant="outline"
            onPress={() => router.push('/(app)/(admin)/transactions')}
          />
          <Button
            label={t('admin.transport')}
            variant="outline"
            onPress={() => router.push('/(app)/(admin)/transport')}
          />
          <Button
            label={t('account.settings')}
            variant="outline"
            onPress={() => router.push('/(app)/settings')}
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statGrid: { flexDirection: 'row', gap: Spacing.sm },
  statBox: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: 10,
    backgroundColor: Palette.steel100,
    alignItems: 'center',
    gap: 2,
  },
  statValue: { fontSize: 20, fontWeight: '800', color: Palette.brandPrimary },
  statLabel: { fontSize: 12, color: Palette.steel500, fontWeight: '600' },
  actions: { gap: Spacing.sm },
});
