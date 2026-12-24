import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.amtashop.awfstore',
  appName: 'AWF Store',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [
      '*.run.app',
      '*.vercel.app',
      '*.livekit.cloud',
      '*.razorpay.com',
      'checkout.razorpay.com',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
