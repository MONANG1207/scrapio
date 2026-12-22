import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Palette } from '@/constants/theme';

const STEPS = [
  '1. Industrial business registers and submits verification details.',
  '2. SCRAPIO admin reviews and approves eligible B2B sellers and buyers.',
  '3. Seller lists industrial scrap lots with category, grade, quantity, and photos.',
  '4. Approved buyers discover verified lots and submit commercial offers.',
  '5. Seller and buyer align on commercial terms; SCRAPIO admin confirms the transaction.',
  '6. SCRAPIO operations coordinates pickup, transit, weighment, delivery, and settlement records.',
];

export default function HowItWorksScreen() {
  return (
    <Screen>
      <Card
        title="How SCRAPIO Works"
        subtitle="B2B Industrial Scrap Marketplace & Managed Transport">
        {STEPS.map((step) => (
          <Text key={step} style={styles.step}>
            {step}
          </Text>
        ))}
      </Card>
      <Card title="Scope & Transport Policy">
        <Text style={styles.body}>
          SCRAPIO serves factories, manufacturing units, industrial buyers, recyclers, and
          processors. It does not offer household scrap collection or an open tempo-driver
          marketplace. SCRAPIO coordinates transportation for confirmed transactions.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: {
    fontSize: 14,
    lineHeight: 20,
    color: Palette.steel900,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: Palette.steel700,
  },
});
