import { resolveGoogleClientId } from "./googleClientId";

// Only map settings that are safe for a restricted browser key may reach the browser.
export function publicAppConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    mapsProxyUrl: env.MAPS_PROXY_URL ?? "",
    mapsBrowserKey: env.MAPS_BROWSER_KEY ?? "",
    googleClientId: resolveGoogleClientId(env),
  };
}

export function publicAppScript(env: NodeJS.ProcessEnv = process.env): string {
  const json = JSON.stringify(publicAppConfig(env)).replaceAll("<", "\\u003c");
  return `window.__LOGISTICS_CONFIG__=${json};`;
}
