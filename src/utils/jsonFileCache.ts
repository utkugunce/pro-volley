import fs from "fs";

interface JsonCacheEntry<T> {
  mtimeMs: number;
  size: number;
  data: T;
}

const MAX_CACHE_ENTRIES = 64;
const jsonCache = new Map<string, JsonCacheEntry<unknown>>();

/**
 * Reads and parses a JSON file from disk with an in-memory cache keyed by
 * file path, mtimeMs, and size. Automatically invalidates when the file changes
 * on disk and stays bounded to prevent unbounded memory growth.
 */
export function readJsonFileCached<T>(filePath: string): T {
  const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
  const cached = jsonCache.get(filePath);

  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.data as T;
  }

  const raw = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf-8");
  const parsed = JSON.parse(raw) as T;

  if (jsonCache.size >= MAX_CACHE_ENTRIES && !jsonCache.has(filePath)) {
    const oldestKey = jsonCache.keys().next().value;
    if (oldestKey !== undefined) {
      jsonCache.delete(oldestKey);
    }
  }

  jsonCache.set(filePath, {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    data: parsed,
  });

  return parsed;
}

/**
 * Attempts to read and parse a JSON file with caching; returns null if the file
 * does not exist or cannot be parsed.
 */
export function tryReadJsonFileCached<T>(filePath: string): T | null {
  try {
    return readJsonFileCached<T>(filePath);
  } catch {
    return null;
  }
}

/**
 * Clears the in-memory JSON file cache (or a single path if provided).
 */
export function clearJsonFileCache(filePath?: string): void {
  if (filePath) {
    jsonCache.delete(filePath);
  } else {
    jsonCache.clear();
  }
}
