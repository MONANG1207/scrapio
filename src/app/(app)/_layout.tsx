import { Redirect, Stack } from 'expo-router';
import React from 'react';

import { LoadingState, Screen } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';

export default function ProtectedAppLayout() {
  const { isLoading, session, isDevPreview } = useAuth();

  if (isLoading) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  if (!session && !isDevPreview) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: Palette.card },
        headerTintColor: Palette.steel900,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
      }}>
      <Stack.Screen name="(seller)" options={{ headerShown: false }} />
      <Stack.Screen name="(buyer)" options={{ headerShown: false }} />
      <Stack.Screen name="(admin)" options={{ headerShown: false }} />
      <Stack.Screen name="business-profile" options={{ title: 'Business Profile' }} />
      <Stack.Screen name="verification" options={{ title: 'Business Verification' }} />
      <Stack.Screen name="tax-profile" options={{ title: 'Tax & GST Profile' }} />
      <Stack.Screen name="team" options={{ title: 'Team & Account Closure' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="settings" options={{ title: 'Account Settings' }} />
    </Stack>
  );
}
