#!/usr/bin/env python3
"""
scripts/sync_volleybox_matches.py
TVF resmi maçları ile Volleybox.net üzerindeki maçları senkronize eden motor.

Volleybox turnuva sayfalarındaki (/matches ve /ajax/get_matches) maçları çeker,
data/fixtures.json ve data/cities/*.json dosyalarındaki maçlarla karşılaştırır
ve her maça Volleybox senkronizasyon durumunu ve doğrudan maç bağlantısını ekler.

Kullanım:
    python scripts/sync_volleybox_matches.py
    python scripts/sync_volleybox_matches.py --city istanbul
"""

import os
import sys
import re
import json
import time
import random
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

# bs4 ve httpx opsiyonel import (salt eşleşme kontrolü ve doğrulama için modül import edildiğinde CI ortamında hata vermemesi için)
try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None

try:
    import httpx
except ImportError:
    httpx = None

try:
    from curl_cffi import requests as cffi_requests
    HAS_CURL_CFFI = True
except ImportError:
    cffi_requests = None
    HAS_CURL_CFFI = False


def ensure_scraper_dependencies():
    """Web scraping yapılacaksa bs4/httpx bağımlılıklarını doğrular, gerekirse .venv'e delege eder."""
    global BeautifulSoup, httpx
    if BeautifulSoup is None or httpx is None:
        venv_py = BASE_DIR / ".venv" / ("Scripts" if sys.platform == "win32" else "bin") / ("python.exe" if sys.platform == "win32" else "python")
        if venv_py.exists():
            import subprocess
            sys.exit(subprocess.call([str(venv_py)] + sys.argv))
        if BeautifulSoup is None:
            raise ImportError("No module named 'bs4'. Volleybox taraması için 'pip install beautifulsoup4' gereklidir.")
        if httpx is None:
            raise ImportError("No module named 'httpx'. Volleybox taraması için 'pip install httpx' gereklidir.")

DATA_DIR = BASE_DIR / "data"
MAPPINGS_FILE = DATA_DIR / "volleybox-mappings.json"
FIXTURES_FILE = DATA_DIR / "fixtures.json"
CITIES_DIR = DATA_DIR / "cities"
K2_FILE = DATA_DIR / "kadinlar_2_lig.json"


if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
    "Upgrade-Insecure-Requests": "1",
}

CITY_STOPWORDS = {
    "istanbul", "izmir", "ankara", "bursa", "nigde", "yalova", "antalya", "duzce", 
    "adana", "konya", "samsun", "trabzon", "kocaeli", "sakarya", "tekirdag", 
    "mersin", "gaziantep", "kayseri", "denizli", "eskisehir", "turkiye",
    "alanya", "manavgat", "kepez", "kemer", "gazipasa", "aydin", "kutahya",
    "kahramanmaras", "balikesir", "canakkale", "manisa", "hatay", "giresun",
    "afyon", "afyonkarahisar", "bilecik", "malatya", "usak", "kirsehir", "mugla",
    "bolu", "corum", "edirne", "elazig", "erzincan", "erzurum", "isparta",
    "kars", "kastamonu", "kirklareli", "mardin", "mus", "nevsehir", "ordu",
    "rize", "siirt", "sinop", "sivas", "tokat", "tunceli", "sanliurfa", "van",
    "yozgat", "zonguldak", "aksaray", "bayburt", "karaman", "kirikkale", "batman",
    "sirnak", "bartin", "ardahan", "igdir", "karabuk", "kilis", "osmaniye", "tavsanli"
}

GENERIC_WORDS = {
    "sk", "gsk", "kulubu", "kulub", "spor", "bld", "belediyesi", 
    "belediyespor", "belediye", "voleybol", "atletik", "akademi",
    "koleji", "kolej", "okullari", "okulu"
}


def tr_lower(text: str) -> str:
    if not text:
        return ""
    return text.replace("İ", "i").replace("I", "ı").lower()


def normalize_name(name: str) -> str:
    if not name:
        return ""
    s = tr_lower(name.strip())
    s = re.sub(r"^\s*[\(\[]\s*h\s*[\)\]]\s*[-–—]?\s*", "", s, flags=re.IGNORECASE).strip()
    # Türkçe karakter normalizasyonu
    s = (
        s.replace("ı", "i")
        .replace("ğ", "g")
        .replace("ü", "u")
        .replace("ş", "s")
        .replace("ö", "o")
        .replace("ç", "c")
    )
    s = s.replace(".", "")
    # Yaş kategorilerini ve kulüp eklerini temizle
    s = re.sub(r"\s+u\d+", "", s)
    s = re.sub(r"\bthy\b", "turk hava yollari", s)
    s = re.sub(r"\b(ii|ll)\b", "", s)
    pattern = r"\b(" + "|".join(GENERIC_WORDS) + r")\b"
    filtered = re.sub(pattern, "", s)
    res = re.sub(r"[^a-z0-9]", "", filtered)
    if not res:
        # Eğer generic words çıkarılınca hiçbir şey kalmıyorsa (örn: 'Akademi Atletik')
        res = re.sub(r"[^a-z0-9]", "", s)
    return res.strip()


def extract_team_meta(name: str) -> Tuple[str, Optional[str]]:
    """
    Takım isminden ana kök ismi ve varsa takım harfini ('a', 'b') ayıklar.
    Örn: 'Eczacıbaşı A' -> ('eczacibasi', 'a')
         'VakıfBank - B U16' -> ('vakifbank', 'b')
         'THY A' -> ('turk hava yollari', 'a')
         'Sarıyer Konak Spor Kulübü U16' -> ('sariyer konak', None)
    """
    if not name:
        return "", None
    s = tr_lower(name.strip())
    s = re.sub(r"^\s*[\(\[]\s*h\s*[\)\]]\s*[-–—]?\s*", "", s, flags=re.IGNORECASE).strip()
    s = (
        s.replace("ı", "i")
        .replace("ğ", "g")
        .replace("ü", "u")
        .replace("ş", "s")
        .replace("ö", "o")
        .replace("ç", "c")
    )
    s = s.replace(".", "")
    s = re.sub(r"\s+u\d+", "", s)
    s = re.sub(r"\bthy\b", "turk hava yollari", s)
    s = re.sub(r"\b(ii|ll)\b", "", s)

    # Takım harfi (A veya B) tespiti:
    # Hem parantezli (a)/(b), hem tireli - a/- b, hem de boşluklu a/b formatlarını yakala
    letter = None
    m_letter = re.search(r"(?:[\s\-_]+|\()([abc])(?:\s*[\)]|\s+|$)", s)
    if m_letter:
        letter = m_letter.group(1).lower()
        s = s[:m_letter.start()] + " " + s[m_letter.end():]

    pattern = r"\b(" + "|".join(GENERIC_WORDS) + r")\b"
    filtered = re.sub(pattern, " ", s)
    filtered = re.sub(r"[^a-z0-9\s]", " ", filtered)
    base = " ".join(filtered.split())
    if not base:
        # Eğer generic words çıkarılınca kök kalmıyorsa (örn: 'Akademi Atletik')
        s_clean = re.sub(r"[^a-z0-9\s]", " ", s)
        base = " ".join(s_clean.split())
    return base, letter


def clean_for_stopword_compare(name: str) -> str:
    if not name:
        return ""
    s = name.strip().lower()
    for tr, en in [("ı", "i"), ("ğ", "g"), ("ü", "u"), ("ş", "s"), ("ö", "o"), ("ç", "c"), ("İ", "i")]:
        s = s.replace(tr, en)
    s = s.replace(".", "")
    s = re.sub(r"\s+u\d+", "", s)
    s = re.sub(r"(?:[\s\-_]+|\()a(?:\s*[\)]|\s+|$)", " ", s)
    return re.sub(r"[^a-z0-9]", "", s)


