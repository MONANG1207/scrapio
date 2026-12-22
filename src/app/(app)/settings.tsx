import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, LanguagePicker, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';

export default function AccountSettingsScreen() {
  const { t } = useTranslation();
  const { signOut, user, role, isDevPreview } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    router.replace('/');
  };

  return (
    <Screen>
      <Card
        title={t('account.settings')}
        subtitle={
          isDevPreview
            ? `Dev Preview Role: ${role ?? 'unknown'}`
            : user?.email ?? 'Authenticated User'
        }>
        <LanguagePicker />
      </Card>

      <Card title="Business & Compliance">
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
        </View>
      </Card>

      <Button label={t('common.logout')} variant="danger" onPress={handleSignOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.sm },
});
