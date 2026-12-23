"use client";

import React, { useMemo } from "react";
import { Kadinlar2LigGroup } from "@/types/kadinlar2Lig";
import {
  ProLeagueStandingsTable,
  type ProLeagueStandingsConfig,
} from "@/components/standings/ProLeagueStandingsTable";

const K1_CATEGORY = "Arabica Coffee House Kadınlar Voleybol 1. Ligi";

const K1_LEGEND = [
  {
    colorClass: "bg-amber-400 border-amber-300",
    label: "1-4: Yarı Final Play-off (Sultanlar Ligi'ne Yükselme)",
  },
  { colorClass: "bg-rose-500 border-rose-400", label: "13-14: 2. Lig'e Düşme Hattı" },
];

interface Kadinlar1LigStandingsProps {
  group: Kadinlar2LigGroup;
  searchQuery?: string;
  /** @deprecated Favorites UI removed */
  showOnlyFavorites?: boolean;
  onCompareTeam?: (teamSlug: string) => void;
}

export const Kadinlar1LigStandings: React.FC<Kadinlar1LigStandingsProps> = ({
  group,
  searchQuery = "",
  onCompareTeam,
}) => {
  const groupLabel = group?.grup_adi || (group?.grup_no === 1 ? "A Grubu" : "B Grubu");

  const config = useMemo<ProLeagueStandingsConfig>(
    () => ({
      category: K1_CATEGORY,
      standingKey: `Türkiye - ${K1_CATEGORY} - ${groupLabel}`,
      title: K1_CATEGORY,
      badgeLabel: groupLabel,
      subtitle: "14 Takım • İlk 4 Play-off Yarı Final, Son 2 Düşme",
      iconBgClass: "bg-primary/15 text-primary",
      csvFilename: `Arabica_Kadinlar_1_Ligi_${groupLabel.replace(/\s+/g, "_")}_Puan_Durumu.csv`,
      compareHrefBase: "/kadinlar-1-ligi/karsilastir",
      cutoff: 4,
      relegationFromRank: 13,
      legend: K1_LEGEND,
    }),
    [groupLabel]
  );

  return (
    <ProLeagueStandingsTable
      group={group}
      config={config}
      searchQuery={searchQuery}
      onCompareTeam={onCompareTeam}
    />
  );
};
