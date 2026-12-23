const TURKISH_CHAR_MAP: Record<string, string> = {
  İ: "i",
  I: "i",
  ı: "i",
  Ğ: "g",
  ğ: "g",
  Ü: "u",
  ü: "u",
  Ş: "s",
  ş: "s",
  Ö: "o",
  ö: "o",
  Ç: "c",
  ç: "c",
};

const TURKISH_CHAR_RE = /[İIıĞğÜüŞşÖöÇç]/g;
const NON_ALNUM_RE = /[^a-z0-9\s-]/g;
const WHITESPACE_RE = /\s+/g;
const MULTI_DASH_RE = /-+/g;
const TRIM_DASH_RE = /^-+|-+$/g;

const MAX_SLUG_CACHE_SIZE = 4096;
const slugCache = new Map<string, string>();

/**
 * Normalizes and converts Turkish strings to URL-friendly slugs.
 * Handles Turkish specific characters (ç, ğ, ı, ö, ş, ü, İ) and cleans punctuation.
 * Uses a single-pass character map and bounded memo cache for hot-loop efficiency.
 */
export function slugify(text: string): string {
  if (!text) return "";

  const cached = slugCache.get(text);
  if (cached !== undefined) {
    return cached;
  }

  const result = text
    .trim()
    .replace(TURKISH_CHAR_RE, (ch) => TURKISH_CHAR_MAP[ch] ?? ch)
    .toLowerCase()
    .replace(NON_ALNUM_RE, "")
    .replace(WHITESPACE_RE, "-")
    .replace(MULTI_DASH_RE, "-")
    .replace(TRIM_DASH_RE, "");

  if (slugCache.size >= MAX_SLUG_CACHE_SIZE) {
    slugCache.clear();
  }
  slugCache.set(text, result);

  return result;
}