def team_match_score(tvf_name: str, vb_name: str, synonyms: set) -> int:
    t_norm = normalize_name(tvf_name)
    v_norm = normalize_name(vb_name)
    tvf_base, tvf_letter = extract_team_meta(tvf_name)
    vb_base, vb_letter = extract_team_meta(vb_name)

    # 0. Doğrudan TVF adı ile Volleybox adı eşitliği:
    if t_norm and v_norm and t_norm == v_norm:
        if t_norm in CITY_STOPWORDS or v_norm in CITY_STOPWORDS:
            if (
                tvf_name.lower().replace(" ", "") == vb_name.lower().replace(" ", "")
                or clean_for_stopword_compare(tvf_name) == clean_for_stopword_compare(vb_name)
            ):
                return 100
        else:
            return 100

    if tvf_base and vb_base and (tvf_base == vb_base or tvf_base.replace(" ", "") == vb_base.replace(" ", "")):
        letter_compat = (tvf_letter == vb_letter) or (tvf_letter in (None, "a") and vb_letter in (None, "a"))
        if letter_compat:
            if tvf_base not in CITY_STOPWORDS and vb_base not in CITY_STOPWORDS:
                return 100
            elif (
                tvf_name.lower().replace(" ", "") == vb_name.lower().replace(" ", "")
                or clean_for_stopword_compare(tvf_name) == clean_for_stopword_compare(vb_name)
            ):
                return 100

    # 1. Synonym / Alias Eşleşmesi (En Yüksek Öncelik):
    for syn in synonyms:
        s_norm = normalize_name(syn)
        if s_norm and v_norm and s_norm == v_norm:
            # Sadece şehir stopword'ü ise tam isim eşitliğini kontrol et
            if s_norm in CITY_STOPWORDS or v_norm in CITY_STOPWORDS:
                if (
                    syn.lower().replace(" ", "") == vb_name.lower().replace(" ", "")
                    or clean_for_stopword_compare(syn) == clean_for_stopword_compare(vb_name)
                ):
                    return 100
            else:
                return 100

        s_base, s_letter = extract_team_meta(syn)
        if s_base and vb_base:
            if (s_base == vb_base or s_base.replace(" ", "") == vb_base.replace(" ", "")):
                letter_compat = (s_letter == vb_letter) or (s_letter in (None, "a") and vb_letter in (None, "a"))
                if letter_compat:
                    if s_base not in CITY_STOPWORDS and vb_base not in CITY_STOPWORDS:
                        return 100
                    elif (
                        syn.lower().replace(" ", "") == vb_name.lower().replace(" ", "")
                        or clean_for_stopword_compare(syn) == clean_for_stopword_compare(vb_name)
                    ):
                        return 100

    if not tvf_base or not vb_base:
        return 0

    # 1. Harf (A / B / C) uyumu kontrolü:
    if tvf_letter and vb_letter and tvf_letter != vb_letter:
        return 0
    if tvf_letter in ("b", "c") and vb_letter != tvf_letter:
        return 0
    if vb_letter in ("b", "c") and tvf_letter != vb_letter:
        return 0

    # 2. İsim kökü kontrolü:
    tvf_compact = tvf_base.replace(" ", "")
    vb_compact = vb_base.replace(" ", "")

    if tvf_compact == vb_compact:
        if tvf_compact in CITY_STOPWORDS or vb_compact in CITY_STOPWORDS:
            if (
                tvf_name.lower().replace(" ", "") == vb_name.lower().replace(" ", "")
                or clean_for_stopword_compare(tvf_name) == clean_for_stopword_compare(vb_name)
            ):
                return 100
            return 0
        return 100

    # 3. Alt kelime (substring) kontrolü:
    # Sadece ve sadece şehir adı DIŞINDAKİ özgün kökler için geçerlidir!
    if tvf_compact not in CITY_STOPWORDS and vb_compact not in CITY_STOPWORDS:
        tvf_non_city = "".join([w for w in tvf_base.split() if w not in CITY_STOPWORDS])
        vb_non_city = "".join([w for w in vb_base.split() if w not in CITY_STOPWORDS])
        if len(tvf_non_city) >= 4 and len(vb_non_city) >= 4:
            if tvf_non_city in vb_non_city or vb_non_city in tvf_non_city:
                return 70

    # 4. Kelime bazlı eşleşme (en az 3 harfli kelimeler, şehir isimleri hariç):
    tvf_words = [w for w in tvf_base.split() if len(w) >= 3 and w not in CITY_STOPWORDS]
    vb_words = [w for w in vb_base.split() if len(w) >= 3 and w not in CITY_STOPWORDS]
    if any(w in vb_words for w in tvf_words):
        return 50

    return 0


def is_team_compatible(tvf_name: str, vb_name: str, synonyms: set) -> bool:
    return team_match_score(tvf_name, vb_name, synonyms) > 0


def extract_tournament_id(url: str) -> Optional[str]:
    # Örn: https://women.volleybox.net/women-stanbul-super-ligi-u18-2026-27-o50864 -> 50864
    m = re.search(r"-o(\d+)", url)
    return m.group(1) if m else None


def get_cffi_client(target: str = "safari17_0"):
    c = cffi_requests.Session(impersonate=target)
    c.headers["Accept-Language"] = "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7"
    return c


VOLLEYBOX_CACHE_DIR = BASE_DIR / "data" / ".cache" / "volleybox"
VOLLEYBOX_CACHE_TTL_SECONDS = int(os.environ.get("VOLLEYBOX_CACHE_TTL_SECONDS", "3600"))
_VOLLEYBOX_RATE_LIMITED = False


def _is_rate_limited_response(resp) -> bool:
    if resp is None:
        return False
    if resp.status_code == 429:
        return True
    if resp.status_code == 403:
        body = (getattr(resp, "text", "") or "").lower()
        if "1015" in body or "rate limit" in body or "you are being rate limited" in body:
            return True
    return False


def _load_cached_tournament_matches(tournament_id: str) -> Optional[List[Dict[str, Any]]]:
    if VOLLEYBOX_CACHE_TTL_SECONDS <= 0 or os.environ.get("VOLLEYBOX_NO_CACHE") == "1":
        return None
    cache_path = VOLLEYBOX_CACHE_DIR / f"{tournament_id}.json"
    if not cache_path.exists():
        return None
    try:
        age = time.time() - cache_path.stat().st_mtime
        if age > VOLLEYBOX_CACHE_TTL_SECONDS:
            return None
        with open(cache_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, list) and len(data) > 0:
            print(f"  📦 Volleybox önbelleğinden okundu (o{tournament_id}, {int(age // 60)} dk önce): {len(data)} maç")
            return data
    except Exception:
        return None
    return None


def _save_cached_tournament_matches(tournament_id: str, matches: List[Dict[str, Any]]) -> None:
    if not matches or VOLLEYBOX_CACHE_TTL_SECONDS <= 0:
        return
    try:
        VOLLEYBOX_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_path = VOLLEYBOX_CACHE_DIR / f"{tournament_id}.json"
        with open(cache_path, "w", encoding="utf-8") as f:
            json.dump(matches, f, ensure_ascii=False)
    except Exception:
        pass


class VolleyboxMatchFeed(list):
    """A live complete feed, distinct from cached/partial/plain-list evidence."""


