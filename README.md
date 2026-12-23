# TVF Profesyonel Ligler — Volleybox Kokpit (Pro Volley)

TVF profesyonel voleybol ligleri için maç çekme, Volleybox eşleştirme, değişiklik/eksik takibi ve Volleybox Excel (`.xlsx`) import dosyası üretme aracı.

**Canlı Site (GitHub Pages):** https://utkugunce.github.io/pro-volley/

## Kapsanan Ligler
- **Vodafone Sultanlar Ligi**
- **SMS Grup Efeler Ligi**
- **Arabica Coffee House Kadınlar Voleybol 1. Ligi**
- **Arabica Coffee House Erkekler Voleybol 1. Ligi**
- **Kadınlar 2. Ligi** (16 grup)
- **Erkekler 2. Ligi** (5 grup)

## Özellikler
1. **TVF'den veri çekme:** `scripts/scrape_pro_leagues.py --all`
2. **Volleybox senkronizasyonu:** `scripts/sync_volleybox_matches.py`
3. **İş kuyrukları (`/`):**
   - **Skoru Girilecekler** — Oynanmış ancak Volleybox'ta skoru eksik maçlar
   - **Bilgisi Değişenler** — Tarihi, saati veya salonu değişen maçlar
   - **VB'ye Girilmeyenler** — Volleybox'ta henüz bulunmayan maçlar
4. **Volleybox Import Excel'i:** **VB'ye Girilmeyenler** ve **Skoru Girilecekler** sekmelerinden doğrudan `.xlsx` dışa aktarım.

## Komutlar

```bash
# Tüm 6 profesyonel ligi çek ve Volleybox ile eşleştir
python scripts/scrape_pro_leagues.py --all --tvf-only

# Yalnızca Volleybox maç senkronizasyonu
python scripts/sync_volleybox_matches.py --pro

# Yerel geliştirme sunucusu
npm run dev

# Kontroller
npm run typecheck
npm run lint
npm test
python scripts/validate_data_files.py
```

## Yayınlama
`main` dalına yapılan her push'ta `.github/workflows/deploy-pages.yml` statik derlemeyi (`GITHUB_PAGES=1`) alıp otomatik olarak GitHub Pages'e yayınlar.

## Automatic refresh

The daily workflow updates all six TVF snapshots, preserves prior Volleybox associations, validates structure and freshness, and deploys the exact committed snapshot. It uses the last known Volleybox data when live access is not authorised; only set the repository variable VOLLEYBOX_SYNC_AUTHORIZED=true after confirming permitted access. Unmatched records need manual verification before Excel import. No provincial data or Supabase import is used by the scheduled job.
