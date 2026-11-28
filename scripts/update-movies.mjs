#!/usr/bin/env node
/**
 * 抓取豆瓣“正在热映”片单，生成站点电影数据快照与本地海报。
 *
 * 用法:
 *   npm run update:movies
 *   npm run update:movies -- --force   # 强制重新下载海报
 *
 * 数据源:
 *   - 片单: https://m.douban.com/rexxar/api/v2/subject_collection/movie_showing/items
 *   - 补充: https://movie.douban.com/j/subject_abstract?subject_id={id}
 *
 * 说明:
 *   - /v2/movie/{id} 详情接口有 IP 限流，不使用；片长/类型/地区/短评走 subject_abstract。
 *   - 片单 release_date 为 MM.DD，按当前年份补全；无日期的重映片排在末尾。
 */

import { mkdir, writeFile, rename, access } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_FILE = path.join(ROOT, "src", "data", "movies.json");
const POSTER_DIR = path.join(ROOT, "public", "movies");

const LIST_URL = "https://m.douban.com/rexxar/api/v2/subject_collection/movie_showing/items";
const ABSTRACT_URL = "https://movie.douban.com/j/subject_abstract?subject_id=";
const LIMIT = 40;
const ABSTRACT_DELAY_MS = 300;
const POSTER_DELAY_MS = 100;

const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const LIST_HEADERS = {
  "User-Agent": MOBILE_UA,
  Referer: "https://m.douban.com/movie/",
  Accept: "application/json",
};
const ABSTRACT_HEADERS = {
  "User-Agent": DESKTOP_UA,
  Referer: "https://movie.douban.com/",
  Accept: "application/json",
};
const IMAGE_HEADERS = {
  "User-Agent": DESKTOP_UA,
  Referer: "https://movie.douban.com/",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithTimeout(url, headers, timeoutMs = 20000) {
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} ${url} ${body.slice(0, 160)}`);
  }
  return res;
}

async function fetchJson(url, headers, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetchWithTimeout(url, headers);
      return await res.json();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        console.warn(`  ! 第 ${attempt} 次请求失败: ${error.message}，重试中...`);
        await sleep(800 * attempt);
      }
    }
  }
  throw lastError;
}

function cleanText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim();
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function currentYearInShanghai(now) {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
    }).format(now)
  );
}

function parseReleaseDate(item, now) {
  const raw = cleanText(item.release_date);
  let match = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) return `${match[1]}-${pad(match[2])}-${pad(match[3])}`;

  match = raw.match(/^(\d{1,2})\.(\d{1,2})$/);
  if (match) {
    const year = currentYearInShanghai(now);
    const iso = `${year}-${pad(match[1])}-${pad(match[2])}`;
    const date = new Date(`${iso}T00:00:00+08:00`);
    // 跨年档期：如果按当前年份推出的日期明显在未来，说明它属于上一年。
    if (date.getTime() - now.getTime() > 2 * 24 * 60 * 60 * 1000) {
      return `${year - 1}-${pad(match[1])}-${pad(match[2])}`;
    }
    return iso;
  }

  return null;
}

function monthDayLabel(iso) {
  if (!iso) return null;
  const [, month, day] = iso.split("-").map(Number);
  return `${month}月${day}日`;
}

function normalizeDuration(value) {
  if (!value) return null;
  const text = String(value).replace(/\(.*?\)/g, "").trim();
  return text || null;
}

function uniqueStrings(...groups) {
  const result = [];
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const entry of group) {
      const text = cleanText(typeof entry === "string" ? entry : entry?.name);
      if (text && !result.includes(text)) result.push(text);
    }
  }
  return result;
}

function splitRegion(value) {
  if (!value) return [];
  return String(value)
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildMovie(item, abstract, now) {
  const releaseDate = parseReleaseDate(item, now);
  const rawRating = Number(item.rating?.value ?? abstract?.rate);
  const rating = Number.isFinite(rawRating) && rawRating > 0 ? Math.round(rawRating * 10) / 10 : null;
  const ratingCount = Number(item.rating?.count ?? 0) || 0;
  const directors = uniqueStrings(item.directors, abstract?.directors);
  const actors = uniqueStrings(item.actors, abstract?.actors);
  const genres = uniqueStrings(abstract?.types);
  const countries = splitRegion(abstract?.region);

  return {
    id: String(item.id),
    title: cleanText(item.title),
    originalTitle: cleanText(item.original_title),
    year: cleanText(item.year) || null,
    poster: item.cover?.url || null,
    posterLocal: null,
    releaseDate,
    releaseDateLabel: monthDayLabel(releaseDate),
    genres,
    countries,
    directors: directors.slice(0, 3),
    actors: actors.slice(0, 5),
    duration: normalizeDuration(abstract?.duration),
    rating,
    ratingCount,
    shortComment: cleanText(abstract?.short_comment?.content),
    doubanUrl: `https://movie.douban.com/subject/${item.id}/`,
  };
}

