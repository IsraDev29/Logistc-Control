export {};
declare global {
  interface Window {
    __LOGISTICS_CONFIG__?: {
      mapsProxyUrl: string;
      mapsBrowserKey: string;
      googleClientId: string;
    };
  }
}
