import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearJsonFileCache,
  readJsonFileCached,
  tryReadJsonFileCached,
} from "../jsonFileCache";

describe("jsonFileCache", () => {
  const tempDirs: string[] = [];

  const createTempJson = (name: string, payload: unknown): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pro-volley-cache-"));
    tempDirs.push(dir);
    const filePath = path.join(dir, name);
    fs.writeFileSync(filePath, JSON.stringify(payload), "utf-8");
    return filePath;
  };

  afterEach(() => {
    clearJsonFileCache();
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("caches parsed JSON and avoids re-reading unchanged files", () => {
    const filePath = createTempJson("sample.json", { count: 1 });
    const readSpy = vi.spyOn(fs, "readFileSync");

    const first = readJsonFileCached<{ count: number }>(filePath);
    const second = readJsonFileCached<{ count: number }>(filePath);

    expect(first).toEqual({ count: 1 });
    expect(second).toBe(first);
    expect(readSpy).toHaveBeenCalledTimes(1);
  });

  it("invalidates cached entry when file size or mtime changes", () => {
    const filePath = createTempJson("mutable.json", { v: 1 });
    const first = readJsonFileCached<{ v: number }>(filePath);
    expect(first.v).toBe(1);

    const updated = JSON.stringify({ v: 2, note: "updated" });
    fs.writeFileSync(filePath, updated, "utf-8");

    const second = readJsonFileCached<{ v: number; note?: string }>(filePath);
    expect(second).toEqual({ v: 2, note: "updated" });
    expect(second).not.toBe(first);
  });

  it("tryReadJsonFileCached returns null for missing or invalid files", () => {
    const missing = path.join(os.tmpdir(), "does-not-exist-pro-volley.json");
    expect(tryReadJsonFileCached(missing)).toBeNull();

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pro-volley-bad-"));
    tempDirs.push(dir);
    const badPath = path.join(dir, "bad.json");
    fs.writeFileSync(badPath, "{invalid json", "utf-8");
    expect(tryReadJsonFileCached(badPath)).toBeNull();
  });
});
