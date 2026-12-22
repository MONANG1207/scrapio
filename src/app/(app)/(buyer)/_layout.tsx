import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';

import { Palette } from '@/constants/theme';

export default function BuyerTabsLayout() {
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
              name="stats-chart-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: 'Discover',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="search-outline"
              size={size}
              color={typeof color === 'string' ? color : Palette.brandPrimary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="offers"
        options={{
          title: 'Offers',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="document-text-outline"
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
      <Tabs.Screen name="listings/[id]" options={{ href: null, title: 'Lot & Offer' }} />
      <Tabs.Screen name="requirements" options={{ href: null, title: 'Purchasing Requirements' }} />
      <Tabs.Screen
        name="transactions/[id]"
        options={{ href: null, title: 'Purchase & Delivery' }}
      />
    </Tabs>
  );
}
