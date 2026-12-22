import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'SCRAPIO',
  slug: 'scrapio',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'scrapio',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.scrapio.b2b',
    infoPlist: {
      NSCameraUsageDescription:
        'SCRAPIO uses the camera to capture industrial scrap material and weighment proof photos.',
      NSPhotoLibraryUsageDescription:
        'SCRAPIO accesses your photo library to attach scrap material photos and transaction documents.',
    },
  },
  android: {
    package: 'com.scrapio.b2b',
    adaptiveIcon: {
      backgroundColor: '#0F4C5C',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: ['android.permission.CAMERA'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    [
      'expo-image-picker',
      {
        photosPermission:
          'Allow SCRAPIO to access your photos to attach scrap material images.',
        cameraPermission:
          'Allow SCRAPIO to use the camera to photograph scrap lots and weighment slips.',
      },
    ],
    [
      'expo-document-picker',
      {
        iCloudContainerEnvironment: 'Production',
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#0F4C5C',
        image: './assets/images/splash-icon.png',
        imageWidth: 96,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
  },
});
