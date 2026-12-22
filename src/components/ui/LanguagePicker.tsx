import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';
import { updateMyLocale } from '@/lib/api/scrapioApi';
import { normalizeLocale, setAppLocale } from '@/lib/i18n';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import type { SupportedLocale } from '@/types/domain';

const LANGUAGES: { code: SupportedLocale; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'gu', label: 'ગુજરાતી' },
];

export function LanguagePicker() {
  const { i18n, t } = useTranslation();
  const current = normalizeLocale(i18n.language);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{t('common.language')}</Text>
      <View style={styles.row}>
        {LANGUAGES.map((lang) => {
          const active = current === lang.code;
          return (
            <Pressable
              key={lang.code}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                void setAppLocale(lang.code);
                if (isSupabaseConfigured()) {
                  void updateMyLocale(lang.code).catch(() => {
                    // Ignore when unauthenticated on public landing screen
                  });
                }
              }}
              style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {lang.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.steel500,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.steel300,
    backgroundColor: Palette.card,
  },
  chipActive: {
    backgroundColor: Palette.brandPrimary,
    borderColor: Palette.brandPrimary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Palette.steel700,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
});
