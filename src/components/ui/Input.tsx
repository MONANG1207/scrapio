import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';

interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
}

export function Input({ label, error, helperText, style, ...rest }: InputProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={Palette.steel500}
        accessibilityLabel={label}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...rest}
      />
      {error ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Palette.steel700,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: Palette.steel300,
    backgroundColor: Palette.card,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 15,
    color: Palette.steel900,
  },
  inputError: {
    borderColor: Palette.danger,
  },
  errorText: {
    fontSize: 12,
    color: Palette.danger,
    fontWeight: '500',
  },
  helperText: {
    fontSize: 12,
    color: Palette.steel500,
  },
});
