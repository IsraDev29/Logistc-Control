import { resolveGoogleClientId } from "./googleClientId";

export const ENV = {
  get appId() { return "logistics-control"; },
  get jwtSecret() { return process.env.JWT_SECRET ?? ""; },
  get sessionTtlHours() {
    const parsed = Number(process.env.SESSION_TTL_HOURS || "12");
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 720) : 12;
  },
  get databaseUrl() { return process.env.DATABASE_URL ?? ""; },
  get directDatabaseUrl() { return process.env.DIRECT_URL || process.env.DATABASE_URL || ""; },
  get oAuthServerUrl() { return process.env.OAUTH_API_URL ?? ""; },
  get isProduction() { return process.env.NODE_ENV === "production"; },
  get integrationApiUrl() { return process.env.INTEGRATION_API_URL ?? ""; },
  get integrationApiKey() { return process.env.INTEGRATION_API_KEY ?? ""; },
  get brevoApiKey() { return process.env.BREVO_API_KEY ?? ""; },
  get brevoSenderEmail() { return process.env.BREVO_SENDER_EMAIL ?? ""; },
  get brevoSenderName() { return process.env.BREVO_SENDER_NAME || "Logistics Control"; },
  get googleClientId() { return resolveGoogleClientId(); },
  get adminSignupCode() { return process.env.ADMIN_SIGNUP_CODE ?? ""; },
  get auditorSignupCode() { return process.env.AUDITOR_SIGNUP_CODE ?? ""; },

  // Multi-provider AI configuration (Admin & Auditor only)
  get aiProvider() {
    return (process.env.AI_PROVIDER || "gemini").toLowerCase();
  },
  get aiModel() {
    return process.env.AI_MODEL || "gemini-3.5-flash-lite";
  },
  get geminiApiKey() { return process.env.GEMINI_API_KEY ?? ""; },
  get openaiApiKey() { return process.env.OPENAI_API_KEY ?? ""; },
  get anthropicApiKey() { return process.env.ANTHROPIC_API_KEY ?? ""; },
  get aiBaseUrl() { return process.env.AI_BASE_URL ?? ""; },
  get aiApiKey() { return process.env.AI_API_KEY ?? ""; },
  get aiMaxTokens() {
    const parsed = Number(process.env.AI_MAX_TOKENS || "2048");
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 2048;
  },
  get aiTemperature() {
    const parsed = Number(process.env.AI_TEMPERATURE || "0.2");
    return Number.isFinite(parsed) ? parsed : 0.2;
  },
  get aiRateLimitPerMin() {
    const parsed = Number(process.env.AI_RATE_LIMIT_PER_MIN || "20");
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(Math.floor(parsed), 200) : 20;
  },
};
