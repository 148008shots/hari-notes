import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function loadEnvFile(filePath = path.join(ROOT, ".env")) {
  if (!existsSync(filePath)) return;
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

export async function configureProxy() {
  const proxyUrl =
    process.env.HTTPS_PROXY?.trim() ||
    process.env.https_proxy?.trim() ||
    process.env.HTTP_PROXY?.trim() ||
    process.env.http_proxy?.trim() ||
    "";

  if (!proxyUrl) return null;

  const { ProxyAgent, setGlobalDispatcher } = await import("undici");
  setGlobalDispatcher(new ProxyAgent(proxyUrl));
  return proxyUrl;
}

export function getTmdbCredentials() {
  return {
    token: process.env.TMDB_API_TOKEN?.trim() || "",
    apiKey: process.env.TMDB_API_KEY?.trim() || "",
  };
}

export function requireTmdbCredentials() {
  const credentials = getTmdbCredentials();
  if (!credentials.token && !credentials.apiKey) {
    throw new Error("未找到 TMDB 凭证。请在 .env 中设置 TMDB_API_TOKEN 或 TMDB_API_KEY。");
  }
  return credentials;
}
