import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const TONE_MAP: Record<BadgeTone, { bg: string; fg: string }> = {
  neutral: { bg: Palette.steel100, fg: Palette.steel700 },
  success: { bg: Palette.successSoft, fg: Palette.success },
  warning: { bg: Palette.warningSoft, fg: Palette.warning },
  danger: { bg: Palette.dangerSoft, fg: Palette.danger },
  info: { bg: Palette.infoSoft, fg: Palette.info },
};

export function inferStatusTone(status: string): BadgeTone {
  const normalized = status.toLowerCase();
  if (
    normalized.includes('approved') ||
    normalized.includes('accepted') ||
    normalized.includes('completed') ||
    normalized.includes('delivered') ||
    normalized.includes('settled')
  ) {
    return 'success';
  }
  if (
    normalized.includes('rejected') ||
    normalized.includes('suspended') ||
    normalized.includes('cancelled') ||
    normalized.includes('disputed') ||
    normalized.includes('expired')
  ) {
    return 'danger';
  }
  if (
    normalized.includes('review') ||
    normalized.includes('pending') ||
    normalized.includes('delayed') ||
    normalized.includes('changes_requested') ||
    normalized.includes('more_information')
  ) {
    return 'warning';
  }
  if (
    normalized.includes('transit') ||
    normalized.includes('picked') ||
    normalized.includes('scheduled') ||
    normalized.includes('confirmed') ||
    normalized.includes('matched')
  ) {
    return 'info';
  }
  return 'neutral';
}

export function StatusBadge({ label, tone }: StatusBadgeProps) {
  const resolved = TONE_MAP[tone ?? inferStatusTone(label)];
  return (
    <View style={[styles.badge, { backgroundColor: resolved.bg }]}>
      <Text style={[styles.text, { color: resolved.fg }]}>
        {label.replace(/_/g, ' ').toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
