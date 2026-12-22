import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { ErrorBanner, SuccessBanner } from '@/components/ui/StateViews';
import { useAuth } from '@/lib/auth/AuthContext';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const { sendPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleReset = async () => {
    setErrorMsg(null);
    setSent(false);
    const parsed = z.string().trim().email('Enter a valid work email.').safeParse(email);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }

    setFieldError(undefined);
    setSubmitting(true);
    const res = await sendPasswordReset(parsed.data);
    setSubmitting(false);

    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setSent(true);
  };

  return (
    <Screen keyboardAware>
      <Card
        title={t('auth.resetPasswordTitle')}
        subtitle="We will send a password reset link via the configured authentication provider.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        {sent && (
          <SuccessBanner message="Password reset email requested. Check your inbox." />
        )}
        <Input
          label={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          error={fieldError}
        />
        <Button
          label={t('auth.sendResetLink')}
          loading={submitting}
          onPress={handleReset}
        />
      </Card>
    </Screen>
  );
}