def fetch_volleybox_tournament_matches(tournament_url: str) -> List[Dict[str, Any]]:
    global _VOLLEYBOX_RATE_LIMITED
    ensure_scraper_dependencies()
    tournament_id = extract_tournament_id(tournament_url)
    if not tournament_id:
        return []

    cached = _load_cached_tournament_matches(tournament_id)
    if cached is not None:
        return cached

    if _VOLLEYBOX_RATE_LIMITED:
        print(f"  [UYARI] Önceki istekte Volleybox hız sınırı (1015/429) görüldüğü için atlanıyor ({tournament_url.split('/')[-1]}). Kayıtlı eşleşmeler korunacak.")
        return []

    matches_url = tournament_url.rstrip("/") + "/matches"

    client = None
    try:
        if HAS_CURL_CFFI:
            resp = None
            for idx, imp in enumerate(["safari17_0", "chrome124"]):
                if idx > 0:
                    time.sleep(random.uniform(2.0, 3.5))
                try:
                    if client:
                        client.close()
                    client = get_cffi_client(imp)
                    resp = client.get(matches_url, timeout=15.0)
                    if resp.status_code == 200:
                        break
                    if _is_rate_limited_response(resp):
                        break
                except Exception:
                    continue
            if resp is None:
                return []
        else:
            client = httpx.Client(headers=HEADERS, timeout=15.0, follow_redirects=True)
            resp = client.get(matches_url, timeout=15.0)

        if _is_rate_limited_response(resp):
            _VOLLEYBOX_RATE_LIMITED = True
            print(f"  [UYARI] Volleybox hız sınırına (429/1015) ulaşıldı ({tournament_url.split('/')[-1]}). Kalan Volleybox istekleri durduruluyor ve mevcut veriler korunuyor.")
            client.close()
            return []
        if resp.status_code == 403:
            print(f"  [UYARI] Volleybox erişimi 403 ile reddetti ({tournament_url.split('/')[-1]}). Kayıtlı maç eşleşmeleri korunacak.")
            client.close()
            return []
        resp.raise_for_status()
        html = resp.text
    except Exception as e:
        print(f"  [UYARI] Turnuva sayfası okunamadı ({tournament_url}): {e}")
        if client:
            client.close()
        return []

    soup = BeautifulSoup(html, "html.parser")
    
    # 1. Tur / Round butonlarını bul
    round_ids = set()
    r_div = soup.find("div", class_="matches_tournament_rounds")
    if r_div:
        for btn in r_div.find_all("button"):
            onclick = btn.get("onclick", "")
            m = re.search(r"changeTournamentRound\(\s*\d+\s*,\s*(\d+)\s*\)", onclick)
            if m:
                round_ids.add(m.group(1))

    # Eğer round butonu yoksa varsayılan 1
    if not round_ids:
        round_ids.add("1")

    all_match_boxes = []
    complete = True

    # 2. Her round için maçları topla (GET matches_url?round_id=X)
    for rid in sorted(round_ids, key=lambda x: int(x) if x.isdigit() else 0):
        round_url = f"{matches_url}?round_id={rid}"
        try:
            time.sleep(random.uniform(2.0, 3.5))
            r_resp = client.get(round_url, timeout=15.0)
            if _is_rate_limited_response(r_resp):
                complete = False
                _VOLLEYBOX_RATE_LIMITED = True
                print(f"  [UYARI] Round {rid} için Volleybox hız sınırına (429/1015) ulaşıldı, kalan istekler durduruluyor.")
                break
            if r_resp.status_code == 403:
                complete = False
                print(f"  [UYARI] Round {rid} için 403 döndü, ana sayfadaki maçlar kullanılıyor.")
                break
            r_resp.raise_for_status()
            r_soup = BeautifulSoup(r_resp.text, "html.parser")
            boxes = r_soup.find_all("div", class_=lambda c: c and "match_box" in str(c))
            all_match_boxes.extend(boxes)
        except Exception as ex:
            complete = False
            print(f"  [UYARI] Round {rid} maçları çekilemedi ({round_url}): {ex}")

    client.close()

    # Eğer round'lardan hiç maç gelmediyse ana sayfadaki match_box'ları al
    if not all_match_boxes:
        complete = False
        all_match_boxes = soup.find_all("div", class_=lambda c: c and "match_box" in str(c))

    parsed_matches = []
    seen_ids = set()

    for b in all_match_boxes:
        m_id = b.get("data-hid_match_id") or b.get("data-id")
        if not m_id or m_id in seen_ids:
            continue
        seen_ids.add(m_id)

        host = b.get("data-hid_host_name", "")
        guest = b.get("data-hid_guest_name", "")
        host_sets = b.get("data-hid_host_sets")
        guest_sets = b.get("data-hid_guest_sets")
        round_name = b.get("data-hid_round_name", "")
        arena_name = b.get("data-hid_arena_name") or ""
        hour_time = b.get("data-hid_hour_time")
        date_val = b.get("data-hid_date")

        # Tarih ve Saat (Türkiye saati UTC+3)
        tr_tz = timezone(timedelta(hours=3))
        match_date = ""
        match_time = None

        if hour_time and hour_time.isdigit():
            try:
                dt = datetime.fromtimestamp(int(hour_time), tz=tr_tz)
                match_date = dt.strftime("%Y-%m-%d")
                match_time = dt.strftime("%H:%M")
            except Exception:
                pass
        elif date_val and date_val.isdigit():
            try:
                dt = datetime.fromtimestamp(int(date_val), tz=tr_tz)
                match_date = dt.strftime("%Y-%m-%d")
                match_time = dt.strftime("%H:%M")
            except Exception:
                pass

        if not match_date:
            time_tag = b.find("time", class_="date")
            dt_iso = time_tag.get("datetime", "") if time_tag else ""
            match_date = dt_iso.split("T")[0] if "T" in dt_iso else ""

        # Volleybox Maç Bağlantısı
        m_link = None
        for a in b.find_all("a"):
            href = a.get("href", "")
            if f"-c{m_id}" in href:
                m_link = href if href.startswith("http") else f"https://women.volleybox.net{href}"
                break
        if not m_link:
            m_link = f"https://women.volleybox.net/m{m_id}"

        has_score = False
        score_str = None
        if host_sets is not None and guest_sets is not None:
            try:
                h_sets = int(host_sets)
                g_sets = int(guest_sets)
                # Voleybolda maç skoru 0-0 olamaz; bir takım en az 1 set almışsa skor girilmiştir
                if h_sets > 0 or g_sets > 0:
                    has_score = True
                    score_str = f"{h_sets} - {g_sets}"
            except (ValueError, TypeError):
                pass

        parsed_matches.append({
            "match_id": m_id,
            "host_name": host,
            "guest_name": guest,
            "date": match_date,
            "time": match_time,
            "arena": arena_name.strip() if arena_name else "",
            "score": score_str,
            "has_score": has_score,
            "url": m_link,
            "round": round_name
        })

    if parsed_matches and not _VOLLEYBOX_RATE_LIMITED:
        _save_cached_tournament_matches(tournament_id, parsed_matches)

    return VolleyboxMatchFeed(parsed_matches) if complete and not _VOLLEYBOX_RATE_LIMITED else parsed_matches


GENERIC_HALL_WORDS = {
    "spor", "salonu", "salon", "kompleksi", "merkezi", "sahasi",
    "tesisleri", "kucuk", "buyuk", "kapali", "ibb", "gsb", "tvf",
    "meb", "bld", "belediye", "belediyesi", "ss"
}


def normalize_hall_name(hall: str) -> str:
    if not hall:
        return ""
    s = tr_lower(hall.strip())
    s = (
        s.replace("ı", "i")
        .replace("ğ", "g")
        .replace("ü", "u")
        .replace("ş", "s")
        .replace("ö", "o")
        .replace("ç", "c")
    )
    pattern = r"\b(" + "|".join(GENERIC_HALL_WORDS) + r")\b"
    s = re.sub(pattern, " ", s)
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return " ".join(s.split())


HALL_ALIASES = {
    "soa": "sehit osman altinkuyu",
    "s o a": "sehit osman altinkuyu",
    "sehit osman altinkuyu": "sehit osman altinkuyu",
    "sh t solak": "sehit turgut solak",
    "sht solak": "sehit turgut solak",
    "sehit turgut solak": "sehit turgut solak",
    "h gemici": "hasan gemici",
    "hasan gemici": "hasan gemici",
    "sehit polis halit gursel": "sehit polis halit gursel",
}


def halls_match(tvf_hall: str, vb_hall: str) -> bool:
    if not tvf_hall or not vb_hall:
        return True
    
    t_clean = normalize_hall_name(tvf_hall)
    v_clean = normalize_hall_name(vb_hall)
    if not t_clean or not v_clean:
        return True

    # 0. Bilinen salon takma adları / kısaltmaları
    t_comp = t_clean.replace(" ", "")
    v_comp = v_clean.replace(" ", "")
    t_alias = HALL_ALIASES.get(t_comp) or HALL_ALIASES.get(t_clean) or t_clean
    v_alias = HALL_ALIASES.get(v_comp) or HALL_ALIASES.get(v_clean) or v_clean
    if t_alias == v_alias:
        return True

    # 1. Tam veya kompakt (boşluksuz) eşitlik (örn: "hasandogan" == "hasan dogan")
    if t_comp == v_comp:
        return True

    # 2. Akronim / Baş harf eşleşmesi (örn: "soa" -> "sehit osman altinkuyu")
    t_words = [w for w in t_clean.split() if w]
    v_words = [w for w in v_clean.split() if w]
    t_initials = "".join(w[0] for w in t_words)
    v_initials = "".join(w[0] for w in v_words)
    if len(t_comp) >= 2 and (t_comp == v_initials or t_initials == v_comp):
        return True
    if len(v_comp) >= 2 and (v_comp == t_initials or v_initials == t_comp):
        return True

    # 3. Kompakt alt dize kontrolü (en az 5 karakter)
    if len(t_comp) >= 5 and len(v_comp) >= 5:
        if t_comp in v_comp or v_comp in t_comp:
            return True

    # 4. Kelime bazlı çift yönlü kontrol
    t_w = [w for w in t_words if len(w) >= 4] or [w for w in t_words if len(w) >= 3]
    v_w = [w for w in v_words if len(w) >= 4] or [w for w in v_words if len(w) >= 3]

    if any(w in v_clean for w in t_w):
        return True
    if any(w in t_clean for w in v_w):
        return True

    # 5. Parçalı kelimelerin birleşik kontrolü (örn. 'hasan' ve 'dogan' -> 'hasandogan')
    v_key_words = [w for w in v_words if len(w) >= 4]
    if v_key_words and all(w in t_comp for w in v_key_words):
        return True

    t_key_words = [w for w in t_words if len(w) >= 4]
    if t_key_words and all(w in v_comp for w in t_key_words):
        return True

    return False


