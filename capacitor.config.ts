/**
 * Konfigurasi Capacitor untuk bundling 100% offline KosKita Simulator (Android Play Store & iOS App Store).
 * Seluruh aset HTML/JS/CSS/3D dibundel langsung dari hasil `npm run build` (`dist/`).
 */
export interface CapacitorAppConfig {
  appId: string;
  appName: string;
  webDir: string;
  bundledWebRuntime?: boolean;
  server?: {
    androidScheme?: 'https' | 'http';
    iosScheme?: string;
    cleartext?: boolean;
  };
  android?: {
    backgroundColor?: string;
    allowMixedContent?: boolean;
    captureInput?: boolean;
    webContentsDebuggingEnabled?: boolean;
  };
  ios?: {
    backgroundColor?: string;
    contentInset?: 'automatic' | 'scrollableAxes' | 'never' | 'always';
    preferredContentMode?: 'recommended' | 'mobile' | 'desktop';
    allowsLinkPreview?: boolean;
    scrollEnabled?: boolean;
  };
}

const config: CapacitorAppConfig = {
  appId: 'id.koskita.simulator',
  appName: 'KosKita Simulator',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#1e1b18',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: '#1e1b18',
    contentInset: 'automatic',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
    scrollEnabled: false,
  },
};

export default config;
