"use client";

import React from "react";
import { Kadinlar2LigGroup } from "@/types/kadinlar2Lig";
import {
  ProLeagueStandingsTable,
  type ProLeagueStandingsConfig,
} from "@/components/standings/ProLeagueStandingsTable";

const SULTANLAR_CATEGORY = "Vodafone Sultanlar Ligi";

const SULTANLAR_CONFIG: ProLeagueStandingsConfig = {
  category: SULTANLAR_CATEGORY,
  standingKey: `Türkiye - ${SULTANLAR_CATEGORY}`,
  title: "Vodafone Sultanlar Ligi",
  badgeLabel: "Lig Etabı",
  subtitle: "14 Takım • İlk 4 Şampiyonluk Play-off, 5-8 Klasman, Son 2 Düşme",
  iconBgClass: "bg-amber-400/15 text-amber-400",
  csvFilename: "Vodafone_Sultanlar_Ligi_Puan_Durumu.csv",
  compareHrefBase: "/sultanlar-ligi/karsilastir",
  cutoff: 4,
  hasClassificationTier: true,
  relegationFromRank: 13,
  legend: [
    { colorClass: "bg-amber-400 border-amber-300", label: "1-4: Şampiyonluk Etabı (Play-off)" },
    { colorClass: "bg-blue-400 border-blue-300", label: "5-8: Klasman Etabı (Avrupa Kupaları)" },
    { colorClass: "bg-rose-500 border-rose-400", label: "13-14: 1. Lig'e Düşme Hattı" },
  ],
};

interface SultanlarLigiStandingsProps {
  group: Kadinlar2LigGroup;
  searchQuery?: string;
  /** @deprecated Favorites UI removed */
  showOnlyFavorites?: boolean;
  onCompareTeam?: (teamSlug: string) => void;
}

export const SultanlarLigiStandings: React.FC<SultanlarLigiStandingsProps> = ({
  group,
  searchQuery = "",
  onCompareTeam,
}) => (
  <ProLeagueStandingsTable
    group={group}
    config={SULTANLAR_CONFIG}
    searchQuery={searchQuery}
    onCompareTeam={onCompareTeam}
  />
);
