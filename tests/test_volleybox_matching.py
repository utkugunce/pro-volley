import json
import tempfile
import unittest
from pathlib import Path

from scripts.sync_volleybox_matches import match_tvf_with_vb, normalize_tourn_key, sync_fixtures_file


class TestVolleyboxMatchMatching(unittest.TestCase):
    def test_rejects_fixture_with_only_shared_team_words(self):
        tvf_match = {
            "id": "izmir-20261009-056",
            "home_team": "KZY Spor Kulübü U16",
            "away_team": "Alfa Karşıyaka Voleybol Spor Kulübü U16",
            "date": "2026-10-09",
        }
        volleybox_matches = [
            {
                "match_id": "401131",
                "host_name": "Alfa Gaziemir Voleybol Spor Kulübü U16",
                "guest_name": "KZY Bornova Spor Kulübü U16",
                "date": "2026-10-03",
            }
        ]

        matched = match_tvf_with_vb(tvf_match, volleybox_matches, {})

        self.assertIsNone(matched)

    def test_keeps_exact_team_match(self):
        tvf_match = {
            "home_team": "KZY Spor Kulübü U16",
            "away_team": "Alfa Karşıyaka Voleybol Spor Kulübü U16",
            "date": "2026-10-09",
        }
        volleybox_match = {
            "match_id": "401132",
            "host_name": "KZY Spor Kulübü U16",
            "guest_name": "Alfa Karşıyaka Voleybol Spor Kulübü U16",
            "date": "2026-10-09",
        }

    def test_matches_a_team_with_vb_base_team_for_city_clubs(self):
        tvf_match = {
            "home_team": "Düzce Voleybol SK - A U18",
            "away_team": "Düzce 1907 Spor Kulübü U18",
            "date": "2026-10-07",
        }
        volleybox_match = {
            "match_id": "404256",
            "host_name": "Düzce Voleybol SK U18",
            "guest_name": "Düzce 1907 Spor Kulübü U18",
            "date": "2026-10-07",
        }

        matched = match_tvf_with_vb(tvf_match, [volleybox_match], {})

        self.assertIs(matched, volleybox_match)

    def test_rejects_b_team_with_vb_base_team(self):
        tvf_match = {
            "home_team": "Düzce Voleybol SK - B U18",
            "away_team": "Düzce 1907 Spor Kulübü U18",
            "date": "2026-10-07",
        }
        volleybox_match = {
            "match_id": "404256",
            "host_name": "Düzce Voleybol SK U18",
            "guest_name": "Düzce 1907 Spor Kulübü U18",
            "date": "2026-10-07",
        }

        matched = match_tvf_with_vb(tvf_match, [volleybox_match], {})

        self.assertIsNone(matched)


