import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Palette } from '@/constants/theme';
import { AuthProvider } from '@/lib/auth/AuthContext';
import i18n, { getSavedLocale } from '@/lib/i18n';

void SplashScreen.preventAutoHideAsync();

const ScrapioNavTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Palette.brandPrimary,
    background: Palette.surface,
    card: Palette.card,
    text: Palette.steel900,
    border: Palette.steel200,
  },
};

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    getSavedLocale()
      .then((saved) => {
        if (saved && saved !== i18n.language) {
          return i18n.changeLanguage(saved);
        }
        return undefined;
      })
      .finally(() => {
        if (active) {
          setReady(true);
          void SplashScreen.hideAsync();
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (!ready) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <ThemeProvider value={ScrapioNavTheme}>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: Palette.card },
                headerTintColor: Palette.steel900,
                headerTitleStyle: { fontWeight: '700' },
                headerShadowVisible: false,
              }}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen
                name="(public)/how-it-works"
                options={{ title: 'How SCRAPIO Works' }}
              />
              <Stack.Screen
                name="(public)/about-contact"
                options={{ title: 'About & Contact' }}
              />
              <Stack.Screen
                name="(public)/terms-privacy"
                options={{ title: 'Terms & Privacy' }}
              />
              <Stack.Screen name="(auth)/login" options={{ title: 'Sign In' }} />
              <Stack.Screen
                name="(auth)/register"
                options={{ title: 'Register Business' }}
              />
              <Stack.Screen
                name="(auth)/forgot-password"
                options={{ title: 'Reset Password' }}
              />
              <Stack.Screen name="(app)" options={{ headerShown: false }} />
            </Stack>
          </ThemeProvider>
        </AuthProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
