import { Redirect, router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { BrandHeader } from '@/components/ui/BrandHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LanguagePicker } from '@/components/ui/LanguagePicker';
import { Screen } from '@/components/ui/Screen';
import { LoadingState } from '@/components/ui/StateViews';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';

export default function LandingScreen() {
  const { t } = useTranslation();
  const { isLoading, session, isDevPreview, role, enterDevPreview } = useAuth();

  if (isLoading) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  if ((session || isDevPreview) && role) {
    if (role === 'seller') return <Redirect href="/(app)/(seller)" />;
    if (role === 'buyer') return <Redirect href="/(app)/(buyer)" />;
    return <Redirect href="/(app)/(admin)" />;
  }

  return (
    <Screen>
      <BrandHeader />

      <LanguagePicker />

      <Card title={t('landing.heroTitle')} subtitle={t('common.b2bOnlyNotice')}>
        <Text style={styles.bodyText}>{t('landing.heroBody')}</Text>
        <View style={styles.bulletGroup}>
          <Text style={styles.bullet}>
            • Multi-category industrial scrap: ferrous, non-ferrous, plastics, electrical, and packaging offcuts
          </Text>
          <Text style={styles.bullet}>
            • {t('common.managedTransportNotice')}
          </Text>
          <Text style={styles.bullet}>
            • Verified B2B onboarding, staged contact privacy, and structured tax/invoice records
          </Text>
        </View>
        <View style={styles.actions}>
          <Button label={t('common.login')} onPress={() => router.push('/(auth)/login')} />
          <Button
            label={t('common.register')}
            variant="secondary"
            onPress={() => router.push('/(auth)/register')}
          />
        </View>
      </Card>

      <Card title="Explore Platform">
        <View style={styles.actions}>
          <Button
            label={t('landing.howItWorks')}
            variant="outline"
            onPress={() => router.push('/(public)/how-it-works')}
          />
          <Button
            label={t('landing.aboutContact')}
            variant="outline"
            onPress={() => router.push('/(public)/about-contact')}
          />
          <Button
            label={t('landing.termsPrivacy')}
            variant="outline"
            onPress={() => router.push('/(public)/terms-privacy')}
          />
        </View>
      </Card>

      {__DEV__ && (
        <Card
          title={t('landing.devPreviewTitle')}
          subtitle="Available in __DEV__ builds to inspect native Seller, Buyer, and Admin/Ops screens locally">
          <View style={styles.actions}>
            <Button
              label={t('landing.devPreviewSeller')}
              variant="outline"
              onPress={() => {
                enterDevPreview('seller');
                router.replace('/(app)/(seller)');
              }}
            />
            <Button
              label={t('landing.devPreviewBuyer')}
              variant="outline"
              onPress={() => {
                enterDevPreview('buyer');
                router.replace('/(app)/(buyer)');
              }}
            />
            <Button
              label={t('landing.devPreviewAdmin')}
              variant="outline"
              onPress={() => {
                enterDevPreview('admin');
                router.replace('/(app)/(admin)');
              }}
            />
          </View>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
    color: Palette.steel700,
  },
  bulletGroup: {
    gap: Spacing.xs,
  },
  bullet: {
    fontSize: 13,
    lineHeight: 19,
    color: Palette.steel700,
  },
  actions: {
    gap: Spacing.sm,
  },
});
