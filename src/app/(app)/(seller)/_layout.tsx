import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';

import { Palette } from '@/constants/theme';

export default function SellerTabsLayout() {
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
          title: 'Dashboard',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="business-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="listings/index"
        options={{
          title: 'Listings',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="layers-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions/index"
        options={{
          title: 'Deals',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="swap-horizontal-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Account',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="person-circle-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen name="listings/create" options={{ href: null, title: 'New Listing' }} />
      <Tabs.Screen name="listings/[id]" options={{ href: null, title: 'Listing Details' }} />
      <Tabs.Screen
        name="transactions/[id]"
        options={{ href: null, title: 'Deal & Transport' }}
      />
    </Tabs>
  );
}
