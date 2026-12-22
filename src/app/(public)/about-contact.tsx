import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Palette } from '@/constants/theme';

export default function AboutContactScreen() {
  return (
    <Screen>
      <Card title="About SCRAPIO" subtitle="Factory se Recycler, Seedha.">
        <Text style={styles.body}>
          SCRAPIO is designed to make B2B industrial scrap transactions structured,
          auditable, and dependable — covering multi-category scrap lots, verified
          counterparties, staged contact privacy, and SCRAPIO-managed transportation.
        </Text>
      </Card>
      <Card title="Pilot & Operations Support">
        <Text style={styles.body}>
          Official launch geography, support phone/email channels, and accepted material
          policies are pending final business confirmation prior to pilot launch.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: Palette.steel700,
  },
});
