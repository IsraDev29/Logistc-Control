import { createRemoteJWKSet, jwtVerify } from "jose";
import { ENV } from "./_core/env";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function verifyGoogleIdToken(credential: string) {
  if (!ENV.googleClientId) throw new Error("GOOGLE_CLIENT_ID no está configurado.");
  const { payload } = await jwtVerify(credential, googleKeys, {
    audience: ENV.googleClientId,
    issuer: ["https://accounts.google.com", "accounts.google.com"],
  });
  if (payload.email_verified !== true || typeof payload.email !== "string" || typeof payload.sub !== "string") {
    throw new Error("Google no devolvió un correo verificado.");
  }
  const email = payload.email.trim().toLowerCase();
  const name = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : "";
  return { email, googleSub: payload.sub, name };
}
