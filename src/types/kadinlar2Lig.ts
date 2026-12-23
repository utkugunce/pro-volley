import type { DiscrepancyInfo } from "@/types/fixture";

export interface Kadinlar2LigMetadata {
  lig_adi: string;
  sezon: string;
  kategori: string;
  guncellenme_zamani: string;
  volleybox_sync_updated_at?: string;
  volleybox_sync_status?: "cached" | "checked";
  tvf_missing_fixtures?: Kadinlar2LigMatch[];
  toplam_grup_sayisi: number;
  toplam_takim_sayisi: number;
  toplam_mac_sayisi: number;
  volleybox_eslesme_sayisi: number;
  resmi_kaynaklar: {
    tvf_puan_durumu: string;
    tvf_fikstur: string;
    tvf_fsw_portal: string;
    volleybox_turnuva: string;
    volleybox_maclar: string;
  };
}

export interface Kadinlar2LigTeam {
  sira: number;
  takim_id: string;
  takim_adi: string;
  o: number;
  g: number;
  m: number;
  p: number;
  as: number;
  vs: number;
  sav: string;
  asp: number;
  vsp: number;
  spav: string;
  a3_0: number;
  a3_1: number;
  a3_2: number;
  v2_3: number;
  v1_3: number;
  v0_3: number;
  logo: string;
  sezon: string;
  volleybox_url?: string | null;
  volleybox_name?: string | null;
  grup_no: number;
  grup_adi?: string;
  sehir?: string;
}

/** Kadınlar 2. Lig JSON'unda bazı maçlara eklenen Volleybox eşleşme bilgisi. */
export interface Kadinlar2LigVolleybox {
  synced?: boolean;
  match_id?: number | string | null;
  url?: string | null;
  match_url?: string | null;
  host_name?: string | null;
  guest_name?: string | null;
  home_team_name?: string;
  away_team_name?: string;
  home_team_url?: string | null;
  away_team_url?: string | null;
  score?: string | null;
  has_score?: boolean;
  status?: string;
  tournament_name?: string;
  date?: string | null;
  vb_date?: string | null;
  time?: string | null;
  vb_time?: string | null;
  vb_hall?: string | null;
  discrepancy?: DiscrepancyInfo | null;
}

export interface Kadinlar2LigMatch {
  id: string;
  mac_no: string;
  grup_no: number;
  grup_adi: string;
  hafta: number;
  devre: number;
  tarih: string;
  gun: string;
  saat: string;
  sehir: string;
  salon: string;
  takim_a: string;
  takim_b: string;
  takim_a_id: string;
  takim_b_id: string;
  takim_a_logo: string;
  takim_b_logo: string;
  set_a: string;
  set_b: string;
  skor: string;
  set_sonuclari: string;
  durum: "BİTTİ" | "OYNANACAK";
  mac_durumu_kod: string;
  takim_a_volleybox_url?: string | null;
  takim_b_volleybox_url?: string | null;
  takim_a_volleybox_name?: string | null;
  takim_b_volleybox_name?: string | null;
  volleybox_url?: string | null;
  volleybox?: Kadinlar2LigVolleybox | null;
  discrepancy?: DiscrepancyInfo | null;
}

export interface Kadinlar2LigGroup {
  grup_no: number;
  grup_adi: string;
  takim_sayisi: number;
  mac_sayisi: number;
  puan_durumu: Kadinlar2LigTeam[];
  fikstur: Kadinlar2LigMatch[];
}

export interface Kadinlar2LigData {
  metadata: Kadinlar2LigMetadata;
  gruplar: Kadinlar2LigGroup[];
  tum_maclar: Kadinlar2LigMatch[];
  tum_takimlar: Kadinlar2LigTeam[];
}
