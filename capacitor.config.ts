import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.routely.logistics',
  appName: 'Routely',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
    },
    CapacitorUpdater: {
      autoUpdate: false,
      autoDeletePrevious: true,
      autoDeleteFailed: true,
      statsUrl: '',
    },
  },
};

export default config;
