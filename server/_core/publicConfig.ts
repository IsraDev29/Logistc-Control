import { resolveGoogleClientId } from "./googleClientId";

function publicValue(env: NodeJS.ProcessEnv, ...keys: string[]) {
  for (const key of keys) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return "";
}

// Only map settings that are safe for a restricted browser key may reach the browser.
export function publicAppConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    mapsProxyUrl: publicValue(env, "MAPS_PROXY_URL", "VITE_MAPS_PROXY_URL"),
    mapsBrowserKey: publicValue(env, "MAPS_BROWSER_KEY", "VITE_MAPS_BROWSER_KEY"),
    googleClientId: resolveGoogleClientId(env),
    apiBaseUrl: publicValue(env, "VITE_API_BASE_URL", "API_BASE_URL"),
    metabaseUrl: publicValue(env, "VITE_METABASE_URL", "METABASE_URL"),
  };
}

export function publicAppScript(env: NodeJS.ProcessEnv = process.env): string {
  const json = JSON.stringify(publicAppConfig(env)).replaceAll("<", "\\u003c");
  return `window.__LOGISTICS_CONFIG__=${json};`;
}
