import { router } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { ErrorBanner } from '@/components/ui/StateViews';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { loginSchema } from '@/lib/validation/schemas';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const result = await signIn(parsed.data.email, parsed.data.password);
    setSubmitting(false);

    if (result.error) {
      setSubmitError(result.error);
      return;
    }
    router.replace('/');
  };

  return (
    <Screen keyboardAware>
      <Card
        title={t('common.login')}
        subtitle="Sign in with your verified B2B email and password">
        {submitError && <ErrorBanner message={submitError} />}
        <Input
          label={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder="procurement@factory.com"
          error={fieldErrors.email}
        />
        <Input
          label={t('auth.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          placeholder="Minimum 8 characters"
          error={fieldErrors.password}
        />
        <View style={styles.actions}>
          <Button label={t('common.login')} loading={submitting} onPress={handleSubmit} />
          <Button
            label={t('auth.forgotPassword')}
            variant="outline"
            onPress={() => router.push('/(auth)/forgot-password')}
          />
          <Button
            label={`${t('auth.noAccount')} ${t('common.register')}`}
            variant="outline"
            onPress={() => router.push('/(auth)/register')}
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
