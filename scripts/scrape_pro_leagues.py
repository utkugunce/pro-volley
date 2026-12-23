"""
TVF Profesyonel Ligler Scraper & Volleybox Eşleştirici
-------------------------------------------------------
Vodafone Sultanlar Ligi ve Arabica Coffee House Kadınlar Voleybol 1. Ligi (ve isteğe bağlı Kadınlar 2. Ligi)
resmi TVF puan durumlarını ve fikstürlerini çeker, Volleybox maçlarıyla senkronize eder.

Kullanım:
    python scripts/scrape_pro_leagues.py              # Sultanlar Ligi ve 1. Lig (Varsayılan)
    python scripts/scrape_pro_leagues.py --sultanlar  # Yalnızca Sultanlar Ligi
    python scripts/scrape_pro_leagues.py --1-lig      # Yalnızca Arabica Coffee House Kadınlar Voleybol 1. Ligi
    python scripts/scrape_pro_leagues.py --2-lig      # Yalnızca Kadınlar 2. Ligi
    python scripts/scrape_pro_leagues.py --all        # Sultanlar + 1. Lig + 2. Lig
"""

import sys
import os
import argparse
from pathlib import Path
from datetime import datetime

# Windows terminal UTF-8 encoding support
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

# Windows kullanici adinda Turkce/ASCII-disi karakterler oldugunda curl_cffi CA yolunu okuyamayabilir (curl error 77).
try:
    import certifi, tempfile, shutil
    _ca_orig = certifi.where()
    _tmp_ca = os.path.join(tempfile.gettempdir(), 'cacert_ascii.pem')
    if not os.path.exists(_tmp_ca):
        shutil.copy(_ca_orig, _tmp_ca)
    os.environ.setdefault('CURL_CA_BUNDLE', _tmp_ca)
    os.environ.setdefault('SSL_CERT_FILE', _tmp_ca)
except Exception:
    pass

from scripts.scrape_sultanlar_ligi import main as run_sultanlar
from scripts.scrape_kadinlar_1_lig import main as run_kadinlar_1
from scripts.scrape_kadinlar_2_lig import main as run_kadinlar_2
from scripts.scrape_efeler_ligi import run_efeler_ligi_scraper as run_efeler_fn
from scripts.scrape_erkekler_1_lig import run_erkekler_1_lig_scraper as run_erkekler_1
from scripts.scrape_erkekler_2_lig import run_erkekler_2_lig_scraper as run_erkekler_2


def main():
    parser = argparse.ArgumentParser(description="TVF Profesyonel Ligler Scraper")
    parser.add_argument("--sultanlar", action="store_true", help="Yalnızca Vodafone Sultanlar Ligi'ni çek")
    parser.add_argument("--1-lig", dest="kadinlar_1", action="store_true", help="Yalnızca Arabica Coffee House Kadınlar Voleybol 1. Ligi'ni çek")
    parser.add_argument("--2-lig", dest="kadinlar_2", action="store_true", help="Yalnızca Kadınlar 2. Ligi'ni çek")
    parser.add_argument("--efeler", dest="efeler", action="store_true", help="Yalnızca SMS Grup Efeler Ligi'ni çek")
    parser.add_argument("--erkekler-1", dest="erkekler_1", action="store_true", help="Yalnızca Erkekler Voleybol 1. Ligi'ni çek")
    parser.add_argument("--erkekler-2", dest="erkekler_2", action="store_true", help="Yalnızca Erkekler Voleybol 2. Ligi'ni çek")
    parser.add_argument("--all", action="store_true", help="Tüm profesyonel ligleri (Kadın & Erkek) çek")
    parser.add_argument("--tvf-only", action="store_true", help="Use only TVF; preserve existing Volleybox data")
    args = parser.parse_args()
    sync_volleybox = not args.tvf_only

    # Varsayılan: Eğer spesifik bayrak belirtilmemişse Sultanlar + 1. Lig çalıştırılır
    run_all = args.all
    has_specific = any([args.sultanlar, args.kadinlar_1, args.kadinlar_2, args.efeler, args.erkekler_1, args.erkekler_2])
    run_sult = run_all or args.sultanlar or not has_specific
    run_k1 = run_all or args.kadinlar_1 or not has_specific
    run_k2 = run_all or args.kadinlar_2
    run_ef = run_all or args.efeler
    run_e1 = run_all or args.erkekler_1
    run_e2 = run_all or args.erkekler_2

    print("=" * 80)
    print("🏆 TVF PROFESYONEL LİGLER VERİ SENKRONİZASYONU")
    print(f"⏰ Başlangıç Zamanı: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 80)

    results = {}

    if run_sult:
        print("\n" + "#" * 70)
        print("🌟 1. VODAFONE SULTANLAR LİGİ")
        print("#" * 70)
        try:
            results["Sultanlar Ligi"] = run_sultanlar(sync_volleybox=sync_volleybox)
        except Exception as e:
            print(f"❌ Sultanlar Ligi hatası: {e}")
            results["Sultanlar Ligi"] = False

    if run_k1:
        print("\n" + "#" * 70)
        print("⚡ 2. ARABICA COFFEE HOUSE KADINLAR VOLEYBOL 1. LİGİ")
        print("#" * 70)
        try:
            results["Kadınlar 1. Ligi"] = run_kadinlar_1(sync_volleybox=sync_volleybox)
        except Exception as e:
            print(f"❌ Kadınlar 1. Ligi hatası: {e}")
            results["Kadınlar 1. Ligi"] = False

    if run_k2:
        print("\n" + "#" * 70)
        print("🏐 3. KADINLAR 2. LİGİ")
        print("#" * 70)
        try:
            results["Kadınlar 2. Ligi"] = run_kadinlar_2(sync_volleybox=sync_volleybox)
        except Exception as e:
            print(f"❌ Kadınlar 2. Ligi hatası: {e}")
            results["Kadınlar 2. Ligi"] = False

    if run_ef:
        print("\n" + "#" * 70)
        print("🌟 4. SMS GRUP EFELER LİGİ")
        print("#" * 70)
        try:
            results["Efeler Ligi"] = run_efeler_fn(sync_volleybox=sync_volleybox)
        except Exception as e:
            print(f"❌ Efeler Ligi hatası: {e}")
            results["Efeler Ligi"] = False

    if run_e1:
        print("\n" + "#" * 70)
        print("🏐 4. ERKEKLER VOLEYBOL 1. LİGİ")
        print("#" * 70)
        try:
            results["Erkekler 1. Ligi"] = run_erkekler_1(sync_volleybox=sync_volleybox)
        except Exception as e:
            print(f"❌ Erkekler 1. Ligi hatası: {e}")
            results["Erkekler 1. Ligi"] = False

    if run_e2:
        print("\n" + "#" * 70)
        print("🏐 5. ERKEKLER VOLEYBOL 2. LİGİ")
        print("#" * 70)
        try:
            results["Erkekler 2. Ligi"] = run_erkekler_2(sync_volleybox=sync_volleybox)
        except Exception as e:
            print(f"❌ Erkekler 2. Ligi hatası: {e}")
            results["Erkekler 2. Ligi"] = False

    print("\n" + "=" * 80)
    print("📋 ÖZET SONUÇLAR:")
    for league, status in results.items():
        icon = "✅ BAŞARILI" if status else "❌ BAŞARISIZ"
        print(f"   • {league}: {icon}")
    print("=" * 80 + "\n")

    all_success = all(results.values())
    sys.exit(0 if all_success else 1)


if __name__ == "__main__":
    main()
