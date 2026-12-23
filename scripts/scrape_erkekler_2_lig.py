"""
TVF Uzman Posta Erkekler Voleybol 2. Ligi Scraper
-------------------------------------------------
5 grubun puan cetvelini ve fikstürünü TVF Livewire servisinden çeker,
data/erkekler_2_lig.json dosyasını oluşturur.
"""

import json
import os
import sys
import time
from datetime import datetime

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

import httpx
from bs4 import BeautifulSoup
from scripts.atomic_write import atomic_write_json
from scripts.data_quality import fetch_with_retry

DATA_DIR = os.path.join(BASE_DIR, "data")
OUTPUT_FILE = os.path.join(DATA_DIR, "erkekler_2_lig.json")
VBM_FILE = os.path.join(DATA_DIR, "volleybox-mappings.json")

WITHDRAWN_TEAMS = ("CİZRE ATLETİK", "CIZRE ATLETIK")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Content-Type": "application/json",
    "X-Livewire": "true",
}


def clean_text(val):
    if not val:
        return ""
    return val.strip() if isinstance(val, str) else str(val).strip()


def load_team_mappings():
    if not os.path.exists(VBM_FILE):
        return {}
    with open(VBM_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)
    by_name = {}
    for m in data.get("mappings", []):
        cat = m.get("internal_category", "")
        if "Erkekler" not in cat or "2. Lig" not in cat:
            continue
        url = m.get("volleybox_url")
        name = m.get("matched_as")
        for key in [m.get("internal_name", ""), name or "", *(m.get("aliases") or [])]:
            k = clean_text(key).upper()
            if k and url:
                by_name[k] = (url, name)
    return by_name


def extract_standings(snap_dict, group_no: int, team_map):
    lp = snap_dict.get("data", {}).get("leaguePoints", [])
    teams = []
    if lp and len(lp) > 0:
        table_obj = lp[0]
        if isinstance(table_obj, dict) and "puantablosu" in table_obj:
            for sub in table_obj["puantablosu"]:
                if isinstance(sub, list):
                    for item in sub:
                        t = None
                        if isinstance(item, list) and len(item) > 0 and isinstance(item[0], dict) and "TAKIMADI" in item[0]:
                            t = item[0]
                        elif isinstance(item, dict) and "TAKIMADI" in item:
                            t = item
                        if t:
                            t_name = clean_text(t.get("TAKIMADI", ""))
                            if any(w in t_name.upper() for w in WITHDRAWN_TEAMS):
                                continue
                            vb_info = team_map.get(t_name.upper())
                            teams.append({
                                "sira": int(t.get("SNO", 0)) if str(t.get("SNO", "0")).isdigit() else 0,
                                "takim_id": str(t.get("TAKIMID", "")),
                                "takim_adi": t_name,
                                "o": int(t.get("O", 0) or 0),
                                "g": int(t.get("G", 0) or 0),
                                "m": int(t.get("M", 0) or 0),
                                "p": int(t.get("P", 0) or 0),
                                "as": int(t.get("A", 0) or 0),
                                "vs": int(t.get("V", 0) or 0),
                                "sav": clean_text(t.get("SAV", "0")),
                                "asp": int(t.get("ASP", 0) or 0),
                                "vsp": int(t.get("VSP", 0) or 0),
                                "spav": clean_text(t.get("SPAV", "0")),
                                "a3_0": int(t.get("A3_0", 0) or 0),
                                "a3_1": int(t.get("A3_1", 0) or 0),
                                "a3_2": int(t.get("A3_2", 0) or 0),
                                "v2_3": int(t.get("V2_3", 0) or 0),
                                "v1_3": int(t.get("V1_3", 0) or 0),
                                "v0_3": int(t.get("V0_3", 0) or 0),
                                "logo": t.get("LOGO") or "",
                                "sezon": clean_text(t.get("SEZON", "2026-2027")),
                                "grup_no": group_no,
                                "grup_adi": f"Grup {group_no}",
                                "volleybox_url": vb_info[0] if vb_info else None,
                                "volleybox_name": vb_info[1] if vb_info else t_name,
                            })
    return teams


