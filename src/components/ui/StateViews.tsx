import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';
import { Button } from './Button';

export function LoadingState({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={Palette.brandPrimary} />
      <Text style={styles.mutedText}>{message ?? t('common.loading')}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.mutedText}>{description}</Text>
      {actionLabel && onAction && (
        <Button label={actionLabel} variant="outline" onPress={onAction} />
      )}
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <View style={styles.successBanner} accessibilityRole="alert">
      <Text style={styles.successText}>{message}</Text>
    </View>
  );
}

export function BackendNoticeBanner({
  isConfigured,
  isDevPreview,
}: {
  isConfigured: boolean;
  isDevPreview: boolean;
}) {
  const { t } = useTranslation();
  if (isConfigured && !isDevPreview) return null;

  return (
    <View style={styles.noticeBanner}>
      <Text style={styles.noticeText}>
        {isDevPreview ? t('common.devPreviewBanner') : t('common.backendUnconfigured')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  emptyBox: {
    padding: Spacing.xl,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Palette.steel300,
    backgroundColor: Palette.card,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.steel900,
    textAlign: 'center',
  },
  mutedText: {
    fontSize: 13,
    color: Palette.steel500,
    textAlign: 'center',
  },
  errorBanner: {
    backgroundColor: Palette.dangerSoft,
    borderColor: Palette.danger,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  errorText: {
    color: Palette.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  successBanner: {
    backgroundColor: Palette.successSoft,
    borderColor: Palette.success,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  successText: {
    color: Palette.success,
    fontSize: 13,
    fontWeight: '600',
  },
  noticeBanner: {
    backgroundColor: Palette.warningSoft,
    borderColor: Palette.warning,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  noticeText: {
    color: Palette.warning,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
});
