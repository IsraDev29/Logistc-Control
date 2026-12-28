import { describe, expect, it } from "vitest";
import { readGoogleClientId, resolveGoogleClientId } from "./_core/googleClientId";
import { publicAppConfig, publicAppScript } from "./_core/publicConfig";

describe("Google client id resolution", () => {
  it("reads GOOGLE_CLIENT_ID and falls back to VITE_GOOGLE_CLIENT_ID", () => {
    expect(readGoogleClientId({ GOOGLE_CLIENT_ID: "server-client-id" })).toBe("server-client-id");
    expect(readGoogleClientId({ VITE_GOOGLE_CLIENT_ID: "vite-client-id" })).toBe("vite-client-id");
    expect(readGoogleClientId({ GOOGLE_CLIENT_ID: "  \"quoted-client-id\"  " })).toBe("quoted-client-id");
    expect(readGoogleClientId({})).toBe("");
  });

  it("publishes only the resolved public client id", () => {
    const env = {
      GOOGLE_CLIENT_ID: "public-client-id",
      JWT_SECRET: "secret-jwt-value",
      DATABASE_URL: "postgres://secret-db-password",
    };
    expect(publicAppConfig(env).googleClientId).toBe("public-client-id");
    expect(resolveGoogleClientId(env)).toBe("public-client-id");
    const script = publicAppScript(env);
    expect(script).toContain("public-client-id");
    expect(script).not.toContain("secret-jwt-value");
    expect(script).not.toContain("secret-db-password");
  });

  it("publishes the configurable API and Metabase URLs without secrets", () => {
    const env = {
      VITE_API_BASE_URL: "https://sigol-api.example",
      VITE_METABASE_URL: "https://metabase.example",
      JWT_SECRET: "secret-jwt-value",
    };
    expect(publicAppConfig(env)).toMatchObject({
      apiBaseUrl: "https://sigol-api.example",
      metabaseUrl: "https://metabase.example",
    });
    expect(publicAppScript(env)).not.toContain("secret-jwt-value");
  });
});