def extract_fixtures(snap_dict, group_no: int, team_map, existing_vb):
    lf = snap_dict.get("data", {}).get("leagueFixture", [])
    matches = []
    for item in lf:
        if isinstance(item, dict):
            for week_key, week_data in item.items():
                if isinstance(week_data, list):
                    for sub in week_data:
                        if isinstance(sub, list):
                            for match_item in sub:
                                m = None
                                if isinstance(match_item, list) and len(match_item) > 0 and isinstance(match_item[0], dict) and "ATAKIMI" in match_item[0]:
                                    m = match_item[0]
                                elif isinstance(match_item, dict) and "ATAKIMI" in match_item:
                                    m = match_item
                                if m and m.get("ATAKIMI"):
                                    set_sonuclari = clean_text(m.get("SETSONUCLARI", "")).strip()
                                    set_a = clean_text(m.get("SETA", ""))
                                    set_b = clean_text(m.get("SETB", ""))
                                    skor = f"{set_a} - {set_b}" if (set_a != "" and set_b != "") else "- : -"
                                    t_a = clean_text(m.get("ATAKIMI", ""))
                                    t_b = clean_text(m.get("BTAKIMI", ""))
                                    if any(w in t_a.upper() for w in WITHDRAWN_TEAMS) or any(w in t_b.upper() for w in WITHDRAWN_TEAMS):
                                        continue
                                    vb_a = team_map.get(t_a.upper())
                                    vb_b = team_map.get(t_b.upper())
                                    mid = f"e2l_g{group_no}_m{m.get('MACNO', '')}_{m.get('ATAKIMIID', '')}_{m.get('BTAKIMIID', '')}"
                                    match_obj = {
                                        "id": mid,
                                        "mac_no": str(m.get("MACNO", "")),
                                        "grup_no": group_no,
                                        "grup_adi": f"Grup {group_no}",
                                        "hafta": int(week_key) if str(week_key).isdigit() else 1,
                                        "devre": int(m.get("DEVRE", 1) or 1),
                                        "tarih": clean_text(m.get("TARIH", "")),
                                        "gun": clean_text(m.get("GUN", "")),
                                        "saat": clean_text(m.get("SAAT", "")),
                                        "sehir": clean_text(m.get("IL", "")),
                                        "salon": clean_text(m.get("YER", "")),
                                        "takim_a": t_a,
                                        "takim_b": t_b,
                                        "takim_a_id": str(m.get("ATAKIMIID", "")),
                                        "takim_b_id": str(m.get("BTAKIMIID", "")),
                                        "takim_a_logo": m.get("ALOGONAME") or "",
                                        "takim_b_logo": m.get("BLOGONAME") or "",
                                        "set_a": set_a,
                                        "set_b": set_b,
                                        "skor": skor,
                                        "set_sonuclari": set_sonuclari,
                                        "durum": "BİTTİ" if (set_a != "" and set_b != "") else "OYNANACAK",
                                        "mac_durumu_kod": str(m.get("MACDURUMU", "")),
                                        "takim_a_volleybox_url": vb_a[0] if vb_a else None,
                                        "takim_b_volleybox_url": vb_b[0] if vb_b else None,
                                        "takim_a_volleybox_name": vb_a[1] if vb_a else t_a,
                                        "takim_b_volleybox_name": vb_b[1] if vb_b else t_b,
                                    }
                                    if mid in existing_vb:
                                        match_obj["volleybox"] = existing_vb[mid]
                                    matches.append(match_obj)
    return matches


