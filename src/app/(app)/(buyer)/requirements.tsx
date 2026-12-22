import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button, Card, ErrorBanner, Input, Screen } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';

export default function BuyerRequirementsScreen() {
  const { isConfigured } = useAuth();
  const [material, setMaterial] = useState('');
  const [monthlyQty, setMonthlyQty] = useState('');
  const [region, setRegion] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = () => {
    setErrorMsg(null);
    if (!material.trim() || !monthlyQty.trim()) {
      setErrorMsg('Specify required material and estimated quantity.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Cannot save purchasing requirement: Supabase backend (buyer_requirements) is not connected yet.'
      );
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="Material Purchasing Requirements"
        subtitle="Helps SCRAPIO operations match your plant with eligible industrial scrap lots.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        <Input
          label="Target Material & Grade"
          value={material}
          onChangeText={setMaterial}
          placeholder="e.g. CRCA Offcuts / 6063 Aluminium"
        />
        <Input
          label="Estimated Requirement (with Unit)"
          value={monthlyQty}
          onChangeText={setMonthlyQty}
          placeholder="e.g. 20 MT / month"
        />
        <Input
          label="Preferred Sourcing Regions"
          value={region}
          onChangeText={setRegion}
          placeholder="e.g. Gujarat / Western Industrial Belt"
        />
        <Text style={styles.note}>
          Requirements do not disclose private contact details externally.
        </Text>
        <Button label="Save Purchasing Requirement" onPress={handleSave} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 12, color: Palette.steel500 },
});
