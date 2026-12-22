import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, EmptyState, Screen, StatusBadge } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_NOTIFICATIONS } from '@/lib/dev/sampleData';

export default function NotificationsScreen() {
  const { isDevPreview } = useAuth();
  const items = isDevPreview ? DEV_NOTIFICATIONS : [];

  return (
    <Screen>
      {items.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="In-app alerts for verification, offers, transaction confirmation, and transport updates appear here."
        />
      ) : (
        items.map((item) => (
          <Card key={item.id}>
            <View style={styles.header}>
              <StatusBadge label={item.category} tone={item.read ? 'neutral' : 'info'} />
              <Text style={styles.date}>{item.createdAt.slice(0, 10)}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  date: { fontSize: 12, color: Palette.steel500 },
  title: { fontSize: 15, fontWeight: '700', color: Palette.steel900 },
  body: { fontSize: 13, lineHeight: 19, color: Palette.steel700 },
});
