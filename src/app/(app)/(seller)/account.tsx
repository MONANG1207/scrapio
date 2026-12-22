import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';

export default function SellerAccountHubScreen() {
  const { t } = useTranslation();

  return (
    <Screen>
      <Card title="Seller Business & Compliance">
        <View style={styles.actions}>
          <Button
            label={t('account.businessProfile')}
            variant="outline"
            onPress={() => router.push('/(app)/business-profile')}
          />
          <Button
            label={t('account.verification')}
            variant="outline"
            onPress={() => router.push('/(app)/verification')}
          />
          <Button
            label={t('account.taxProfile')}
            variant="outline"
            onPress={() => router.push('/(app)/tax-profile')}
          />
          <Button
            label={t('account.team')}
            variant="outline"
            onPress={() => router.push('/(app)/team')}
          />
          <Button
            label={t('account.notifications')}
            variant="outline"
            onPress={() => router.push('/(app)/notifications')}
          />
          <Button
            label={t('account.settings')}
            onPress={() => router.push('/(app)/settings')}
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.sm },
});
