import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';

export function BrandHeader({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();

  return (
    <View style={[styles.wrapper, compact && styles.compact]}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>B2B INDUSTRIAL SCRAP</Text>
      </View>
      <Text style={styles.title}>{t('brand.name')}</Text>
      <Text style={styles.tagline}>{t('brand.tagline')}</Text>
      {!compact && <Text style={styles.subtitle}>{t('brand.subtitle')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: Palette.brandPrimary,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  compact: {
    padding: Spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
    marginBottom: 4,
  },
  badgeText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  tagline: {
    color: '#99F6E4',
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
});
