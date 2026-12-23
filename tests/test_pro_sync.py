import copy
import unittest
from unittest.mock import patch
from scripts import scrape_pro_leagues
from scripts.data_freshness import PRO_LEAGUE_FILES
from scripts.refresh_pro_cache import reconcile
from scripts.skip_timestamp_only_changes import HEARTBEAT_FILES

class TestProSync(unittest.TestCase):
    def test_all_six_selected_and_no_volleybox_when_requested(self):
        names = ["run_sultanlar", "run_kadinlar_1", "run_kadinlar_2",
                 "run_efeler_fn", "run_erkekler_1", "run_erkekler_2"]
        from contextlib import ExitStack
        with ExitStack() as stack:
            mocks = [stack.enter_context(patch.object(scrape_pro_leagues, n, return_value=True)) for n in names]
            with patch("sys.argv", ["scrape_pro_leagues.py", "--all", "--tvf-only"]):
                with self.assertRaises(SystemExit) as ex:
                    scrape_pro_leagues.main()
            self.assertEqual(ex.exception.code, 0)
            for m in mocks:
                m.assert_called_once_with(sync_volleybox=False)

    def test_partial_volleybox_feed_preserves_existing_link(self):
        import json
        import tempfile
        from pathlib import Path
        from scripts.sync_volleybox_matches import sync_league_json_matches
        data = {"metadata": {"volleybox_sync_updated_at": "2026-12-20T12:00:00"},
                "tum_maclar": [
                  {"id": "existing", "takim_a": "Alpha", "takim_b": "Beta", "tarih": "20.12.2026",
                   "volleybox": {"synced": True, "match_id": "42", "host_name": "Alpha", "guest_name": "Beta"}},
                  {"id": "new", "takim_a": "Gamma", "takim_b": "Delta", "tarih": "23.12.2026"}],
                "gruplar": [], "tum_takimlar": []}
        partial = [{"match_id": "44", "host_name": "Gamma", "guest_name": "Delta",
                    "date": "2026-12-23", "url": "https://volleybox.net/m44"}]
        with tempfile.TemporaryDirectory() as directory:
            p = Path(directory) / "league.json"
            p.write_text(json.dumps(data), encoding="utf-8")
            with patch("scripts.sync_volleybox_matches.fetch_volleybox_tournament_matches", return_value=partial):
                sync_league_json_matches(p, "League", "https://volleybox.net", {}, {"alpha": {"Alpha"}})
            out = json.loads(p.read_text(encoding="utf-8"))
        self.assertEqual(out["tum_maclar"][0]["volleybox"]["match_id"], "42")
        self.assertEqual(out["tum_maclar"][1]["volleybox"]["match_id"], "44")
        self.assertEqual(out["metadata"]["volleybox_sync_updated_at"], "2026-12-20T12:00:00")

    def test_heartbeat_covers_all_six(self):
        self.assertEqual(set(PRO_LEAGUE_FILES), set(HEARTBEAT_FILES))
        self.assertEqual(len(PRO_LEAGUE_FILES), 6)

    def record(self):
        m = {"id": "match", "tarih": "20.12.2026", "saat": "16:00", "salon": "",
             "durum": "", "skor": "- : -", "volleybox": {"synced": True, "match_id": 42,
             "vb_date": "2026-12-20", "vb_time": "16:00", "has_score": False}}
        return {"metadata": {"volleybox_sync_updated_at": "2026-12-20T12:00:00"},
                "tum_maclar": [m], "gruplar": [{"fikstur": [copy.deepcopy(m)]}]}

    def test_cached_comparison_detects_schedule_change(self):
        before = self.record()
        after = copy.deepcopy(before)
        after["tum_maclar"][0]["saat"] = "17:00"
        result = reconcile(before, after)
        self.assertTrue(result["tum_maclar"][0]["volleybox"]["discrepancy"]["time_diff"])
        self.assertEqual(result["metadata"]["volleybox_sync_status"], "cached")
        self.assertEqual(result["gruplar"][0]["fikstur"], result["tum_maclar"])

    def test_small_fixture_removal_is_quarantined_and_restorable(self):
        before = self.record()
        for i in range(1, 25):
            before["tum_maclar"].append({"id": str(i)})
        after = copy.deepcopy(before)
        after["tum_maclar"] = after["tum_maclar"][1:]
        after["gruplar"][0]["fikstur"] = []
        result = reconcile(before, after)
        self.assertEqual(result["metadata"]["tvf_missing_fixtures"][0]["id"], "match")
        self.assertEqual(result["metadata"]["tvf_missing_fixtures"][0]["volleybox"]["match_id"], 42)
        back = copy.deepcopy(before)
        back["tum_maclar"][0].pop("volleybox")
        revived = reconcile(result, back)
        self.assertEqual(revived["metadata"]["tvf_missing_fixtures"], [])
        self.assertEqual(revived["tum_maclar"][0]["volleybox"]["match_id"], 42)

    def test_reject_missing_or_lost_links(self):
        before = self.record()
        after = copy.deepcopy(before)
        after["tum_maclar"] = []
        with self.assertRaises(ValueError):
            reconcile(before, after)
        after = copy.deepcopy(before)
        after["tum_maclar"][0]["volleybox"] = {}
        with self.assertRaises(ValueError):
            reconcile(before, after)

if __name__ == "__main__":
    unittest.main()
