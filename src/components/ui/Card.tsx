import React from 'react';
import { StyleSheet, Text, View, type ViewProps } from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';

interface CardProps extends ViewProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function Card({ title, subtitle, children, style, ...rest }: CardProps) {
  return (
    <View style={[styles.card, style]} {...rest}>
      {(title || subtitle) && (
        <View style={styles.header}>
          {title && <Text style={styles.title}>{title}</Text>}
          {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Palette.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Palette.steel200,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  header: {
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Palette.steel900,
  },
  subtitle: {
    fontSize: 13,
    color: Palette.steel500,
  },
});
