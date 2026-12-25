import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dinkar.emfrw2',
  appName: 'EMFRW2 - Empire of the Rising Towers',
  webDir: 'dist',
  backgroundColor: '#0b1018',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
