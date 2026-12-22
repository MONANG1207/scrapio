import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';

import { Palette } from '@/constants/theme';

export default function AdminTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Palette.brandPrimary,
        tabBarInactiveTintColor: Palette.steel500,
        headerStyle: { backgroundColor: Palette.card },
        headerTitleStyle: { fontWeight: '700', color: Palette.steel900 },
        headerShadowVisible: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Ops Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="shield-checkmark-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="verifications"
        options={{
          title: 'Verify',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="checkmark-done-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Deals & Tax',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="receipt-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transport"
        options={{
          title: 'Transport',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="cube-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="listings-review"
        options={{ href: null, title: 'Listing Moderation' }}
      />
    </Tabs>
  );
}
