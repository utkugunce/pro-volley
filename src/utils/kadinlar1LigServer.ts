import fs from "fs";
import path from "path";
import { Kadinlar2LigData } from "@/types/kadinlar2Lig";
import { readJsonFileCached } from "./jsonFileCache";

export type Kadinlar1LigData = Kadinlar2LigData;

/**
 * Sunucu tarafında Arabica Coffee House Kadınlar Voleybol 1. Ligi JSON verisini diskten önbellekli okur.
 * Yalnızca sunucu bileşenlerinde (Server Components / Route Handlers) kullanılmalıdır.
 */
export function getKadinlar1LigData(): Kadinlar1LigData {
  const filePath = path.join(process.cwd(), "data", "kadinlar_1_lig.json");
  if (!fs.existsSync(filePath)) {
    throw new Error(
      "data/kadinlar_1_lig.json dosyası bulunamadı. Lütfen önce scripts/scrape_kadinlar_1_lig.py çalıştırın."
    );
  }
  return readJsonFileCached<Kadinlar1LigData>(filePath);
}
