import fs from "fs";
import path from "path";
import { Kadinlar2LigData } from "@/types/kadinlar2Lig";
import { readJsonFileCached } from "./jsonFileCache";

function readLeagueJson(fileName: string, defaultLig: string): Kadinlar2LigData {
  const filePath = path.join(process.cwd(), "data", fileName);
  if (!fs.existsSync(filePath)) {
    return {
      metadata: {
        lig_adi: defaultLig,
        sezon: "2026-2027",
        kategori: "Büyük Erkekler",
        guncellenme_zamani: "",
        toplam_grup_sayisi: 0,
        toplam_takim_sayisi: 0,
        toplam_mac_sayisi: 0,
        volleybox_eslesme_sayisi: 0,
        resmi_kaynaklar: {
          tvf_puan_durumu: "",
          tvf_fikstur: "",
          tvf_fsw_portal: "",
          volleybox_turnuva: "",
          volleybox_maclar: "",
        },
      },
      gruplar: [],
      tum_takimlar: [],
      tum_maclar: [],
    };
  }
  return readJsonFileCached<Kadinlar2LigData>(filePath);
}

/** Sunucu tarafında SMS Grup Efeler Ligi JSON verisini diskten okur. */
export function getEfelerLigiData(): Kadinlar2LigData {
  return readLeagueJson("efeler_ligi.json", "SMS Grup Efeler Ligi");
}

/** Sunucu tarafında Erkekler Voleybol 1. Ligi JSON verisini diskten okur. */
export function getErkekler1LigData(): Kadinlar2LigData {
  return readLeagueJson("erkekler_1_lig.json", "Arabica Coffee House Erkekler Voleybol 1. Ligi");
}

/** Sunucu tarafında Uzman Posta Erkekler Voleybol 2. Ligi JSON verisini diskten okur. */
export function getErkekler2LigData(): Kadinlar2LigData {
  return readLeagueJson("erkekler_2_lig.json", "Uzman Posta Erkekler Voleybol 2. Ligi");
}
