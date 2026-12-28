export {};
declare global {
  interface Window {
    __LOGISTICS_CONFIG__?: {
      mapsProxyUrl: string;
      mapsBrowserKey: string;
      googleClientId: string;
      apiBaseUrl: string;
      metabaseUrl: string;
    };
  }
}

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_METABASE_URL?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_MAPS_BROWSER_KEY?: string;
  readonly VITE_MAPS_PROXY_URL?: string;
}
