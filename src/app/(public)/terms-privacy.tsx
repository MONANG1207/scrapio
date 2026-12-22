import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Palette } from '@/constants/theme';

export default function TermsPrivacyScreen() {
  return (
    <Screen>
      <Card title="Privacy & Staged Contact Disclosure">
        <Text style={styles.body}>
          Before an offer is accepted and a transaction is confirmed, personal phone
          numbers, emails, and exact facility addresses remain masked. Sensitive
          contact disclosures are logged with actor, timestamp, and operational reason.
        </Text>
      </Card>
      <Card title="Tax, Invoicing & Data Retention Notice">
        <Text style={styles.body}>
          Tax treatment (GST, HSN, TDS/TCS) and invoice responsibility depend on
          transaction structure and applicable law, and must be validated by a qualified
          tax professional before production use. Transaction and tax audit records are
          subject to statutory retention rules upon account closure.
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