def run_erkekler_2_lig_scraper(sync_volleybox: bool = True):
    print("=" * 70)
    print("🏐 TVF UZMAN POSTA ERKEKLER VOLEYBOL 2. LİGİ (5 GRUP)")
    print("=" * 70)
    os.makedirs(DATA_DIR, exist_ok=True)

    existing_vb = {}
    prev_sync_updated_at = None
    if os.path.exists(OUTPUT_FILE):
        try:
            prev = json.load(open(OUTPUT_FILE, "r", encoding="utf-8"))
            prev_sync_updated_at = prev.get("metadata", {}).get("volleybox_sync_updated_at")
            for m in prev.get("tum_maclar", []):
                if isinstance(m.get("volleybox"), dict):
                    existing_vb[m.get("id")] = m["volleybox"]
        except Exception:
            pass

    team_map = load_team_mappings()
    client = httpx.Client(headers=HEADERS, timeout=30)

    r_s = fetch_with_retry(
        "TVF E2L standings",
        lambda: client.get("https://tvf.org.tr/lig/erkekler-2-ligi?sekme=puan-durumu"),
        max_attempts=3,
        initial_delay=1.0,
    )
    soup_s = BeautifulSoup(r_s.text, "html.parser")
    csrf_s = soup_s.find("meta", attrs={"name": "csrf-token"})["content"]
    client.headers["X-CSRF-TOKEN"] = csrf_s
    target_s = next((t for t in soup_s.find_all(attrs={"wire:snapshot": True}) if "leaguePoints" in t["wire:snapshot"]), None)
    if not target_s:
        print("❌ TVF E2L Standings snapshot bulunamadı!")
        return False
    snap_s1_str = target_s["wire:snapshot"]

    r_f = fetch_with_retry(
        "TVF E2L fixtures",
        lambda: client.get("https://tvf.org.tr/lig/erkekler-2-ligi?sekme=fikstur"),
        max_attempts=3,
        initial_delay=1.0,
    )
    soup_f = BeautifulSoup(r_f.text, "html.parser")
    csrf_f = soup_f.find("meta", attrs={"name": "csrf-token"})["content"]
    target_f = next((t for t in soup_f.find_all(attrs={"wire:snapshot": True}) if "leagueFixture" in t["wire:snapshot"]), None)
    if not target_f:
        print("❌ TVF E2L Fixtures snapshot bulunamadı!")
        return False
    snap_f1_str = target_f["wire:snapshot"]

    groups_data = []
    all_teams = []
    all_matches = []

    for gid in range(1, 6):
        if gid == 1:
            g_teams = extract_standings(json.loads(snap_s1_str), gid, team_map)
            g_matches = extract_fixtures(json.loads(snap_f1_str), gid, team_map, existing_vb)
        else:
            client.headers["X-CSRF-TOKEN"] = csrf_s
            res_s = fetch_with_retry(
                f"TVF E2L standings G{gid}",
                lambda: client.post("https://tvf.org.tr/livewire/update", json={
                    "_token": csrf_s,
                    "components": [{"snapshot": snap_s1_str, "updates": {}, "calls": [{"path": "", "method": "setFilter", "params": ["GR", str(gid)]}]}],
                }),
                max_attempts=3,
                initial_delay=0.5,
            )
            g_teams = extract_standings(json.loads(res_s.json()["components"][0]["snapshot"]), gid, team_map) if res_s.status_code == 200 else []

            client.headers["X-CSRF-TOKEN"] = csrf_f
            res_f = fetch_with_retry(
                f"TVF E2L fixtures G{gid}",
                lambda: client.post("https://tvf.org.tr/livewire/update", json={
                    "_token": csrf_f,
                    "components": [{"snapshot": snap_f1_str, "updates": {}, "calls": [{"path": "", "method": "setFilter", "params": ["GR", str(gid)]}]}],
                }),
                max_attempts=3,
                initial_delay=0.5,
            )
            g_matches = extract_fixtures(json.loads(res_f.json()["components"][0]["snapshot"]), gid, team_map, existing_vb) if res_f.status_code == 200 else []
            time.sleep(0.15)

        print(f"  ✅ Grup {gid}: {len(g_teams)} takım, {len(g_matches)} maç")
        groups_data.append({
            "grup_no": gid,
            "grup_adi": f"Grup {gid}",
            "puan_durumu": g_teams,
            "mac_sayisi": len(g_matches),
        })
        all_teams.extend(g_teams)
        all_matches.extend(g_matches)

    output = {
        "metadata": {
            "lig": "Uzman Posta Erkekler Voleybol 2. Ligi",
            "sezon": "2026-2027",
            "guncellenme_zamani": datetime.now().isoformat(),
            "grup_sayisi": 5,
            "toplam_takim_sayisi": len(all_teams),
            "toplam_mac_sayisi": len(all_matches),
            "tamamlanan_mac_sayisi": sum(1 for m in all_matches if m["durum"] == "BİTTİ"),
            "volleybox_eslesme_sayisi": sum(1 for t in all_teams if t.get("volleybox_url")),
            "resmi_kaynaklar": {
                "tvf": "https://tvf.org.tr/lig/erkekler-2-ligi",
                "volleybox_turnuva": "https://volleybox.net/tr/men-turkiye-erkekler-voleybol-2-ligi-2026-27-o45046",
            },
        },
        "gruplar": groups_data,
        "tum_takimlar": all_teams,
        "tum_maclar": all_matches,
    }
    if prev_sync_updated_at:
        output["metadata"]["volleybox_sync_updated_at"] = prev_sync_updated_at
    output["metadata"]["volleybox_synced_matches"] = sum(bool(m.get("volleybox", {}).get("synced")) for m in output["tum_maclar"])
    atomic_write_json(OUTPUT_FILE, output)
    print(f"🎉 Kaydedildi -> {OUTPUT_FILE} ({len(all_teams)} takım, {len(all_matches)} maç)")

    if sync_volleybox:
        try:
            from pathlib import Path
            from scripts.sync_volleybox_matches import sync_erkekler_2_lig_matches
            print("\n🏐 Volleybox Erkekler 2. Ligi maçları senkronize ediliyor...")
            synced, total = sync_erkekler_2_lig_matches(Path(OUTPUT_FILE))
            print(f"✅ Erkekler 2. Ligi: {synced} / {total} maç Volleybox ile eşleşti!")
        except Exception as e:
            print(f"⚠️ Volleybox maç senkronizasyonu atlandı: {e}")

    return True


if __name__ == "__main__":
    ok = run_erkekler_2_lig_scraper()
    sys.exit(0 if ok else 1)
