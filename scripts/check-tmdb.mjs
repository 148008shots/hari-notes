#!/usr/bin/env node
/**
 * 验证 TMDB 凭证是否可用。
 *
 * 用法:
 *   npm run check:tmdb
 *
 * 凭证读取顺序:
 *   1. 环境变量 TMDB_API_TOKEN（推荐，v4 Read Access Token）
 *   2. 环境变量 TMDB_API_KEY（v3 API Key）
 *   3. 项目根目录 .env 中的同名变量
 */

import { configureProxy, getTmdbCredentials, loadEnvFile } from "./lib/env.mjs";

loadEnvFile();

const proxyUrl = await configureProxy();
if (proxyUrl) console.log(`使用代理: ${proxyUrl}`);

const { token, apiKey } = getTmdbCredentials();

if (!token && !apiKey) {
  console.error("未找到 TMDB 凭证。");
  console.error("请在 hari-notes/.env 中设置：");
  console.error("  TMDB_API_TOKEN=你的_v4_read_access_token");
  console.error("或：");
  console.error("  TMDB_API_KEY=你的_v3_api_key");
  process.exit(1);
}

const headers = { Accept: "application/json" };
let url = "https://api.themoviedb.org/3/configuration";
let method;

if (token) {
  headers.Authorization = `Bearer ${token}`;
  method = "v4 Read Access Token";
} else {
  url += `?api_key=${encodeURIComponent(apiKey)}`;
  method = "v3 API Key";
}

console.log(`使用 ${method} 验证 TMDB...`);

try {
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.text();

  if (!res.ok) {
    let detail = body;
    try {
      const json = JSON.parse(body);
      detail = json.status_message || json.status_code || body;
    } catch {
      // 保留原始响应
    }
    console.error(`TMDB 验证失败：HTTP ${res.status} — ${String(detail).slice(0, 300)}`);
    if (res.status === 401) {
      console.error("请确认 token 完整、未带多余空格，且没有把 'Bearer ' 前缀一起粘进来。");
    }
    process.exit(1);
  }

  const data = JSON.parse(body);
  console.log("TMDB 验证成功 ✓");
  console.log(`  image base url: ${data.images?.base_url ?? "(unknown)"}`);
  console.log(`  change keys: ${(data.change_keys || []).slice(0, 5).join(", ")}...`);
} catch (error) {
  console.error(`TMDB 请求失败：${error.message}`);
  process.exit(1);
}
