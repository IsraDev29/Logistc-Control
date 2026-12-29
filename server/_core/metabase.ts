import { SignJWT } from "jose";

function readEnv(...keys: string[]) {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return "";
}

export function metabaseSiteUrl() {
  return readEnv("METABASE_URL", "VITE_METABASE_URL", "MB_SITE_URL").replace(/\/+$/, "");
}

export function metabaseEmbeddingSecret() {
  return readEnv(
    "METABASE_EMBEDDING_SECRET",
    "METABASE_EMBEDDING_SECRET_KEY",
    "MB_EMBEDDING_SECRET_KEY",
  );
}

export function metabaseDashboardId(module: "asistencia" | "reportes" = "asistencia") {
  if (module === "asistencia") {
    return readEnv("METABASE_DASHBOARD_ASISTENCIA_ID", "METABASE_DASHBOARD_ID");
  }
  return readEnv("METABASE_DASHBOARD_ID");
}

export function metabaseEmbedConfigured() {
  return Boolean(metabaseSiteUrl() && metabaseEmbeddingSecret() && metabaseDashboardId());
}

export async function signMetabaseDashboardToken(dashboardId: string | number) {
  const secret = metabaseEmbeddingSecret();
  if (!secret) {
    throw new Error("METABASE_EMBEDDING_SECRET no está configurada.");
  }
  const id = typeof dashboardId === "number" ? dashboardId : Number(dashboardId);
  if (!Number.isInteger(id) || id < 1) {
    throw new Error("METABASE_DASHBOARD_ASISTENCIA_ID no es un identificador válido.");
  }
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    resource: { dashboard: id },
    params: {},
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(now + 10 * 60)
    .sign(new TextEncoder().encode(secret));
  return token;
}

export async function buildMetabaseDashboardEmbed(module: "asistencia" | "reportes" = "asistencia") {
  const siteUrl = metabaseSiteUrl();
  const dashboardId = metabaseDashboardId(module);
  if (!siteUrl || !metabaseEmbeddingSecret() || !dashboardId) {
    return {
      configured: false as const,
      siteUrl,
      dashboardId,
      embedUrl: "",
      missing: [
        !siteUrl ? "METABASE_URL" : "",
        !metabaseEmbeddingSecret() ? "METABASE_EMBEDDING_SECRET" : "",
        !dashboardId ? "METABASE_DASHBOARD_ASISTENCIA_ID" : "",
      ].filter(Boolean),
    };
  }
  const token = await signMetabaseDashboardToken(dashboardId);
  return {
    configured: true as const,
    siteUrl,
    dashboardId,
    embedUrl: `${siteUrl}/embed/dashboard/${token}#bordered=false&titled=true`,
    missing: [] as string[],
  };
}