def check_discrepancy(tvf_match: Dict[str, Any], vb_match: Dict[str, Any]) -> Dict[str, Any]:
    tvf_date = tvf_match.get("date", "")
    tvf_time = tvf_match.get("time", "")
    tvf_hall = tvf_match.get("hall", "")

    vb_date = vb_match.get("date", "")
    vb_time = vb_match.get("time")
    vb_hall = vb_match.get("arena", "")

    # 0. Eğer maçın skoru varsa veya oynanıp bittiyse (finished), bültendeki eski saat/tarih/salon farkı
    # kullanıcı için düzeltilmesi gereken aktif bir çelişki ("değişen maç") değildir.
    is_finished = (
        tvf_match.get("status") in ("finished", "BİTTİ", "bitti")
        or (tvf_match.get("home_score") is not None and tvf_match.get("away_score") is not None)
        or (tvf_match.get("score") and str(tvf_match.get("score")).strip() not in ("- : -", "-:-", "", "vs", "TBD"))
        or vb_match.get("has_score", False)
        or (vb_match.get("score") and str(vb_match.get("score")).strip() not in ("- : -", "-:-", "", "vs"))
    )
    if is_finished:
        return {
            "has_diff": False,
            "date_diff": False,
            "time_diff": False,
            "hall_diff": False,
            "vb_date": vb_date or None,
            "vb_time": vb_time if vb_time != "00:00" else None,
            "vb_hall": vb_hall or None,
            "details": None
        }

    date_diff = False
    time_diff = False
    hall_diff = False
    details_list = []

    # 1. Tarih farkı
    if tvf_date and tvf_date != "TBD" and vb_date and tvf_date != vb_date:
        date_diff = True
        details_list.append(f"Tarih Değişti (TVF: {tvf_date} / VB: {vb_date})")

    # 2. Saat farkı (vb_time "00:00" veya None ise saat henüz girilmemiş demektir, fark sayılmaz)
    if tvf_time and tvf_time != "--:--" and vb_time and vb_time != "00:00" and tvf_time != vb_time:
        time_diff = True
        details_list.append(f"Saat Değişti (TVF: {tvf_time} / VB: {vb_time})")

    # 3. Salon / Yer farkı
    placeholder_halls = {
        "tbd", "belirtilmedi", "-", "", "açıklanacak", "aciklanacak",
        "daha sonra açıklanacak", "daha sonra aciklanacak", "belli değil", "belli degil"
    }
    tvf_hall_clean = (tvf_hall or "").lower().strip()
    vb_hall_clean = (vb_hall or "").lower().strip()
    if tvf_hall and tvf_hall_clean not in placeholder_halls and vb_hall and vb_hall_clean not in placeholder_halls:
        if not halls_match(tvf_hall, vb_hall):
            hall_diff = True
            details_list.append(f"Salon Değişti (TVF: {tvf_hall} / VB: {vb_hall})")

    has_diff = date_diff or time_diff or hall_diff
    return {
        "has_diff": has_diff,
        "date_diff": date_diff,
        "time_diff": time_diff,
        "hall_diff": hall_diff,
        "vb_date": vb_date or None,
        "vb_time": vb_time if vb_time != "00:00" else None,
        "vb_hall": vb_hall or None,
        "details": " | ".join(details_list) if details_list else None
    }


def vb_round_to_tr_group_aliases(r_name: str) -> List[str]:
    if not r_name:
        return []
    res = [r_name.lower().strip()]
    # CEV turlarını yerel ligler için alias üretmeye dahil etme
    if re.search(r"\bcev\b", r_name, re.I):
        return res
    # '1st round' -> 'tek grup', '1. etap', 'normal sezon', 'gruplar' (A/B grubu yazmayan durumlar)
    if "1st round" in r_name.lower() or "first round" in r_name.lower() or r_name.strip() == "139":
        res.extend(["tek grup", "1. etap", "1. tur", "normal sezon", "regular season", "gruplar", "grup", "genç kadın", "gelişim süper ligi", "yıldız kız süper lig"])
    # 'Semi Final - Group A' -> 'Yarı Final - A Grubu', 'Yarı Final A Grubu'
    m_semi = re.search(r"semi\s*final\s*-\s*group\s*([a-z0-9]+)", r_name, re.I)
    if m_semi:
        grp_letter = m_semi.group(1).upper()
        res.append(f"yarı final - {grp_letter} grubu".lower())
        res.append(f"yari final - {grp_letter} grubu".lower())
        res.append(f"yarı final {grp_letter} grubu".lower())
        res.append(f"yari final {grp_letter} grubu".lower())
        res.append(f"yarı final {grp_letter}".lower())
        res.append(f"yari final {grp_letter}".lower())
    # Tek maçlık 'Semi Final' / 'Semi-Final' -> 'Yarı Final Grubu', 'Yarı Final'
    if re.search(r"^semi[\s\-]finals?$", r_name.strip(), re.I):
        res.extend(["yarı final grubu", "yari final grubu", "yarı final", "yari final", "yarı final etabı", "yari final etabi"])
    # 3rd place match -> 'Final Grubu', 'Final', '3.lük maçı', '3-4 maçı', 'üçüncülük maçı'
    if any(k in r_name.lower() for k in ("3rd", "third", "3-4", "3.-4.", "3/4")):
        res.extend(["final grubu", "final etabı", "final etabi", "final", "3.lük maçı", "3-4 maçı", "üçüncülük maçı", "3rd place", "3rd place match"])
    # 'Final Round' -> 'Final Grubu', 'Final Etabı'
    if "final round" in r_name.lower() or "finals round" in r_name.lower():
        res.extend(["final grubu", "final etabı", "final etabi", "final"])
    # Tek maçlık 'Final' -> 'Final Grubu', 'Final'
    if re.search(r"^finals?$", r_name.strip(), re.I):
        res.extend(["final grubu", "final etabı", "final etabi", "final"])
    m_grp = re.search(r"group\s*([a-z0-9]+)", r_name, re.I)
    if m_grp and not m_semi:
        grp_letter = m_grp.group(1).upper()
        res.append(f"{grp_letter} grubu".lower())
        if grp_letter.isdigit():
            res.append(f"{grp_letter}. grup".lower())
    return res

# Known source-entry mistakes explicitly reconciled by the operator.
FORCED_CITY_MATCH_IDS = {
    "yalova-20270105-024": "399651",
    "kutahya-20261018-002": "408160",
}


def match_tvf_with_vb(
    tvf_match: Dict[str, Any], 
    vb_matches: List[Dict[str, Any]], 
    team_alias_map: Dict[str, set],
    used_vb_ids: Optional[set] = None
) -> Optional[Dict[str, Any]]:
    tvf_home = tvf_match.get("home_team", "")
    tvf_away = tvf_match.get("away_team", "")
    tvf_date = tvf_match.get("date", "")

    home_synonyms = team_alias_map.get(tvf_home.lower().strip(), set())
    away_synonyms = team_alias_map.get(tvf_away.lower().strip(), set())

    best_vb = None
    best_score = -1

    for vb in vb_matches:
        if used_vb_ids and vb["match_id"] in used_vb_ids:
            continue

        vb_host = vb["host_name"]
        vb_guest = vb["guest_name"]
        vb_date = vb.get("date", "")

        s_dir_h = team_match_score(tvf_home, vb_host, home_synonyms)
        s_dir_a = team_match_score(tvf_away, vb_guest, away_synonyms)
        direct_compatible = (s_dir_h >= 70 and s_dir_a >= 70)

        s_rev_h = team_match_score(tvf_home, vb_guest, home_synonyms)
        s_rev_a = team_match_score(tvf_away, vb_host, away_synonyms)
        rev_compatible = (s_rev_h >= 70 and s_rev_a >= 70)

        if not (direct_compatible or rev_compatible):
            continue

        # Sezon yılı ve tarih uyumluluğu kontrolü:
        # TVF fikstürleri 2026/27 sezonuna aittir (Ağustos 2026 - Temmuz 2027).
        # Volleybox'taki 2025 veya daha eski tarihli maçlar ASLA 2026/27 maçlarıyla eşleşemez!
        if vb_date:
            try:
                d_vb = datetime.strptime(vb_date, "%Y-%m-%d")
                if d_vb.year < 2026 or (d_vb.year == 2026 and d_vb.month < 8):
                    continue
            except Exception:
                if str(vb_date).startswith("2025") or str(vb_date).startswith("2024") or str(vb_date).startswith("2023"):
                    continue

        if tvf_date and vb_date and tvf_date != "TBD":
            try:
                d1 = datetime.strptime(tvf_date, "%Y-%m-%d")
                d2 = datetime.strptime(vb_date, "%Y-%m-%d")
                diff = abs((d1 - d2).days)
                if diff > 30:
                    continue
                if d1.year >= 2026 and d2.year < 2026:
                    continue
            except Exception:
                pass

        if direct_compatible:
            base_team_score = s_dir_h + s_dir_a + 5
        else:
            base_team_score = s_rev_h + s_rev_a

        date_score = 0
        if tvf_date and vb_date and tvf_date != "TBD":
            if tvf_date == vb_date:
                date_score = 100
            else:
                try:
                    d1 = datetime.strptime(tvf_date, "%Y-%m-%d")
                    d2 = datetime.strptime(vb_date, "%Y-%m-%d")
                    diff = abs((d1 - d2).days)
                    if diff == 1:
                        date_score = 50
                    elif diff <= 7:
                        date_score = 25
                    elif diff <= 14:
                        date_score = 10
                    elif diff <= 30:
                        date_score = 2
                    else:
                        continue
                except Exception:
                    pass
        else:
            date_score = 20

        total_score = base_team_score + date_score
        if total_score > best_score:
            best_score = total_score
            best_vb = vb

    # Preserve reconciled Yalova and Kütahya overrides even when team names differ.
    forced_id = FORCED_CITY_MATCH_IDS.get(tvf_match.get("id"))
    if forced_id:
        for vb in vb_matches:
            if vb.get("match_id") == forced_id and (not used_vb_ids or forced_id not in used_vb_ids):
                best_vb = vb
                break

    if best_vb and used_vb_ids is not None:
        used_vb_ids.add(best_vb["match_id"])

    return best_vb


