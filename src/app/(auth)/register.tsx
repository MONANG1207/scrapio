import { router } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { ErrorBanner, SuccessBanner } from '@/components/ui/StateViews';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { registerSchema } from '@/lib/validation/schemas';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const { signUp } = useAuth();

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'seller' | 'buyer'>('seller');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    setSubmitError(null);
    setSuccessMsg(null);
    const parsed = registerSchema.safeParse({
      fullName,
      businessName,
      email,
      password,
      role,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        fullName: flat.fullName?.[0],
        businessName: flat.businessName?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setErrors({});
    setSubmitting(true);
    const result = await signUp(parsed.data);
    setSubmitting(false);

    if (result.error) {
      setSubmitError(result.error);
      return;
    }
    setSuccessMsg(result.message ?? 'Account created. Check your email to verify.');
  };

  return (
    <Screen keyboardAware>
      <Card
        title={t('common.register')}
        subtitle="Email-based registration. Business verification is reviewed separately by SCRAPIO.">
        {submitError && <ErrorBanner message={submitError} />}
        {successMsg && <SuccessBanner message={successMsg} />}

        <View style={styles.roleBox}>
          <Text style={styles.roleLabel}>{t('auth.selectRole')}</Text>
          <View style={styles.roleRow}>
            {(['seller', 'buyer'] as const).map((option) => {
              const selected = role === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setRole(option)}
                  style={[styles.roleChip, selected && styles.roleChipActive]}>
                  <Text style={[styles.roleText, selected && styles.roleTextActive]}>
                    {option === 'seller' ? t('auth.roleSeller') : t('auth.roleBuyer')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          label={t('auth.fullName')}
          value={fullName}
          onChangeText={setFullName}
          placeholder="Authorized business representative"
          error={errors.fullName}
        />
        <Input
          label={t('auth.businessName')}
          value={businessName}
          onChangeText={setBusinessName}
          placeholder="Registered factory or recycling unit"
          error={errors.businessName}
        />
        <Input
          label={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="ops@company.com"
          error={errors.email}
        />
        <Input
          label={t('auth.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          helperText="Minimum 8 characters with uppercase and number."
          error={errors.password}
        />

        <Button
          label={t('common.register')}
          loading={submitting}
          onPress={handleRegister}
        />
        <Button
          label={`${t('auth.haveAccount')} ${t('common.login')}`}
          variant="outline"
          onPress={() => router.replace('/(auth)/login')}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  roleBox: { gap: Spacing.xs },
  roleLabel: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
  roleRow: { gap: Spacing.sm },
  roleChip: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.steel300,
    backgroundColor: Palette.card,
  },
  roleChipActive: {
    borderColor: Palette.brandPrimary,
    backgroundColor: Palette.brandAccentSoft,
  },
  roleText: { fontSize: 14, fontWeight: '600', color: Palette.steel700 },
  roleTextActive: { color: Palette.brandPrimaryDark },
});