async function fileExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function downloadPoster(movie, force) {
  if (!movie.poster) return false;
  const filePath = path.join(POSTER_DIR, `${movie.id}.jpg`);
  if (!force && (await fileExists(filePath))) return true;

  try {
    const res = await fetchWithTimeout(movie.poster, IMAGE_HEADERS, 30000);
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) {
      throw new Error(`unexpected content-type ${contentType}`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 1024) {
      throw new Error(`image too small (${buffer.length} bytes)`);
    }
    await writeFile(filePath, buffer);
    return true;
  } catch (error) {
    console.warn(`  ! 海报下载失败 ${movie.title}: ${error.message}`);
    return false;
  }
}

async function writeFileAtomic(filePath, content) {
  const tmp = `${filePath}.tmp`;
  await writeFile(tmp, content, "utf8");
  await rename(tmp, filePath);
}

function formatDateTimeShanghai(date) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(/\//g, "-");
}

async function main() {
  const force = process.argv.includes("--force");
  const now = new Date();

  console.log("获取豆瓣“正在热映”片单...");
  const list = await fetchJson(`${LIST_URL}?start=0&count=${LIMIT}`, LIST_HEADERS);
  const items = Array.isArray(list.subject_collection_items) ? list.subject_collection_items : [];
  if (items.length === 0) {
    throw new Error("片单为空，可能被豆瓣限流或接口已变更");
  }
  console.log(`  片单共 ${list.total ?? "?"} 部，本次取前 ${items.length} 部`);

  await mkdir(path.dirname(DATA_FILE), { recursive: true });
  await mkdir(POSTER_DIR, { recursive: true });

  console.log("获取片长、类型、地区和短评...");
  const abstracts = new Map();
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    try {
      const data = await fetchJson(`${ABSTRACT_URL}${item.id}`, ABSTRACT_HEADERS, 2);
      if (data?.r === 0 && data.subject) {
        abstracts.set(String(item.id), data.subject);
      } else {
        console.warn(`  ! ${item.title} 无有效补充信息`);
      }
    } catch (error) {
      console.warn(`  ! ${item.title} 补充信息失败: ${error.message}`);
    }
    if ((index + 1) % 10 === 0 || index === items.length - 1) {
      console.log(`  已处理 ${index + 1}/${items.length}`);
    }
    if (index < items.length - 1) await sleep(ABSTRACT_DELAY_MS);
  }

  const movies = items.map((item) => buildMovie(item, abstracts.get(String(item.id)) || null, now));
  movies.sort((a, b) => {
    if (a.releaseDate && b.releaseDate) {
      const byDate = b.releaseDate.localeCompare(a.releaseDate);
      if (byDate !== 0) return byDate;
    } else if (a.releaseDate) {
      return -1;
    } else if (b.releaseDate) {
      return 1;
    }
    return b.ratingCount - a.ratingCount;
  });

  console.log("下载海报...");
  let posterCount = 0;
  for (const movie of movies) {
    const ok = await downloadPoster(movie, force);
    if (ok) {
      movie.posterLocal = `/movies/${movie.id}.jpg`;
      posterCount += 1;
    }
    await sleep(POSTER_DELAY_MS);
  }

  const payload = {
    updatedAt: now.toISOString(),
    updatedAtLabel: formatDateTimeShanghai(now),
    source: "豆瓣电影 · 正在热映",
    sourceUrl: "https://m.douban.com/movie/",
    totalAvailable: Number(list.total) || movies.length,
    movies,
  };

  await writeFileAtomic(DATA_FILE, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(
    `完成：${movies.length} 部电影，${posterCount} 张本地海报，写入 ${path.relative(ROOT, DATA_FILE)}`
  );
}

main().catch((error) => {
  console.error(`更新电影数据失败: ${error.message}`);
  process.exit(1);
});