def normalize_tourn_key(cat: str, city: str) -> str:
    c = (city or "").replace("İ", "i").replace("I", "i").lower().replace("\u0307", "").strip()
    k = (cat or "").replace("İ", "i").replace("I", "i").lower().replace("\u0307", "").strip()
    return f"{k}::{c}"


def is_synced_vb_valid(tvf_match: Dict[str, Any], vb: Dict[str, Any], team_alias_map: Dict[str, set]) -> bool:
    """Senkronize edilmiş bir Volleybox maçının TVF maçının takımlarıyla uyumlu olup olmadığını doğrular."""
    if not vb or not vb.get("synced"):
        return False
    tvf_h = str(tvf_match.get("home_team") or "").strip()
    tvf_a = str(tvf_match.get("away_team") or "").strip()
    vb_h = str(vb.get("host_name") or "").strip()
    vb_a = str(vb.get("guest_name") or "").strip()
    if not tvf_h or not tvf_a or not vb_h or not vb_a:
        return False
    syn_h = team_alias_map.get(tvf_h.lower(), set())
    syn_a = team_alias_map.get(tvf_a.lower(), set())
    s_dir = (team_match_score(tvf_h, vb_h, syn_h) >= 50 and team_match_score(tvf_a, vb_a, syn_a) >= 50)
    s_rev = (team_match_score(tvf_h, vb_a, syn_h) >= 50 and team_match_score(tvf_a, vb_h, syn_a) >= 50)
    return s_dir or s_rev


def _empty_vb() -> Dict[str, Any]:
    return {
        "synced": False,
        "match_id": None,
        "url": None,
        "host_name": None,
        "guest_name": None,
        "score": None,
        "has_score": False,
        "vb_date": None,
        "vb_time": None,
        "vb_hall": None,
        "discrepancy": {
            "has_diff": False
        }
    }


