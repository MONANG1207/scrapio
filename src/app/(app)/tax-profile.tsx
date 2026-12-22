import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import {
  Button,
  Card,
  ErrorBanner,
  Input,
  Screen,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui';
import { Palette } from '@/constants/theme';
import { upsertBusinessTaxProfile } from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';

export default function TaxProfileScreen() {
  const { business, isConfigured, refreshAuthContext } = useAuth();

  const [legalName, setLegalName] = useState(business?.legalName ?? '');
  const [gstin, setGstin] = useState(business?.gstin ?? '');
  const [billingAddress, setBillingAddress] = useState(business?.billingAddress ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!legalName.trim() || !billingAddress.trim()) {
      setErrorMsg('Legal business name and billing address are required.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Cannot save tax profile: Supabase backend (business_tax_profiles) is not connected yet.'
      );
      return;
    }
    if (!business?.id) {
      setErrorMsg('Save your industrial business profile first.');
      return;
    }

    setSaving(true);
    try {
      await upsertBusinessTaxProfile({
        businessId: business.id,
        legalName,
        billingAddress,
        gstin,
      });
      await refreshAuthContext();
      setSuccessMsg('Versioned tax profile saved and marked pending review.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save tax profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Card title="Tax & GST Profile">
        <StatusBadge label={business?.taxProfileReviewState ?? 'pending_review'} />
        <Text style={styles.disclaimer}>
          Important: SCRAPIO does not auto-determine GST, HSN, or TDS/TCS applicability.
          All tax configurations are versioned, audited, and must be validated by a
          qualified tax professional before production invoicing.
        </Text>
      </Card>

      <Card title="Billing & Registration Details">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        {successMsg && <SuccessBanner message={successMsg} />}
        <Input
          label="Legal Business Name (For Tax Invoices)"
          value={legalName}
          onChangeText={setLegalName}
        />
        <Input
          label="GSTIN (Where Applicable)"
          value={gstin}
          onChangeText={(v) => setGstin(v.toUpperCase())}
          autoCapitalize="characters"
          maxLength={15}
        />
        <Input
          label="Registered Billing Address"
          value={billingAddress}
          onChangeText={setBillingAddress}
          multiline
          numberOfLines={3}
        />
        <Button label="Save Tax Profile" loading={saving} onPress={handleSave} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    color: Palette.steel700,
  },
});
