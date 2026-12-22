import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS, DEV_OFFERS, DEV_TRANSACTIONS } from '@/lib/dev/sampleData';
import { canSubmitMarketplaceActions } from '@/lib/permissions/guards';

export default function BuyerDashboardScreen() {
  const { t } = useTranslation();
  const { business, verificationStatus, isDevPreview } = useAuth();

  const approvedListings = isDevPreview
    ? DEV_LISTINGS.filter((l) => l.status === 'approved')
    : [];
  const offers = isDevPreview ? DEV_OFFERS : [];
  const transactions = isDevPreview ? DEV_TRANSACTIONS : [];
  const approved = canSubmitMarketplaceActions(verificationStatus);

  return (
    <Screen>
      <Card
        title={business?.displayName ?? t('buyer.dashboardTitle')}
        subtitle={business?.regionLabel ?? 'Complete your industrial buyer profile'}>
        <View style={styles.row}>
          <Text style={styles.label}>Verification:</Text>
          <StatusBadge label={verificationStatus} />
        </View>
        {!approved && (
          <Text style={styles.warning}>
            Business verification approval is required before submitting offers.
          </Text>
        )}
        <View style={styles.actions}>
          <Button
            label={t('buyer.discover')}
            onPress={() => router.push('/(app)/(buyer)/discover')}
          />
          <Button
            label={t('buyer.requirements')}
            variant="outline"
            onPress={() => router.push('/(app)/(buyer)/requirements')}
          />
        </View>
      </Card>

      <Card title="Buyer Activity">
        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{approvedListings.length}</Text>
            <Text style={styles.statLabel}>Live Lots</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{offers.length}</Text>
            <Text style={styles.statLabel}>My Offers</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{transactions.length}</Text>
            <Text style={styles.statLabel}>Deliveries</Text>
          </View>
        </View>
      </Card>

      <Card title="Staged Contact Privacy">
        <Text style={styles.note}>{t('buyer.contactMaskedNotice')}</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
  warning: { fontSize: 12, lineHeight: 18, color: Palette.warning },
  note: { fontSize: 13, lineHeight: 19, color: Palette.steel700 },
  actions: { gap: Spacing.sm },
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
});
