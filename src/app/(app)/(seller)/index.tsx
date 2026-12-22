import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_LISTINGS, DEV_OFFERS, DEV_TRANSACTIONS } from '@/lib/dev/sampleData';
import { canSubmitMarketplaceActions } from '@/lib/permissions/guards';

export default function SellerDashboardScreen() {
  const { t } = useTranslation();
  const { business, verificationStatus, isDevPreview } = useAuth();

  const listings = isDevPreview ? DEV_LISTINGS : [];
  const incomingOffers = isDevPreview ? DEV_OFFERS : [];
  const transactions = isDevPreview ? DEV_TRANSACTIONS : [];
  const approved = canSubmitMarketplaceActions(verificationStatus);

  return (
    <Screen>
      <Card
        title={business?.displayName ?? t('seller.dashboardTitle')}
        subtitle={business?.regionLabel ?? 'Complete your industrial business profile'}>
        <View style={styles.row}>
          <Text style={styles.label}>Verification:</Text>
          <StatusBadge label={verificationStatus} />
        </View>
        {!approved && <Text style={styles.warning}>{t('seller.verificationGate')}</Text>}
        <View style={styles.actions}>
          <Button
            label={t('seller.createListing')}
            onPress={() => router.push('/(app)/(seller)/listings/create')}
          />
          {!approved && (
            <Button
              label={t('account.verification')}
              variant="outline"
              onPress={() => router.push('/(app)/verification')}
            />
          )}
        </View>
      </Card>

      <Card title="Operational Summary">
        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{listings.length}</Text>
            <Text style={styles.statLabel}>Listings</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{incomingOffers.length}</Text>
            <Text style={styles.statLabel}>Open Offers</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{transactions.length}</Text>
            <Text style={styles.statLabel}>Active Deals</Text>
          </View>
        </View>
      </Card>

      <Card
        title="SCRAPIO-Managed Transportation"
        subtitle="Pickup, weighment, and delivery updates are coordinated by SCRAPIO operations.">
        <Button
          label={t('seller.transactions')}
          variant="outline"
          onPress={() => router.push('/(app)/(seller)/transactions')}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
  warning: { fontSize: 12, lineHeight: 18, color: Palette.warning },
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
