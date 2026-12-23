"""Validate stable source identity and refresh schedule differences against the last VB snapshot."""
from copy import deepcopy
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.data_freshness import PRO_LEAGUE_FILES
from scripts.sync_volleybox_matches import check_discrepancy
from scripts.atomic_write import atomic_write_json


def link_id(match):
    vb = match.get("volleybox") or {}
    return str(vb["match_id"]) if vb.get("synced") and vb.get("match_id") else None


def reconcile(previous, current, *, tvf_only=False):
    old_matches = {m["id"]: m for m in previous["tum_maclar"]}
    new_matches = {m["id"]: m for m in current["tum_maclar"]}
    if len(new_matches) != len(current["tum_maclar"]):
        raise ValueError("Duplicate TVF match IDs")
    missing = old_matches.keys() - new_matches.keys()
    # An individual removed fixture may be a real scheduling change, never a deletion
    # instruction for Volleybox. A large loss is more likely an incomplete scrape.
    if missing and len(missing) / max(1, len(old_matches)) > 0.05:
        raise ValueError(f"TVF snapshot lost {len(missing)} known fixtures (>5%); review before publishing")
    archive = {m["id"]: m for m in previous["metadata"].get("tvf_missing_fixtures", [])}
    for key in missing:
        archive[key] = old_matches[key]
    restored = {key: archive.pop(key) for key in list(archive) if key in new_matches}
    reserved = {link_id(m) for m in archive.values()} - {None}
    for match in current["tum_maclar"]:
        id_before = link_id(old_matches.get(match["id"], {}))
        if match["id"] in restored:
            old = restored[match["id"]]
            if (old.get("takim_a_id"), old.get("takim_b_id")) != (match.get("takim_a_id"), match.get("takim_b_id")):
                raise ValueError(f"Reappeared fixture changed teams: {match['id']}")
            id_before = link_id(old)
            if id_before and not link_id(match):
                match["volleybox"] = deepcopy(old["volleybox"])
        id_now = link_id(match)
        if id_before and id_before != id_now:
            raise ValueError(f"Previously linked TVF fixture {match['id']} lost or changed its Volleybox ID")
        if id_now:
            if id_now in reserved:
                raise ValueError(f"Duplicate Volleybox match ID {id_now}")
            reserved.add(id_now)
            vb = match["volleybox"]
            date = str(match.get("tarih") or "")
            if "." in date and len(date.split(".")) == 3:
                d, m, y = date.split(".")
                date = f"{y}-{m.zfill(2)}-{d.zfill(2)}"
            tvf = {"date": date, "time": match.get("saat"), "hall": match.get("salon"),
                   "status": match.get("durum"), "score": match.get("skor")}
            source = {"date": vb.get("vb_date"), "time": vb.get("vb_time"),
                      "arena": vb.get("vb_hall"), "has_score": vb.get("has_score"),
                      "score": vb.get("score")}
            vb["discrepancy"] = check_discrepancy(tvf, source)
    for group in current["gruplar"]:
        if "fikstur" in group:
            group["fikstur"] = [new_matches[m["id"]] for m in group["fikstur"]]
    meta = current["metadata"]
    prev_ts = previous["metadata"].get("volleybox_sync_updated_at")
    current_ts = meta.get("volleybox_sync_updated_at")
    if tvf_only or not current_ts:
        # A TVF refresh is not a Volleybox check, even when cached links exist.
        if prev_ts:
            meta["volleybox_sync_updated_at"] = prev_ts
        else:
            meta.pop("volleybox_sync_updated_at", None)
    meta["volleybox_sync_status"] = (
        "checked" if not tvf_only and current_ts and current_ts != prev_ts else "cached"
    )
    meta["tvf_missing_fixtures"] = [archive[key] for key in sorted(archive)]
    meta["volleybox_synced_matches"] = sum(bool(link_id(m)) for m in current["tum_maclar"])
    return current


def write_tvf_snapshot(path, previous, current):
    """Commit a TVF-only refresh only after cached link and quarantine checks."""
    if previous is None:
        # Missing is a valid first run, but unreadable existing data must not be replaced.
        if Path(path).exists():
            raise ValueError(f"Unable to read prior fixture snapshot: {path}")
        previous = {"metadata": {}, "tum_maclar": []}
    if previous["metadata"].get("sezon") not in (None, current["metadata"].get("sezon")):
        raise ValueError("Season changed; review cached fixtures before replacing the snapshot")
    atomic_write_json(path, reconcile(previous, current, tvf_only=True))


def main():
    for path in PRO_LEAGUE_FILES:
        previous = json.loads(subprocess.check_output(["git", "show", f"HEAD:{path}"], cwd=ROOT))
        current = json.loads((ROOT / path).read_text(encoding="utf-8"))
        payload = reconcile(previous, current)
        atomic_write_json(ROOT / path, payload)
        print(f"{path}: {len(payload['tum_maclar'])} fixtures, {payload['metadata']['volleybox_synced_matches']} stable VB links")


if __name__ == "__main__":
    main()
