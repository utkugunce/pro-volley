import fs from "fs";
import path from "path";
import { Kadinlar2LigData } from "@/types/kadinlar2Lig";
import { readJsonFileCached } from "./jsonFileCache";
import { loadKadinlar2LigWithFallback } from "./supabaseData";

/**
 * Sunucu tarafında Kadınlar 2. Ligi JSON verisini diskten önbellekli okur.
 * Yalnızca sunucu bileşenlerinde (Server Components / Route Handlers) kullanılmalıdır.
 */
export function getKadinlar2LigData(): Kadinlar2LigData {
  const filePath = path.join(process.cwd(), "data", "kadinlar_2_lig.json");
  if (!fs.existsSync(filePath)) {
    throw new Error(
      "data/kadinlar_2_lig.json dosyası bulunamadı. Lütfen önce scraper'ı çalıştırın."
    );
  }
  return readJsonFileCached<Kadinlar2LigData>(filePath);
}

/**
 * Önce Supabase'den önbellekli okur; erişilemezse data/kadinlar_2_lig.json disk yedeğine düşer.
 */
export async function getKadinlar2LigDataAsync(): Promise<Kadinlar2LigData> {
  return loadKadinlar2LigWithFallback();
}
