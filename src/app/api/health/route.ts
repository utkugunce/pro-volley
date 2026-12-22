import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getActiveDataSource } from "@/utils/supabaseData";

interface DataSnapshot {
  file: string;
  exists: boolean;
  updatedAt: string | null;
  matches: number;
}

function readSnapshot(filePath: string, relativePath: string): DataSnapshot {
  if (!fs.existsSync(filePath)) {
    return { file: relativePath, exists: false, updatedAt: null, matches: 0 };
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    const matches = Array.isArray(parsed.matches)
      ? parsed.matches.length
      : Array.isArray(parsed.tum_maclar)
        ? parsed.tum_maclar.length
        : 0;
    return {
      file: relativePath,
      exists: true,
      updatedAt: parsed.updated_at || parsed.metadata?.guncelleme_tarihi || null,
      matches,
    };
  } catch {
    return { file: relativePath, exists: false, updatedAt: null, matches: 0 };
  }
}

export async function GET() {
  const root = path.join(process.cwd(), "data");
  const leagueFiles = [
    "sultanlar_ligi.json",
    "kadinlar_1_lig.json",
    "kadinlar_2_lig.json",
    "efeler_ligi.json",
    "erkekler_1_lig.json",
    "erkekler_2_lig.json",
  ];
  const snapshots = leagueFiles.map((file) =>
    readSnapshot(path.join(root, file), `data/${file}`),
  );

  let latestUpdatedAt: string | null = null;
  let totalMatches = 0;
  for (const snapshot of snapshots) {
    if (snapshot.exists) {
      totalMatches += snapshot.matches;
      if (snapshot.updatedAt && (!latestUpdatedAt || snapshot.updatedAt > latestUpdatedAt)) {
        latestUpdatedAt = snapshot.updatedAt;
      }
    }
  }

  const healthy = snapshots.every((snapshot) => snapshot.exists);
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checkedAt: new Date().toISOString(),
      dataSource: getActiveDataSource(),
      data: {
        latestUpdatedAt,
        leagues: snapshots,
        totalMatches,
      },
    },
    { status: healthy ? 200 : 503 },
  );
}
