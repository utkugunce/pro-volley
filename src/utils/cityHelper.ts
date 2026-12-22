import { slugify } from "./slugify";

export const HIDDEN_CITY_SLUGS: string[] = [];

export function isCityHidden(_slug: string): boolean {
  return false;
}

export interface CityEntry {
  ilid: string;
  name: string;
  slug: string;
  matches_count?: number;
}

export function getAllCitiesList(): CityEntry[] {
  return [];
}

export function getCityNameFromSlug(slug: string): string {
  if (!slug || slug === "all" || slug === "Tüm İller") {
    return "Tüm İller";
  }
  const cleanSlug = slugify(slug);
  if (!cleanSlug) return "Tüm İller";
  return slug.charAt(0).toLocaleUpperCase("tr-TR") + slug.slice(1);
}

export function isValidCitySlug(slug: string): boolean {
  return !slug || slug === "all";
}
