import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MaxContentWidth, Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { BackendNoticeBanner } from './StateViews';

interface ScreenProps extends ViewProps {
  children: React.ReactNode;
  scroll?: boolean;
  keyboardAware?: boolean;
  padded?: boolean;
}

export function Screen({
  children,
  scroll = true,
  keyboardAware = false,
  padded = true,
  style,
  ...rest
}: ScreenProps) {
  const { isConfigured, isDevPreview } = useAuth();

  const innerContent = (
    <View style={[styles.inner, padded && styles.padded, style]} {...rest}>
      {(!isConfigured || isDevPreview) && (
        <BackendNoticeBanner isConfigured={isConfigured} isDevPreview={isDevPreview} />
      )}
      {children}
    </View>
  );

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      {innerContent}
    </ScrollView>
  ) : (
    innerContent
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      {keyboardAware ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Palette.surface,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
  },
  inner: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.md,
  },
  padded: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
});
