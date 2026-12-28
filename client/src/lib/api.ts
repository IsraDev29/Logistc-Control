function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, "");
}

export function resolveApiBaseUrl(
  runtimeBase = typeof window !== "undefined" ? window.__LOGISTICS_CONFIG__?.apiBaseUrl : "",
  buildBase = import.meta.env.VITE_API_BASE_URL ?? "",
) {
  return trimTrailingSlash((runtimeBase || buildBase || "").trim());
}

export function apiUrl(path: string, base = resolveApiBaseUrl()) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export function resolveMetabaseUrl(
  runtimeUrl = typeof window !== "undefined" ? window.__LOGISTICS_CONFIG__?.metabaseUrl : "",
  buildUrl = import.meta.env.VITE_METABASE_URL ?? "",
) {
  return trimTrailingSlash((runtimeUrl || buildUrl || "").trim());
}