class TestCityFixtureAssignment(unittest.TestCase):
    def setUp(self):
        self.october = {
            "id": "denizli-20261020-010", "city": "Denizli",
            "category": "Genç Kızlar Süper Lig", "date": "2026-10-20",
            "home_team": "Denizli Merkez Akademi Spor Kulübü U18",
            "away_team": "Denizli Büyükşehir Belediyespor U18",
            "status": "finished", "score": "3 - 2", "home_score": 3, "away_score": 2,
        }
        self.november = {
            **self.october, "id": "denizli-20261104-019", "date": "2026-11-04",
            "home_team": self.october["away_team"], "away_team": self.october["home_team"],
            "status": "upcoming", "score": "- : -", "home_score": None, "away_score": None,
        }
        self.vb_nov = {
            "match_id": "417571", "date": self.november["date"],
            "host_name": self.november["home_team"], "guest_name": self.november["away_team"],
            "url": "https://women.volleybox.net/c417571", "score": "3 - 0", "has_score": True,
        }
        self.vb_oct = {
            "match_id": "411427", "date": self.october["date"],
            "host_name": self.october["home_team"], "guest_name": "Yeşil Çivril Belediyespor U18",
            "url": "https://women.volleybox.net/c411427", "score": "3 - 2", "has_score": True,
        }

    def sync(self, rows, feed):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "denizli.json"
            path.write_text(json.dumps({"matches": rows}), encoding="utf-8")
            key = normalize_tourn_key(rows[0]["category"], rows[0]["city"])
            synced, total = sync_fixtures_file(path, {key: feed}, {})
            output = json.loads(path.read_text(encoding="utf-8"))
            result = {m["id"]: m["volleybox"] for m in output["matches"]}
            ids = [v["match_id"] for v in result.values() if v["synced"]]
            self.assertEqual(len(ids), len(set(ids)))
            self.assertEqual(synced, len(ids))
            self.assertEqual(total, len(rows))
            return result

    def test_exact_date_reserves_november_even_with_stale_october_opponent(self):
        # The previously persisted wrong link must not be retained on the October row.
        self.october["volleybox"] = {
            "synced": True, "match_id": "417571", "vb_date": "2026-11-04",
            "host_name": self.vb_nov["host_name"], "guest_name": self.vb_nov["guest_name"],
        }
        for rows in ([self.october, self.november], [self.november, self.october]):
            with self.subTest(rows=rows):
                result = self.sync(rows, [self.vb_nov])
                self.assertIsNone(result[self.october["id"]]["match_id"])
                self.assertEqual(result[self.november["id"]]["match_id"], "417571")

    def test_reconciled_rows_are_order_independent(self):
        self.october["away_team"] = self.vb_oct["guest_name"]
        for rows in ([self.october, self.november], [self.november, self.october]):
            for feed in ([self.vb_oct, self.vb_nov], [self.vb_nov, self.vb_oct]):
                result = self.sync(rows, feed)
                self.assertEqual(result[self.october["id"]]["match_id"], "411427")
                self.assertEqual(result[self.november["id"]]["match_id"], "417571")

    def test_partial_and_empty_feed_preserve_verified_link(self):
        self.october["away_team"] = self.vb_oct["guest_name"]
        self.october["volleybox"] = {
            "synced": True, "match_id": "411427", "vb_date": "2026-10-20",
            "host_name": self.vb_oct["host_name"], "guest_name": self.vb_oct["guest_name"],
        }
        for feed in ([self.vb_nov], []):
            result = self.sync([self.october, self.november], feed)
            self.assertEqual(result[self.october["id"]]["match_id"], "411427")
            self.assertEqual(result[self.november["id"]]["match_id"], "417571" if feed else None)

    def test_empty_feed_duplicate_cache_prefers_exact_date(self):
        cache = {"synced": True, "match_id": "417571", "vb_date": "2026-11-04",
                 "host_name": self.vb_nov["host_name"], "guest_name": self.vb_nov["guest_name"]}
        self.october["volleybox"] = dict(cache)
        self.november["volleybox"] = dict(cache)
        result = self.sync([self.october, self.november], [])
        self.assertEqual(result[self.november["id"]]["match_id"], "417571")
        self.assertIsNone(result[self.october["id"]]["match_id"])

    def test_operator_override_precedes_exact_date(self):
        row = {**self.october, "id": "yalova-20270105-024", "city": "Yalova",
               "date": "2027-01-05"}
        exact = {**self.vb_nov, "date": row["date"]}
        forced = {**self.vb_nov, "match_id": "399651", "date": "2027-01-06"}
        result = self.sync([row], [exact, forced])
        self.assertEqual(result[row["id"]]["match_id"], "399651")

    def test_real_reschedule_can_still_match(self):
        row = {**self.october, "id": "giresun-reschedule", "city": "Giresun",
               "home_team": "Giresun Gençlik ve Spor Kulübü U18 - A",
               "away_team": "Giresun Gençlik ve Spor Kulübü U18 - B",
               "date": "2026-10-28"}
        vb = {"match_id": "415035", "host_name": row["home_team"], "guest_name": row["away_team"],
              "date": "2026-11-07", "url": "https://women.volleybox.net/c415035"}
        result = self.sync([row], [vb])
        self.assertEqual(result[row["id"]]["match_id"], "415035")


if __name__ == "__main__":
    unittest.main()

