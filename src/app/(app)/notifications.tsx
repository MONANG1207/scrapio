import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Screen, StatusBadge } from '@/components/ui';
import { Palette } from '@/constants/theme';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_NOTIFICATIONS } from '@/lib/dev/sampleData';
import type { AppNotification } from '@/types/domain';

export default function NotificationsScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [liveItems, setLiveItems] = useState<AppNotification[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (isDevPreview || !isConfigured) return;
    const list = await listNotifications();
    setLiveItems(list);
  }, [isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    listNotifications()
      .then((list) => {
        if (active) setLiveItems(list);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load notifications.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const items = isDevPreview ? DEV_NOTIFICATIONS : liveItems;
  const hasUnread = items.some((i) => !i.read);

  const handleMarkRead = async (id: string) => {
    setErrorMsg(null);
    if (!isConfigured) return;
    try {
      await markNotificationRead(id);
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not mark notification read.');
    }
  };

  const handleMarkAll = async () => {
    setErrorMsg(null);
    if (!isConfigured) return;
    setBusy(true);
    try {
      await markAllNotificationsRead();
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not mark notifications read.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      {errorMsg && <ErrorBanner message={errorMsg} />}
      {isConfigured && hasUnread && (
        <Button
          label="Mark All Read"
          variant="outline"
          loading={busy}
          onPress={() => void handleMarkAll()}
        />
      )}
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
            {isConfigured && !item.read && (
              <Button
                label="Mark Read"
                variant="outline"
                onPress={() => void handleMarkRead(item.id)}
              />
            )}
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