def sync_fixtures_file(fixtures_path: Path, vb_tournaments: Dict[str, List[Dict[str, Any]]], team_alias_map: Dict[str, set]) -> Tuple[int, int]:
    if not fixtures_path.exists():
        return 0, 0

    with open(fixtures_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    matches = data.get("matches", [])
    synced_count = 0
    total_count = len(matches)
    used_vb_ids = set()
    candidate_pools = []

    for m in matches:
        cat = m.get("category", "")
        city = m.get("city") or ("İstanbul" if fixtures_path.name == "fixtures.json" else fixtures_path.stem)
        
        # Uygun Volleybox turnuvasını bul (Kategori, İl ve Yaş Grubu esnekliğiyle)
        age_group = m.get("age_group", "")
        age_code = (
            "u18" if "genç" in age_group.lower() or "genc" in age_group.lower() or "u18" in cat.lower() or "genç" in cat.lower()
            else ("u16" if "yıldız" in age_group.lower() or "yildiz" in age_group.lower() or "u16" in cat.lower() or "yıldız" in cat.lower() else "")
        )

        grp = m.get("group", "")
        if (city or "").lower() in ("kırklareli", "kirklareli") and (grp or "").lower() in ("1. grup", "1.grup"):
            grp = "Tek Grup"

        vb_m_list = None
        # 1. Öncelik: Belirli turnuva kategorisi (örn: "Genç Kızlar 1. Lig 4. Bölge", "Genç Kızlar Süper Lig")
        if cat:
            tourn_key = normalize_tourn_key(cat, city)
            vb_m_list = vb_tournaments.get(tourn_key) or vb_tournaments.get(f"{cat}::{city}".lower())

        # 2. Öncelik: Kategori + Grup birleşimi (örn: "Genç Kızlar 1. Lig - A Grubu")
        if not vb_m_list and cat and grp:
            combined_key = normalize_tourn_key(f"{cat} - {grp}", city)
            vb_m_list = vb_tournaments.get(combined_key) or vb_tournaments.get(f"{cat} - {grp}::{city}".lower())

        # 3. Öncelik: Jenerik olmayan özel grup ismi (örn: "Final Grubu", "Tek Grup")
        GENERIC_GROUPS = {"a grubu", "b grubu", "c grubu", "d grubu", "e grubu", "f grubu", "1. grup", "2. grup", "grup a", "grup b"}
        if not vb_m_list and grp and grp.lower().strip() not in GENERIC_GROUPS:
            vb_m_list = vb_tournaments.get(normalize_tourn_key(grp, city)) or vb_tournaments.get(f"{grp}::{city}".lower())

        # 4. Öncelik: İl ve yaş grubu havuzu
        if not vb_m_list and age_code:
            vb_m_list = (
                vb_tournaments.get(f"{normalize_name(city)}::{age_code}".lower())
                or vb_tournaments.get(f"{city}::{age_code}".lower()) 
            )

        # 5. Son çare: Jenerik grup adı (sadece başka hiçbir turnuva bulunamadıysa)
        if not vb_m_list and grp:
            vb_m_list = vb_tournaments.get(normalize_tourn_key(grp, city)) or vb_tournaments.get(f"{grp}::{city}".lower())

        candidate_pools.append(vb_m_list or [])

    # Reserve exact-date matches across the whole file before considering reschedules.
    # Otherwise an older reversed fixture can consume the ID of a later exact match.
    assigned = {}
    # Explicit operator reconciliations take precedence over the normal date pass.
    for i, (m, pool) in enumerate(zip(matches, candidate_pools)):
        forced_id = FORCED_CITY_MATCH_IDS.get(m.get("id"))
        if forced_id and forced_id not in used_vb_ids:
            forced = next((vb for vb in pool if vb.get("match_id") == forced_id), None)
            if forced:
                assigned[i] = forced
                used_vb_ids.add(forced_id)
    for i, (m, pool) in enumerate(zip(matches, candidate_pools)):
        if i in assigned:
            continue
        date = m.get("date")
        if date and date != "TBD":
            exact = [vb for vb in pool if vb.get("date") == date]
            matched = match_tvf_with_vb(m, exact, team_alias_map, used_vb_ids)
            if matched:
                assigned[i] = matched

    # A partial feed must not steal a valid existing ID outside the returned data.
    # Reserve retained IDs too, so each ID can belong to only one fixture.
    feed_ids = {vb["match_id"] for pool in candidate_pools for vb in pool}
    retained = set()
    # If duplicate cached IDs already exist, favor the matching original date.
    retention_order = sorted(range(len(matches)), key=lambda i: not (
        matches[i].get("date") and
        matches[i].get("date") == (matches[i].get("volleybox") or {}).get("vb_date")
    ))
    for i in retention_order:
        m = matches[i]
        if i in assigned:
            continue
        old_vb = m.get("volleybox") or {}
        old_id = old_vb.get("match_id")
        old_date = str(old_vb.get("vb_date") or "")
        old_url = str(old_vb.get("url") or "")
        if (old_id and old_id not in feed_ids and old_id not in used_vb_ids
                and is_synced_vb_valid(m, old_vb, team_alias_map)
                and not old_date.startswith(("2025", "2024"))
                and "-2025-26-" not in old_url):
            retained.add(i)
            used_vb_ids.add(old_id)

    for i, (m, pool) in enumerate(zip(matches, candidate_pools)):
        if i in retained:
            synced_count += 1
            continue
        matched_vb = assigned.get(i)
        if not matched_vb:
            matched_vb = match_tvf_with_vb(m, pool, team_alias_map, used_vb_ids)
        if matched_vb:
            discrepancy = check_discrepancy(m, matched_vb)
            m["volleybox"] = {
                "synced": True,
                "match_id": matched_vb["match_id"],
                "url": matched_vb["url"],
                "host_name": matched_vb["host_name"],
                "guest_name": matched_vb["guest_name"],
                "score": matched_vb.get("score"),
                "has_score": matched_vb.get("has_score", False),
                "vb_date": matched_vb.get("date"),
                "vb_time": matched_vb.get("time") if matched_vb.get("time") != "00:00" else None,
                "vb_hall": matched_vb.get("arena") or None,
                "discrepancy": discrepancy
            }
            synced_count += 1
        else:
            m["volleybox"] = _empty_vb()

    # Manuel düzeltmeleri (manual overrides) koru - scrape işlemi elle girilen skorları ezemez
    overrides_file = DATA_DIR / "manual-overrides.json"
    if overrides_file.exists():
        try:
            with open(overrides_file, "r", encoding="utf-8") as f:
                ov_data = json.load(f)
                manual_overrides = ov_data.get("overrides", {})
                for m in matches:
                    m_id = m.get("id")
                    if m_id in manual_overrides:
                        ov = manual_overrides[m_id]
                        if ov.get("home_score") is not None:
                            m["home_score"] = ov["home_score"]
                        if ov.get("away_score") is not None:
                            m["away_score"] = ov["away_score"]
                        if ov.get("set_scores"):
                            m["set_scores"] = ov["set_scores"]
                        if ov.get("status"):
                            m["status"] = ov["status"]
                        m["manual_override"] = True
        except Exception as e:
            print(f"⚠️ Manuel overrides yüklenirken hata: {e}")

    data["matches"] = matches
    data["volleybox_synced_matches"] = synced_count
    data["volleybox_sync_updated_at"] = datetime.now().isoformat()

    with open(fixtures_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    return synced_count, total_count


def load_volleybox_ignored() -> Dict[str, set]:
    ignored_file = DATA_DIR / "volleybox-ignored.json"
    if not ignored_file.exists():
        return {"ignore_discrepancy": set(), "ignore_unsynced": set()}
    try:
        with open(ignored_file, "r", encoding="utf-8") as f:
            raw = json.load(f)
        return {
            "ignore_discrepancy": set(raw.get("ignore_discrepancy") or []),
            "ignore_unsynced": set(raw.get("ignore_unsynced") or []),
        }
    except Exception:
        return {"ignore_discrepancy": set(), "ignore_unsynced": set()}


def sync_league_json_matches(
    json_path: Path,
    league_name: str,
    default_league_url: str,
    vb_tournaments: Dict[str, List[Dict[str, Any]]] = None,
    team_alias_map: Dict[str, set] = None
) -> Tuple[int, int]:
    """
    Lig JSON dosyasındaki maçları Volleybox turnuva maçlarıyla eşleştirir ve doğrular.
    (Sultanlar Ligi, Arabica Coffee House Kadınlar Voleybol 1. Ligi, Uzman Posta Kadınlar 2. Ligi)
    """
    if not json_path.exists():
        return 0, 0

    if vb_tournaments is None:
        vb_tournaments = {}
    if team_alias_map is None:
        team_alias_map = {}

    if not team_alias_map and MAPPINGS_FILE.exists():
        try:
            with open(MAPPINGS_FILE, "r", encoding="utf-8") as f:
                mappings_data = json.load(f)
            for item in mappings_data.get("mappings", []):
                in_name = item.get("internal_name", "").strip()
                matched = item.get("matched_as", "").strip()
                aliases = item.get("aliases", []) or []
                synonyms = item.get("synonyms", []) or []
                all_names = [in_name, matched] + aliases + synonyms
                for n in all_names:
                    if n:
                        k = n.strip().lower()
                        for target in all_names:
                            if target:
                                team_alias_map.setdefault(k, set()).add(target.strip())
        except Exception:
            pass

    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    # Turnuva maçlarını al
    search_key = league_name.lower()
    vb_matches = (
        vb_tournaments.get(normalize_tourn_key(league_name, "Türkiye"))
        or vb_tournaments.get(search_key)
        or []
    )
    if not vb_matches:
        for k, v in vb_tournaments.items():
            if search_key in k or (("sultanlar" in search_key) and "sultanlar" in k) or (("1. lig" in search_key) and "1. lig" in k) or (("2. lig" in search_key) and "2. lig" in k):
                vb_matches = v
                break

    if not vb_matches and default_league_url:
        vb_matches = fetch_volleybox_tournament_matches(default_league_url)

    if not vb_matches:
        print(f"  ⚠️ {league_name} Volleybox maçları temin edilemedi.")
        if "metadata" in data:
            data["metadata"]["volleybox_sync_status"] = "cached"
            from scripts.atomic_write import atomic_write_json
            atomic_write_json(json_path, data)
        return 0, len(data.get("tum_maclar", []))

    matches = data.get("tum_maclar", [])
    synced_count = 0
    retained_count = 0
    total_count = len(matches)
    reserved_ids = {
        str(m["volleybox"]["match_id"]) for m in matches
        if (m.get("volleybox") or {}).get("synced") and (m.get("volleybox") or {}).get("match_id")
    }
    # IDs from TVF-missing fixtures remain reserved until that exact TVF fixture reappears.
    quarantine_ids = {
        str(m["volleybox"]["match_id"])
        for m in data.get("metadata", {}).get("tvf_missing_fixtures", [])
        if (m.get("volleybox") or {}).get("synced") and (m.get("volleybox") or {}).get("match_id")
    }
    if reserved_ids & quarantine_ids:
        raise ValueError("Volleybox match ID appears in both active fixtures and quarantine")
    reserved_ids.update(quarantine_ids)
    used_vb_ids = set()

    # Takım isimlerine göre hızlı erişim için teams_map
    teams_map = {t.get("takim_adi"): t for t in data.get("tum_takimlar", []) if t.get("takim_adi")}

    updated_matches_by_id = {}

    for m in matches:
        t_a = m.get("takim_a", "")
        t_b = m.get("takim_b", "")
        tarih = m.get("tarih", "")

        # DD.MM.YYYY -> YYYY-MM-DD
        d_str = ""
        if "." in tarih:
            parts = tarih.split(".")
            if len(parts) == 3:
                d_str = f"{parts[2]}-{parts[1]}-{parts[0]}"
        elif "-" in tarih:
            d_str = tarih

        tvf_m = {
            "id": m.get("id"),
            "home_team": t_a,
            "away_team": t_b,
            "date": d_str,
            "time": m.get("saat", ""),
            "hall": m.get("salon", ""),
            "status": m.get("durum", ""),
            "score": m.get("skor", ""),
            "home_score": m.get("ev_skor"),
            "away_score": m.get("dep_skor")
        }

        # Takımın bilinen volleybox_name'i varsa alias setine ekle
        t_a_obj = teams_map.get(t_a)
        if t_a_obj and t_a_obj.get("volleybox_name"):
            team_alias_map.setdefault(normalize_name(t_a), set()).add(t_a_obj["volleybox_name"])
            team_alias_map.setdefault(t_a.lower(), set()).add(t_a_obj["volleybox_name"])
        t_b_obj = teams_map.get(t_b)
        if t_b_obj and t_b_obj.get("volleybox_name"):
            team_alias_map.setdefault(normalize_name(t_b), set()).add(t_b_obj["volleybox_name"])
            team_alias_map.setdefault(t_b.lower(), set()).add(t_b_obj["volleybox_name"])

        previous = m.get("volleybox") or {}
        previous_id = str(previous.get("match_id") or "")
        candidates = [vb for vb in vb_matches if
                      (str(vb["match_id"]) == previous_id if previous.get("synced") and previous_id
                       else str(vb["match_id"]) not in reserved_ids)]
        matched_vb = match_tvf_with_vb(tvf_m, candidates, team_alias_map, used_vb_ids)
        if matched_vb:
            ignored_cfg = load_volleybox_ignored()
            if str(m.get("id") or "") in ignored_cfg["ignore_discrepancy"]:
                discrepancy = {"has_diff": False}
            else:
                discrepancy = check_discrepancy(tvf_m, matched_vb)
            m["volleybox"] = {
                "synced": True,
                "match_id": matched_vb["match_id"],
                "url": matched_vb["url"],
                "host_name": matched_vb["host_name"],
                "guest_name": matched_vb["guest_name"],
                "score": matched_vb.get("score"),
                "has_score": matched_vb.get("has_score", False),
                "vb_date": matched_vb.get("date"),
                "vb_time": matched_vb.get("time") if matched_vb.get("time") != "00:00" else None,
                "vb_hall": matched_vb.get("arena") or None,
                "discrepancy": discrepancy
            }
            if matched_vb.get("has_score") and matched_vb.get("score"):
                if not m.get("skor") or m.get("skor") == "- : -":
                    m["skor"] = matched_vb.get("score")
                    m["durum"] = "BİTTİ"
            synced_count += 1
        elif previous.get("synced") and previous_id:
            synced_count += 1
            retained_count += 1
        else:
            m["volleybox"] = {
                "synced": False,
                "match_id": None,
                "url": None,
                "host_name": None,
                "guest_name": None,
                "score": None,
                "has_score": False,
                "vb_date": None,
                "vb_time": None,
                "vb_hall": None,
                "discrepancy": {"has_diff": False}
            }
        updated_matches_by_id[m.get("id")] = m

    # gruplar altındaki fikstur listelerini de senkronize et
    for grp in data.get("gruplar", []):
        new_fikstur = []
        for gm in grp.get("fikstur", []):
            g_id = gm.get("id")
            if g_id in updated_matches_by_id:
                new_fikstur.append(updated_matches_by_id[g_id])
            else:
                new_fikstur.append(gm)
        grp["fikstur"] = new_fikstur

    if "metadata" in data:
        data["metadata"]["volleybox_synced_matches"] = synced_count
        fresh = isinstance(vb_matches, VolleyboxMatchFeed) and retained_count == 0
        data["metadata"]["volleybox_sync_status"] = "checked" if fresh else "cached"
        if fresh:
            data["metadata"]["volleybox_sync_updated_at"] = datetime.now().isoformat()

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    return synced_count, total_count

def sync_kadinlar_2_lig_matches(
    k2_path: Path,
    vb_tournaments: Dict[str, List[Dict[str, Any]]] = None,
    team_alias_map: Dict[str, set] = None
) -> Tuple[int, int]:
    return sync_league_json_matches(
        k2_path,
        "Kadınlar 2. Ligi",
        "https://women.volleybox.net/tr/women-turkiye-kadnlar-voleybol-2-ligi-2026-27-o45047",
        vb_tournaments,
        team_alias_map
    )


def sync_kadinlar_1_lig_matches(
    k1_path: Path,
    vb_tournaments: Dict[str, List[Dict[str, Any]]] = None,
    team_alias_map: Dict[str, set] = None
) -> Tuple[int, int]:
    return sync_league_json_matches(
        k1_path,
        "Arabica Coffee House Kadınlar Voleybol 1. Ligi",
        "https://women.volleybox.net/tr/women-turkiye-kadnlar-voleybol-1-ligi-2026-27-o45210",
        vb_tournaments,
        team_alias_map
    )


def sync_sultanlar_ligi_matches(
    sultanlar_path: Path,
    vb_tournaments: Dict[str, List[Dict[str, Any]]] = None,
    team_alias_map: Dict[str, set] = None
) -> Tuple[int, int]:
    return sync_league_json_matches(
        sultanlar_path,
        "Vodafone Sultanlar Ligi",
        "https://women.volleybox.net/tr/women-vodafone-sultanlar-ligi-2026-27-o45086",
        vb_tournaments,
        team_alias_map
    )


def sync_erkekler_1_lig_matches(
    e1_path: Path,
    vb_tournaments: Dict[str, List[Dict[str, Any]]] = None,
    team_alias_map: Dict[str, set] = None
) -> Tuple[int, int]:
    return sync_league_json_matches(
        e1_path,
        "Arabica Coffee House Erkekler Voleybol 1. Ligi",
        "https://volleybox.net/tr/men-turkiye-erkekler-voleybol-1-ligi-2026-27-o45045",
        vb_tournaments,
        team_alias_map
    )


def sync_erkekler_2_lig_matches(
    e2_path: Path,
    vb_tournaments: Dict[str, List[Dict[str, Any]]] = None,
    team_alias_map: Dict[str, set] = None
) -> Tuple[int, int]:
    return sync_league_json_matches(
        e2_path,
        "Erkekler 2. Ligi",
        "https://volleybox.net/tr/men-turkiye-erkekler-voleybol-2-ligi-2026-27-o45046",
        vb_tournaments,
        team_alias_map
    )


def sync_efeler_ligi_matches(
    efeler_path: Path,
    vb_tournaments: Dict[str, List[Dict[str, Any]]] = None,
    team_alias_map: Dict[str, set] = None
) -> Tuple[int, int]:
    return sync_league_json_matches(
        efeler_path,
        "SMS Grup Efeler Ligi",
        "https://volleybox.net/tr/men-turkiye-efeler-ligi-2026-27-o45044",
        vb_tournaments,
        team_alias_map
    )

def main():
    ensure_scraper_dependencies()
    import argparse
    parser = argparse.ArgumentParser(description="TVF - Volleybox Maç Senkronizasyonu")
    parser.add_argument("--pro", action="store_true", help="Sync only the six professional leagues (authorised access required)")
    parser.add_argument("--city", default=None, help="Belirli bir şehri senkronize et (örn: istanbul, izmir)")
    parser.add_argument("--all", action="store_true", help="Tüm turnuvaları tara (varsayılan: sadece aktif fikstürü olan iller)")
    parser.add_argument("--skip-kadinlar-2-lig", action="store_true", help="Kadınlar 2. Ligi verilerine dokunma")
    args, _ = parser.parse_known_args()
    if args.pro or (args.city or "").lower() in ("pro", "pro-leagues", "profesyonel"):
        if os.environ.get("VOLLEYBOX_SYNC_AUTHORIZED", "").lower() != "true":
            print("Authorised Volleybox access is required. Existing links were not changed.")
            return
        jobs = (
            (sync_sultanlar_ligi_matches, "sultanlar_ligi.json"),
            (sync_kadinlar_1_lig_matches, "kadinlar_1_lig.json"),
            (sync_kadinlar_2_lig_matches, "kadinlar_2_lig.json"),
            (sync_efeler_ligi_matches, "efeler_ligi.json"),
            (sync_erkekler_1_lig_matches, "erkekler_1_lig.json"),
            (sync_erkekler_2_lig_matches, "erkekler_2_lig.json"),
        )
        for sync, name in jobs:
            if args.skip_kadinlar_2_lig and name == "kadinlar_2_lig.json":
                continue
            synced, total = sync(DATA_DIR / name)
            print(f"{name}: {synced}/{total}")
        return

    print("\n" + "=" * 75)
    print("🏐 TVF - VOLLEYBOX MAÇ SENKRONİZASYON MOTORU")
    print("=" * 75)

    if not MAPPINGS_FILE.exists():
        print(f"❌ Hata: {MAPPINGS_FILE} bulunamadı!")
        sys.exit(1)

    with open(MAPPINGS_FILE, "r", encoding="utf-8") as f:
        mappings_data = json.load(f)

    # 1. Takım takma adları (aliases / synonyms) haritasını oluştur
    team_alias_map = {}
    for item in mappings_data.get("mappings", []):
        in_name = item.get("internal_name", "").strip()
        matched = item.get("matched_as", "").strip()
        aliases = item.get("aliases", []) or []
        synonyms = item.get("synonyms", []) or []
        all_names = [in_name, matched] + aliases + synonyms
        for n in all_names:
            if n:
                k = n.strip().lower()
                for target in all_names:
                    if target:
                        team_alias_map.setdefault(k, set()).add(target.strip())

    # Aktif şehirleri belirle
    active_city_names = {"istanbul", "izmir", "yalova", "nigde"}
    if FIXTURES_FILE.exists():
        active_city_names.add("istanbul")
    cities_index = DATA_DIR / "cities.json"
    if cities_index.exists():
        try:
            with open(cities_index, "r", encoding="utf-8") as f:
                c_data = json.load(f)
                for c in c_data.get("cities", []):
                    if c.get("matches_count", 0) > 0:
                        active_city_names.add(normalize_name(c.get("name", "")))
                        active_city_names.add(c.get("slug", "").lower())
        except Exception:
            pass
    if CITIES_DIR.exists():
        for cj in CITIES_DIR.glob("*.json"):
            try:
                with open(cj, "r", encoding="utf-8") as f:
                    cdata = json.load(f)
                    if len(cdata.get("matches", [])) > 0:
                        active_city_names.add(cj.stem.lower())
                        if "city" in cdata:
                            active_city_names.add(normalize_name(cdata["city"]))
                            active_city_names.add(cdata["city"].lower())
            except Exception:
                pass

    # 2. Kayıtlı lig turnuva sayfalarından maçları çek
    leagues = mappings_data.get("leagues", [])
    CURRENT_SEASON = "2026/27"
    
    # Filtrele: args.city veya aktif iller (SADECE 2026/27 sezonu!)
    target_leagues = []
    for l in leagues:
        # Sezon kontrolü: Eski sezonlara (örn. 2025/26) ait turnuvalar asla 2026/27 fikstürüne bağlanamaz
        season = (l.get("season") or "").strip()
        url = (l.get("volleybox_url") or "").strip()
        if season and season != CURRENT_SEASON:
            continue
        if "-2025-26-" in url or "-2024-25-" in url or "-2023-24-" in url:
            continue

        c_name = l.get("city", "")
        c_slug = l.get("city_slug", "")
        c_norm = normalize_name(c_name)
        internal_name = (l.get("internal_name") or "").lower()
        is_k2 = "2. lig" in internal_name
        is_national_tournament = c_slug.lower() == "turkiye" or c_norm == "turkiye"
        if args.skip_kadinlar_2_lig and is_k2:
            continue
        if args.city:
            cf = args.city.lower().strip()
            is_sultanlar = "sultanlar" in internal_name
            is_k1 = "arabica" in internal_name or "kfc" in internal_name or "kadınlar 1" in internal_name or "kadinlar 1" in internal_name
            is_k2 = "2. lig" in internal_name or "kadinlar 2" in internal_name

            c_aliases = [c_slug.lower(), c_norm, c_name.lower()]
            if is_sultanlar:
                c_aliases.extend(["sultanlar", "sultanlar-ligi", "sultanlar_ligi", "vodafone-sultanlar-ligi"])
            if is_k1:
                c_aliases.extend(["kadinlar-1", "kadinlar-1-lig", "kadinlar-1-ligi", "kadinlar_1_ligi", "1-lig", "1.lig", "1lig", "arabica-kadinlar-1-ligi", "arabica", "kfc-kadinlar-1-ligi"])
            if is_k2:
                c_aliases.extend(["kadinlar-2", "kadinlar-2-lig", "kadinlar-2-ligi", "kadinlar_2_ligi", "2-lig", "2.lig", "2lig"])

            if cf in c_aliases or (cf in ("pro", "pro-leagues", "profesyonel") and (is_sultanlar or is_k1 or is_k2)):
                target_leagues.append(l)
        elif args.all:
            target_leagues.append(l)
        else:
            if c_slug.lower() in active_city_names or c_norm in active_city_names or is_k2 or is_national_tournament:
                target_leagues.append(l)

    print(f"📋 Toplam {len(target_leagues)} aktif ({CURRENT_SEASON} sezonu) turnuva taranıyor...")

    vb_tournaments: Dict[str, List[Dict[str, Any]]] = {}

    def add_vb_matches(dict_obj: Dict[str, List[Dict[str, Any]]], key: str, matches: List[Dict[str, Any]]):
        if not key:
            return
        k = key.lower().strip()
        if k not in dict_obj:
            dict_obj[k] = []
        existing = {m["match_id"] for m in dict_obj[k]}
        for m in matches:
            if m["match_id"] not in existing:
                dict_obj[k].append(m)
                existing.add(m["match_id"])

    for l in target_leagues:
        url = l.get("volleybox_url")
        internal_name = l.get("internal_name", "")
        city = l.get("city", "")
        if not url:
            continue

        print(f"🔍 Volleybox turnuvası taranıyor: {internal_name} ({city}) -> {url.split('/')[-1]}")
        vb_matches = fetch_volleybox_tournament_matches(url)
        print(f"   -> {len(vb_matches)} maç tespit edildi.")

        age_cat = (l.get("age_category") or "").lower()
        if city:
            add_vb_matches(vb_tournaments, normalize_tourn_key(internal_name, city), vb_matches)
            add_vb_matches(vb_tournaments, f"{internal_name}::{city}", vb_matches)

            # İstanbul 1. Ligi bölgeleri (1-5. Bölge) ana 1. Lig havuzuna da dahil edilir
            if "1. lig" in internal_name.lower() and ("bölge" in internal_name.lower() or "bolge" in internal_name.lower()):
                add_vb_matches(vb_tournaments, normalize_tourn_key("Genç Kızlar 1. Ligi", city), vb_matches)
                add_vb_matches(vb_tournaments, f"genç kızlar 1. ligi::{city}", vb_matches)

            # Aydın için Süper Lig ve 1. Ligi eşleştirmesi
            if normalize_name(city) == "aydin" and age_cat == "u18":
                add_vb_matches(vb_tournaments, normalize_tourn_key("Genç Kızlar 1. Ligi", city), vb_matches)
                add_vb_matches(vb_tournaments, normalize_tourn_key("Genç Kızlar Süper Lig", city), vb_matches)

            # Kadınlar 2. Ligi için ek anahtarlar
            if "2. lig" in internal_name.lower():
                add_vb_matches(vb_tournaments, "kadinlar 2. ligi", vb_matches)
                add_vb_matches(vb_tournaments, "kadınlar 2. ligi", vb_matches)
                add_vb_matches(vb_tournaments, "kadinlar 2. ligi::turkiye", vb_matches)
                add_vb_matches(vb_tournaments, "kadınlar 2. ligi::türkiye", vb_matches)

            if age_cat:
                add_vb_matches(vb_tournaments, f"{city}::{age_cat}", vb_matches)
                add_vb_matches(vb_tournaments, f"{normalize_name(city)}::{age_cat}", vb_matches)
        # Round bazlı grupları da indeksle (örn: Semi Final - Group A -> Yarı Final - A Grubu)
        for m_item in vb_matches:
            r_name = m_item.get("round", "")
            for r_alias in vb_round_to_tr_group_aliases(r_name):
                # Turnuvaya özgü grup anahtarı
                add_vb_matches(vb_tournaments, f"{internal_name} - {r_alias}::{city}", [m_item])
                add_vb_matches(vb_tournaments, normalize_tourn_key(f"{internal_name} - {r_alias}", city), [m_item])
                # Yalnızca jenerik olmayan turlar (Final, Yarı Final) genel il havuzuna eklenir;
                # 'A Grubu', 'B Grubu' gibi jenerik harfler birden çok turnuvayı kirletmesin
                GENERIC_R_ALIASES = ("a grubu", "b grubu", "c grubu", "d grubu", "e grubu", "f grubu", "1. grup", "2. grup", "grup a", "grup b")
                if r_alias not in GENERIC_R_ALIASES:
                    add_vb_matches(vb_tournaments, f"{r_alias}::{city}", [m_item])
                    add_vb_matches(vb_tournaments, normalize_tourn_key(r_alias, city), [m_item])

        time.sleep(0.8)

    # 3. data/fixtures.json senkronizasyonu
    if not args.city or args.city.lower() == "istanbul":
        print("\n🔄 data/fixtures.json senkronize ediliyor...")
        ist_synced, ist_total = sync_fixtures_file(FIXTURES_FILE, vb_tournaments, team_alias_map)
        print(f"✅ İstanbul Bülteni: {ist_synced} / {ist_total} maç Volleybox ile eşleşti!")

    # 4. data/cities/*.json dosyalarının senkronizasyonu
    if CITIES_DIR.exists():
        for city_json in CITIES_DIR.glob("*.json"):
            if args.city:
                stem = city_json.stem.lower()
                c_norm = normalize_name(stem)
                arg_norm = normalize_name(args.city.lower())
                if stem != args.city.lower() and c_norm != arg_norm:
                    continue
            c_synced, c_total = sync_fixtures_file(city_json, vb_tournaments, team_alias_map)
            if c_total > 0:
                print(f"✅ {city_json.name:<18} : {c_synced} / {c_total} maç Volleybox ile eşleşti.")

    # 5. data/kadinlar_2_lig.json senkronizasyonu
    K2_ALIASES = ["kadinlar-2-ligi", "kadinlar-2", "kadinlar-2-lig", "kadinlar_2_ligi", "2-lig", "2.lig", "2lig", "turkiye", "pro", "profesyonel"]
    if not args.skip_kadinlar_2_lig and K2_FILE.exists() and (not args.city or args.city.lower() in K2_ALIASES):
        print("\n🔄 data/kadinlar_2_lig.json senkronize ediliyor...")
        k2_synced, k2_total = sync_league_json_matches(K2_FILE, "Kadınlar 2. Ligi", "https://women.volleybox.net/tr/women-turkiye-kadnlar-voleybol-2-ligi-2026-27-o45047", vb_tournaments, team_alias_map)
        print(f"✅ Kadınlar 2. Ligi: {k2_synced} / {k2_total} maç Volleybox ile eşleşti ve doğrulandı!")

    # 6. data/kadinlar_1_lig.json senkronizasyonu
    K1_FILE = DATA_DIR / "kadinlar_1_lig.json"
    K1_ALIASES = ["kadinlar-1-ligi", "kadinlar-1", "kadinlar-1-lig", "kadinlar_1_ligi", "1-lig", "1.lig", "1lig", "arabica-kadinlar-1-ligi", "arabica", "kfc-kadinlar-1-ligi", "turkiye", "pro", "profesyonel"]
    if K1_FILE.exists() and (not args.city or args.city.lower() in K1_ALIASES):
        print("\n🔄 data/kadinlar_1_lig.json senkronize ediliyor...")
        k1_synced, k1_total = sync_league_json_matches(
            K1_FILE,
            "Arabica Coffee House Kadınlar Voleybol 1. Ligi",
            "https://women.volleybox.net/tr/women-turkiye-kadnlar-voleybol-1-ligi-2026-27-o45210",
            vb_tournaments,
            team_alias_map
        )
        print(f"✅ Arabica Coffee House Kadınlar Voleybol 1. Ligi: {k1_synced} / {k1_total} maç Volleybox ile eşleşti ve doğrulandı!")

    # 7. data/sultanlar_ligi.json senkronizasyonu
    SULTANLAR_FILE = DATA_DIR / "sultanlar_ligi.json"
    SULTANLAR_ALIASES = ["sultanlar-ligi", "sultanlar", "sultanlar_ligi", "vodafone-sultanlar-ligi", "turkiye", "pro", "profesyonel"]
    if SULTANLAR_FILE.exists() and (not args.city or args.city.lower() in SULTANLAR_ALIASES):
        print("\n🔄 data/sultanlar_ligi.json senkronize ediliyor...")
        sult_synced, sult_total = sync_league_json_matches(SULTANLAR_FILE, "Vodafone Sultanlar Ligi", "https://women.volleybox.net/tr/women-vodafone-sultanlar-ligi-2026-27-o45086", vb_tournaments, team_alias_map)
        print(f"✅ Vodafone Sultanlar Ligi: {sult_synced} / {sult_total} maç Volleybox ile eşleşti ve doğrulandı!")

    print("\n" + "=" * 75)
    print("🎉 VOLLEYBOX MAÇ SENKRONİZASYONU BAŞARIYLA TAMAMLANDI!")
    print("=" * 75 + "\n")


if __name__ == "__main__":
    main()
