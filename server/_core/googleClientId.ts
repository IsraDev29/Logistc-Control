import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const LOCAL_ENV_FILES = [".env", ".env.local", ".env.development", ".env.development.local"];

function cleanClientId(value: string | undefined) {
  return (value ?? "").trim().replace(/^['"]|['"]$/g, "");
}

export function readGoogleClientId(env: NodeJS.ProcessEnv = process.env) {
  return cleanClientId(env.GOOGLE_CLIENT_ID) || cleanClientId(env.VITE_GOOGLE_CLIENT_ID);
}

function projectRoot() {
  return path.resolve(import.meta.dirname, "../..");
}

export function loadLocalGoogleEnv() {
  if (readGoogleClientId(process.env)) return;

  try {
    const root = projectRoot();
    for (const file of LOCAL_ENV_FILES) {
      const fullPath = path.join(root, file);
      if (!fs.existsSync(fullPath)) continue;
      dotenv.config({ path: fullPath, override: false });
      if (readGoogleClientId(process.env)) return;
    }
  } catch {
    // Workers and other runtimes may not expose a local .env file.
  }
}

export function resolveGoogleClientId(env: NodeJS.ProcessEnv = process.env) {
  if (env === process.env) loadLocalGoogleEnv();
  return readGoogleClientId(env);
}
