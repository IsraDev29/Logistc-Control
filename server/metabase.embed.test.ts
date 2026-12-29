import { afterEach, describe, expect, it, vi } from "vitest";
import { jwtVerify } from "jose";
import {
  buildMetabaseDashboardEmbed,
  metabaseEmbedConfigured,
  metabaseEmbeddingSecret,
} from "./_core/metabase";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Metabase embed secret", () => {
  it("reads METABASE_EMBEDDING_SECRET and the documented aliases", () => {
    vi.stubEnv("METABASE_EMBEDDING_SECRET", "");
    vi.stubEnv("METABASE_EMBEDDING_SECRET_KEY", "");
    vi.stubEnv("MB_EMBEDDING_SECRET_KEY", "alias-secret-value-not-for-deploy");
    expect(metabaseEmbeddingSecret()).toBe("alias-secret-value-not-for-deploy");
  });

  it("reports missing secret without exposing a value", async () => {
    vi.stubEnv("METABASE_URL", "http://127.0.0.1:3200");
    vi.stubEnv("METABASE_EMBEDDING_SECRET", "");
    vi.stubEnv("METABASE_EMBEDDING_SECRET_KEY", "");
    vi.stubEnv("MB_EMBEDDING_SECRET_KEY", "");
    vi.stubEnv("METABASE_DASHBOARD_ASISTENCIA_ID", "1");
    expect(metabaseEmbedConfigured()).toBe(false);
    const embed = await buildMetabaseDashboardEmbed("asistencia");
    expect(embed.configured).toBe(false);
    expect(embed.missing).toContain("METABASE_EMBEDDING_SECRET");
    expect(JSON.stringify(embed)).not.toContain("alias-secret");
  });

  it("signs a dashboard token when the secret is present", async () => {
    const secret = "unit-test-embedding-secret-not-for-deploy";
    vi.stubEnv("METABASE_URL", "http://127.0.0.1:3200");
    vi.stubEnv("METABASE_EMBEDDING_SECRET", secret);
    vi.stubEnv("METABASE_DASHBOARD_ASISTENCIA_ID", "7");
    const embed = await buildMetabaseDashboardEmbed("asistencia");
    expect(embed.configured).toBe(true);
    expect(embed.embedUrl.startsWith("http://127.0.0.1:3200/embed/dashboard/")).toBe(true);
    expect(embed.embedUrl).not.toContain(secret);
    const token = embed.embedUrl.split("/embed/dashboard/")[1]?.split("#")[0] ?? "";
    const verified = await jwtVerify(token, new TextEncoder().encode(secret));
    expect(verified.payload.resource).toEqual({ dashboard: 7 });
  });
});
