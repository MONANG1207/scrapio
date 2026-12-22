import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, ErrorBanner, Input, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { businessProfileSchema } from '@/lib/validation/schemas';

export default function BusinessProfileScreen() {
  const { business, verificationStatus, isConfigured } = useAuth();

  const [displayName, setDisplayName] = useState(business?.displayName ?? '');
  const [legalName, setLegalName] = useState(business?.legalName ?? '');
  const [city, setCity] = useState(business?.city ?? '');
  const [stateName, setStateName] = useState(business?.state ?? '');
  const [gstin, setGstin] = useState(business?.gstin ?? '');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSave = () => {
    setSaveError(null);
    const parsed = businessProfileSchema.safeParse({
      displayName,
      legalName,
      businessType: business?.businessType ?? 'factory',
      city,
      state: stateName,
      gstin,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        displayName: flat.displayName?.[0],
        legalName: flat.legalName?.[0],
        city: flat.city?.[0],
        state: flat.state?.[0],
        gstin: flat.gstin?.[0],
      });
      return;
    }
    setErrors({});
    if (!isConfigured) {
      setSaveError(
        'Cannot persist business profile yet: Supabase backend is not connected (Phase 2).'
      );
      return;
    }
    setSaveError('Business profile RPC will be connected in Phase 2/3.');
  };

  return (
    <Screen keyboardAware>
      <Card title="Verification Status">
        <View style={styles.row}>
          <Text style={styles.label}>Current State:</Text>
          <StatusBadge label={verificationStatus} />
        </View>
        <Text style={styles.helper}>
          A user login is separate from business approval. Restricted marketplace actions
          unlock only after SCRAPIO admin approval.
        </Text>
      </Card>

      <Card title="Industrial Business Profile">
        {saveError && <ErrorBanner message={saveError} />}
        <Input
          label="Business Display Name"
          value={displayName}
          onChangeText={setDisplayName}
          error={errors.displayName}
        />
        <Input
          label="Registered Legal Name"
          value={legalName}
          onChangeText={setLegalName}
          error={errors.legalName}
        />
        <Input label="City" value={city} onChangeText={setCity} error={errors.city} />
        <Input
          label="State"
          value={stateName}
          onChangeText={setStateName}
          error={errors.state}
        />
        <Input
          label="GSTIN (Optional until tax review)"
          value={gstin}
          onChangeText={(v) => setGstin(v.toUpperCase())}
          autoCapitalize="characters"
          maxLength={15}
          error={errors.gstin}
        />
        <Button label="Save Business Profile" onPress={handleSave} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
  helper: { fontSize: 12, lineHeight: 18, color: Palette.steel500 },
});
